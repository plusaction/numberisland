/**
 * Post-processing per tier (D16):
 * - full (ultra):     GTAO contact shadows + screen-space reflections (water, glossy toys, table) + bloom
 * - partial (high):   GTAO + bloom
 * - min (balanced):   vignette only (direct scene pass, no extra targets)
 * - none (low):       direct render
 * Expensive passes run at half resolution. One MRT scene pass feeds every effect (no re-render).
 */

import { bloom } from 'three/addons/tsl/display/BloomNode.js';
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
  sample,
  saturation,
  screenUV,
  smoothstep,
  unpackRGBToNormal,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { type Camera, RenderPipeline, type Scene, type WebGPURenderer } from 'three/webgpu';
import { setLabelMask } from '../numbers/number-label';
import type { TierConfig } from '../quality/quality';
import { compileFor, type Post } from './post-types';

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
    // a touch more colour in the toys and the land; the numbers keep theirs exactly (the mask below)
    lit = vec4(saturation(lit.rgb, 1.08), lit.a) as typeof lit;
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
    render: () => pipeline.render(),
    compile: (only) => compileFor(renderer, scene, camera, scenePass, only),
    dispose: () => {
      setLabelMask(null);
      for (const d of disposers) d.dispose();
      pipeline.dispose();
      scenePass.dispose();
    },
  };
}
