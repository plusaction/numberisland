/**
 * Post-processing per tier (D16):
 * - full (ultra):     GTAO contact shadows + screen-space reflections (water, glossy toys, table) + bloom
 * - partial (high):   GTAO + bloom
 * Both finish the picture: a soft far background and the colour grade.
 * - min (balanced):   vignette only (direct scene pass, no extra targets)
 * - none (low):       direct render
 * Expensive passes run at half resolution. One MRT scene pass feeds every effect (no re-render).
 */

import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { gaussianBlur } from 'three/addons/tsl/display/GaussianBlurNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { ssr } from 'three/addons/tsl/display/SSRNode.js';
import {
  blendColor,
  float,
  metalness,
  mix,
  mrt,
  normalView,
  output,
  packNormalToRGB,
  pass,
  roughness,
  rtt,
  sample,
  saturation,
  screenUV,
  smoothstep,
  uniform,
  unpackRGBToNormal,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import {
  type Camera,
  type Node,
  RenderPipeline,
  type Scene,
  Vector3,
  type WebGPURenderer,
} from 'three/webgpu';
import { setLabelMask } from '../numbers/number-label';
import type { TierConfig } from '../quality/quality';
import { compileFor, type Post } from './post-types';

/**
 * The colours of the finished picture (v4.1, D156): deeper middle tones, so pastels no longer float in a haze, a
 * little violet in the shade and gold in the light. The numbers keep theirs exactly (the label mask).
 */
function graded(c: Node<'vec3'>): Node<'vec3'> {
  const top = 1.15; // from here up the light keeps its strength
  const deep = c
    .max(0)
    .div(top)
    .pow(1.25)
    .mul(top * 1.05);
  const lum = c.dot(vec3(0.2126, 0.7152, 0.0722));
  const base = mix(deep, c, smoothstep(1.05, 1.7, lum));
  return saturation(
    base.mul(mix(vec3(0.98, 0.97, 1.06), vec3(1.025, 1.005, 0.965), smoothstep(0.04, 0.7, lum))),
    1.12,
  );
}

/** How far off the middle of the play area is: where the camera's line of sight meets the ground. */
function focusOf(camera: Camera): number {
  camera.getWorldDirection(look);
  const down = -look.y;
  const y = camera.getWorldPosition(eye).y;
  return down > 0.08 ? Math.min(40, Math.max(5, y / down)) : 16;
}
const look = new Vector3();
const eye = new Vector3();

/** Loaded on demand (separate chunk) only when a tier with contact shadows / reflections runs. */
export function createAdvancedPost(
  renderer: WebGPURenderer,
  scene: Scene,
  camera: Camera,
  cfg: TierConfig,
): Post {
  const pipeline = new RenderPipeline(renderer);
  const scenePass = pass(scene, camera);
  const d = screenUV.sub(0.5).length().mul(1.35);
  const vig = mix(float(1), float(0.86), smoothstep(0.45, 1.0, d));
  const disposers: { dispose(): void }[] = [];
  const focus = uniform(focusOf(camera));

  {
    const full = cfg.post === 'full';
    scenePass.setMRT(
      mrt({
        output,
        normal: packNormalToRGB(normalView),
        labelMask: vec4(0, 0, 0, 0),
        ...(full ? { metalrough: vec2(metalness, roughness) } : {}),
      }),
    );
    const colorTex = scenePass.getTextureNode('output');
    const depthTex = scenePass.getTextureNode('depth');
    const normalTex = scenePass.getTextureNode('normal');
    const normal = sample((uv) => unpackRGBToNormal(normalTex.sample(uv)));

    // contact shadows / ambient occlusion: the "toys sit on the table" depth cue
    const aoPass = ao(depthTex, normal, camera);
    aoPass.resolutionScale = 0.5;
    aoPass.radius.value = 0.6;
    aoPass.thickness.value = 0.6;
    disposers.push(aoPass);
    const occl = aoPass.getTextureNode().sample(screenUV).r;
    // occluded corners go warm violet instead of grey: shadows with a colour keep the toys looking clean (D93)
    const k = mix(vec3(0.56, 0.47, 0.6), vec3(1), occl);
    let lit = colorTex.mul(vec4(k, 1));

    if (full) {
      const mr = scenePass.getTextureNode('metalrough');
      const refl = ssr(lit, depthTex, normal, {
        metalnessNode: mr.r,
        roughnessNode: mr.g,
        reflectNonMetals: true,
        camera,
      });
      refl.resolutionScale = 0.5;
      refl.maxDistance.value = 6;
      refl.thickness.value = 0.05;
      refl.intensity.value = 0.65;
      disposers.push(refl);
      lit = blendColor(lit, refl);
    }
    // what lies far behind the toys goes soft, as round a photographed model (v4.1, D156): the eye stays with the
    // numbers. Only what is soft itself is spread, so no toy bleeds into the sea behind it.
    const away = scenePass.getViewZNode().negate();
    const soft = smoothstep(focus.mul(1.75), focus.mul(3.8), away).mul(0.9);
    const far = rtt(vec4(lit.rgb.mul(soft), soft));
    far.setResolutionScale(0.5);
    const spread = gaussianBlur(far, null, 3, { resolutionScale: 0.5 });
    disposers.push(far, spread);
    const s = spread.getTextureNode().sample(screenUV);
    lit = vec4(
      mix(lit.rgb, s.rgb.div(s.a.max(0.001)), soft.mul(smoothstep(0, 0.02, s.a))),
      lit.a,
    ) as typeof lit;
    lit = vec4(graded(lit.rgb), lit.a) as typeof lit;
    const glow = bloom(lit, full ? 0.3 : 0.2, 0.45, 0.92);
    // the strongest cards draw the glow at full size: no shimmer round small lights while walking (v4.0)
    if (full) glow.setResolutionScale(1);
    disposers.push(glow);
    // number labels write labelMask = 1 (alpha-blended): there the image keeps its original colours,
    // untouched by contact shadows and bloom (P9 place-value colours stay exact)
    // the mask value itself is the glyph's alpha, so the empty part of each glyph quad stays 0 even where the
    // MRT attachment is not blended (it used to paint the whole quad: grey boxes behind card numbers)
    setLabelMask(mrt({ labelMask: vec4(output.a, output.a, output.a, output.a) }));
    const mask = scenePass.getTextureNode('labelMask').r;
    pipeline.outputNode = mix(lit.add(glow), colorTex, mask).mul(vig);
  }
  return {
    render: () => {
      focus.value += (focusOf(camera) - focus.value) * 0.12;
      pipeline.render();
    },
    compile: (only) => compileFor(renderer, scene, camera, scenePass, only),
    dispose: () => {
      setLabelMask(null);
      for (const d of disposers) d.dispose();
      pipeline.dispose();
      scenePass.dispose();
    },
  };
}
