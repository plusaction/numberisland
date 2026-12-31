/**
 * TSL material kit: physically based "real toy" surfaces (D16) — glossy plastic, satin wood, grainy sand,
 * brushed metal, wet jelly and Gerstner-wave water with sun glints. Everything is procedural (no texture
 * files, P1) and compiles on both WebGPU (WGSL) and WebGL2 (GLSL).
 *
 * Materials are cached and shared (`userData.shared`): fewer GPU pipelines and uploads, and identical
 * materials let static meshes be merged into one draw call (see `geo/merge.ts`). Shared materials are
 * never disposed by scene teardown.
 */

import {
  cameraPosition,
  cameraViewMatrix,
  color,
  cos,
  float,
  instanceIndex,
  materialColor,
  mix,
  normalLocal,
  normalView,
  normalViewGeometry,
  normalWorld,
  positionGeometry,
  positionLocal,
  positionView,
  positionViewDirection,
  positionWorld,
  reflect,
  sin,
  smoothstep,
  texture,
  time,
  transformNormalToView,
  uniform,
  vec2,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl';
import {
  BackSide,
  type BufferGeometry,
  Color,
  type ColorRepresentation,
  DoubleSide,
  Mesh,
  MeshBasicNodeMaterial,
  MeshLambertNodeMaterial,
  MeshPhysicalNodeMaterial,
  MeshStandardNodeMaterial,
  type Node,
  type ReflectorNode,
  Vector3,
} from 'three/webgpu';
import { WAVES_POND, type WaveParams } from '../water/waves';
import { noiseTexture, reliefTexture } from './noise-texture';

/**
 * Shared animation clock for water (seconds). Advanced by `RenderWorld.frame`; CPU code reads `.value` so
 * floating objects use exactly the time the shader uses.
 */
export const waterTime = uniform(0);
/** The sky the water mirrors (kept in step with `RenderWorld.setSky`) and where the sun is. */
export const waterSkyTop = uniform(new Color('#9fd8ff'));
export const waterSkyBottom = uniform(new Color('#fff1d6'));
export const waterSunDir = uniform(new Vector3(0.45, 0.8, 0.35).normalize());

/** Fresnel-style rim term (0 facing camera → 1 at silhouette). */
const rim = (power: number) =>
  float(1).sub(normalView.dot(positionViewDirection).abs().clamp(0, 1)).pow(power);

const cache = new Map<string, MeshPhysicalNodeMaterial | MeshStandardNodeMaterial | MeshBasicNodeMaterial>();
/** One material per key for the whole game. */
export function shared<T extends MeshPhysicalNodeMaterial | MeshStandardNodeMaterial | MeshBasicNodeMaterial>(
  key: string,
  make: () => T,
): T {
  const hit = cache.get(key);
  if (hit) return hit as T;
  const m = make();
  m.userData.shared = true;
  m.name = key;
  cache.set(key, m);
  return m;
}

/** Number of distinct cached materials (perf HUD / leak tests). */
export const sharedMaterialCount = () => cache.size;

/** GPU resources belonged to a lost device: let the next frame recompile/upload them. */
export function invalidateSharedMaterials() {
  for (const m of cache.values()) m.needsUpdate = true;
}

/**
 * Low tier (weak phones, software GPUs): every shared PBR material has a flat Lambert stand-in — one cheap
 * diffuse term, no texture lookups, no environment sampling, no vertex waves. `RenderWorld` swaps them in and
 * out when the quality governor crosses the low tier, so the same scenes run on any device.
 */
const lowCache = new Map<number, MeshLambertNodeMaterial>();
export function lowVariant(m: {
  userData: Record<string, unknown>;
  transparent: boolean;
}): MeshLambertNodeMaterial | null {
  // water brings its own cheap stand-in (sky tint + moving ripples) instead of a flat dark colour
  const own = m.userData.lowMaterial as MeshLambertNodeMaterial | undefined;
  if (own) return own;
  const hex = m.userData.lowColor;
  if (typeof hex !== 'number') return null;
  const key = hex * 2 + (m.transparent ? 1 : 0);
  let low = lowCache.get(key);
  if (!low) {
    low = new MeshLambertNodeMaterial({
      color: hex,
      transparent: m.transparent,
      opacity: m.transparent ? 0.9 : 1,
    });
    low.userData.shared = true;
    low.userData.isLow = true;
    lowCache.set(key, low);
  }
  return low;
}

export type Finish = 'plastic' | 'matte' | 'satin';

/** Shared noise lookup in object space (xz + a bit of y so vertical faces are not streaked). */
const noiseAt = (scale: number) => {
  const p = positionLocal;
  return texture(noiseTexture(), vec2(p.x.add(p.y.mul(0.37)), p.z.sub(p.y.mul(0.29))).mul(scale));
};

type Vec2 = Node<'vec2'>;
/**
 * The surface's normal tilted by its own grain (v4.1, D154): one read of the shared slopes at `at`, `fine` for the
 * grain and `lumps` for the bigger waves. Works on any face: the tilt is kept in the plane of the surface.
 */
const grainy = (at: Vec2, fine: number, lumps: number) => {
  // the fine grain is for close by: from afar it would only shimmer and make the numbers harder to read
  const near = smoothstep(17, 6, positionView.z.negate());
  const s = texture(reliefTexture(), at).sub(0.5).mul(near.mul(0.75).add(0.25));
  const v = vec3(
    s.r.mul(fine).add(s.b.mul(lumps)),
    s.r.sub(s.a).mul((fine + lumps) * 0.5),
    s.g.mul(fine).add(s.a.mul(lumps)),
  );
  // straight through the view matrix: `transformNormalToView` makes every vector one long, however small the tilt
  return normalViewGeometry.add(cameraViewMatrix.mul(vec4(v, 0)).xyz).normalize();
};
const flat = (scale: number) => {
  const p = positionLocal;
  return vec2(p.x.add(p.y.mul(0.37)), p.z.sub(p.y.mul(0.29))).mul(scale);
};
/** Under a toy the light comes back from the floor: its lower side is a little deeper and cooler, never grey. */
const formShade = () =>
  mix(vec3(0.8, 0.77, 0.9), vec3(1.03, 1.02, 1), smoothstep(-0.95, 0.45, normalWorld.y));
/** From here on a toy is not polished: felt, clay, chalky wood. */
const DULL = 0.7;

/** What every toy surface shares, one colour or many (`toyMaterial`, `toyVertexMaterial`). */
function toySurface(m: MeshStandardNodeMaterial, rough: number, rimS: number, tinted: Node<'vec3'>) {
  if (rough >= DULL) {
    // clay and felt: soft mottling and a fine grain that takes the light
    const n = noiseAt(0.55);
    m.colorNode = materialColor
      .mul(formShade())
      .mul(mix(float(0.94), float(1.03), n.g))
      .mul(mix(float(0.98), float(1.015), noiseAt(1.6).r));
    m.normalNode = grainy(flat(0.8), 0.08, 0.14);
  } else {
    // moulded plastic: the gloss is not the same all over, and light creeps round the edge
    const n = noiseAt(0.42);
    m.colorNode = materialColor.mul(formShade());
    m.roughnessNode = float(rough).mul(mix(float(0.72), float(1.22), n.g));
  }
  m.emissiveNode = rimS
    ? tinted.mul(rim(2.5).mul(rimS).add(0.05))
    : tinted.mul(rim(3).mul(rough >= DULL ? 0.12 : 0.17));
}

/**
 * Toy plastic: standard PBR (one specular lobe — cheap on phones) with low roughness, so the sky
 * environment and the sun give it a glossy, real-plastic look. `rimStrength` keeps a soft self-light for
 * small bright pieces (fruit, selection ring).
 */
export function toyMaterial(
  hex: ColorRepresentation,
  opts: { roughness?: number; rimStrength?: number; finish?: Finish } = {},
): MeshStandardNodeMaterial {
  const finish = opts.finish ?? 'plastic';
  const key = `toy|${new Color(hex).getHexString()}|${finish}|${opts.roughness ?? ''}|${opts.rimStrength ?? ''}`;
  return shared(key, () => {
    const rough = opts.roughness ?? (finish === 'plastic' ? 0.3 : finish === 'satin' ? 0.5 : 0.8);
    const m = new MeshStandardNodeMaterial({ roughness: rough, metalness: 0 });
    m.userData.lowColor = new Color(hex).getHex();
    // same look, any colour: `mergeStatic(…, { colors: true })` may bake this colour into vertices (V2 4.4)
    m.userData.toyLook = `${rough}|${opts.rimStrength ?? 0}`;
    // the colour is a material uniform, not a shader constant: one compiled shader serves every colour
    m.color.set(hex);
    toySurface(m, rough, opts.rimStrength ?? 0, materialColor);
    return m;
  });
}

/**
 * The toy look with the colour per vertex (V2 4.4): static toy parts of many colours but one look merge
 * into a single mesh — one draw call instead of one per colour. `look` = `toyMaterial`'s `userData.toyLook`.
 */
export function toyVertexMaterial(look: string): MeshStandardNodeMaterial {
  return shared(`toyv|${look}`, () => {
    const [rough = 0.3, rimS = 0] = look.split('|').map(Number);
    const m = new MeshStandardNodeMaterial({ roughness: rough, metalness: 0, vertexColors: true });
    toySurface(m, rough, rimS, vertexColor().rgb);
    const low = new MeshLambertNodeMaterial({ vertexColors: true });
    low.userData.shared = true;
    low.userData.isLow = true;
    m.userData.lowMaterial = low;
    return m;
  });
}

/**
 * Puffy cloud (v3.2): sunlit white on top, a soft blue-lilac belly, a bright woolly rim and a surface pushed out
 * by the shared noise so the heaps are not billiard balls. The instance colour tints it.
 */
export function cloudMaterial(): MeshStandardNodeMaterial {
  return shared('cloud-heap', () => {
    const m = new MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0 });
    m.userData.lowColor = 0xffffff;
    const p = positionLocal;
    const n = texture(noiseTexture(), vec2(p.x.add(p.y.mul(0.6)), p.z.sub(p.y.mul(0.5))).mul(0.32)).b;
    m.positionNode = p.add(normalLocal.mul(n.sub(0.5).mul(0.3)));
    const up = smoothstep(-0.55, 0.75, normalWorld.y);
    const deep = smoothstep(-1.9, 0.1, positionWorld.y);
    m.colorNode = mix(vec3(0.6, 0.7, 0.96), vec3(1, 1, 1), up.mul(0.62).add(deep.mul(0.38)));
    m.emissiveNode = vec3(1, 0.97, 0.94)
      .mul(rim(2.2).mul(0.2))
      .add(vec3(0.06, 0.08, 0.13));
    // the low tier keeps the lilac belly: plain white heaps looked like stones
    const low = new MeshLambertNodeMaterial();
    low.colorNode = mix(vec3(0.74, 0.8, 1), vec3(1, 1, 1), up);
    low.emissiveNode = vec3(0.12, 0.14, 0.18);
    low.userData = { shared: true, isLow: true };
    m.userData.lowMaterial = low;
    return m;
  });
}

/** The cloud floor (v3.2): slow banks of white over clear sky blue, thicker far out so the horizon is soft. */
export function cloudFloorMaterial(): MeshStandardNodeMaterial {
  return shared('cloud-floor', () => {
    const m = new MeshStandardNodeMaterial({ roughness: 1, metalness: 0 });
    m.userData.lowColor = 0xc4e0ff;
    const xz = vec2(positionLocal.x, positionLocal.z);
    const drift = time.mul(0.0022);
    const a = texture(noiseTexture(), xz.mul(0.021).add(vec2(drift, drift.mul(0.6)))).b;
    const b = texture(noiseTexture(), xz.mul(0.052).sub(vec2(drift.mul(0.7), drift))).g;
    const banks = smoothstep(0.36, 0.7, a.mul(0.66).add(b.mul(0.34)));
    const far = smoothstep(14, 46, xz.length());
    const body = mix(
      vec3(0.33, 0.62, 0.96),
      vec3(0.95, 0.97, 1),
      banks.mul(0.6).add(far.mul(0.3)).clamp(0, 1),
    );
    m.colorNode = body;
    m.emissiveNode = body.mul(0.1);
    // the same banks on the low tier, one texture read and standing still
    const low = new MeshBasicNodeMaterial();
    const still = smoothstep(0.42, 0.66, texture(noiseTexture(), xz.mul(0.021)).b);
    low.colorNode = mix(
      vec3(0.42, 0.68, 0.96),
      vec3(0.93, 0.96, 1),
      still.mul(0.6).add(far.mul(0.3)).clamp(0, 1),
    );
    low.userData = { shared: true, isLow: true };
    m.userData.lowMaterial = low;
    return m;
  });
}

/** Satin wood with grain from the shared noise texture (poles, trunks, table tops). */
export function woodMaterial(
  hex: ColorRepresentation = '#a8744f',
  roughness = 0.55,
): MeshStandardNodeMaterial {
  return shared(`wood|${new Color(hex).getHexString()}|${roughness}`, () => {
    const m = new MeshStandardNodeMaterial({ roughness, metalness: 0 });
    m.userData.lowColor = new Color(hex).getHex();
    const p = positionLocal;
    const n = texture(noiseTexture(), vec2(p.x.add(p.z).mul(0.35), p.y.mul(2.5))).g;
    const rings = sin(p.x.mul(7).add(p.z.mul(3)).add(n.mul(6)))
      .mul(0.5)
      .add(0.5);
    // the colour is a material uniform, not a shader constant: one compiled shader serves every colour
    m.color.set(hex);
    const base = materialColor;
    m.colorNode = base.mul(mix(float(0.89), float(1.05), rings));
    m.roughnessNode = mix(float(roughness * 0.7), float(roughness * 1.25), rings);
    m.normalNode = grainy(vec2(p.x.add(p.z).mul(0.7), p.y.mul(0.12)), 0.08, 0.1);
    return m;
  });
}

/**
 * Polished plank table top: planks along z with per-plank tint, fine grain along the plank and dark seams.
 * Low roughness so the toys reflect in it (env everywhere, screen-space reflections on ultra).
 */
export function tableMaterial(hex: ColorRepresentation = '#c89a6e'): MeshStandardNodeMaterial {
  return shared(`table|${new Color(hex).getHexString()}`, () => {
    const m = new MeshStandardNodeMaterial({ roughness: 0.22, metalness: 0 });
    m.userData.lowColor = new Color(hex).getHex();
    const p = positionLocal;
    const w = 1.1; // plank width
    const plank = p.x.div(w).floor();
    const across = p.x.div(w).fract();
    const tintN = texture(noiseTexture(), vec2(plank.mul(0.137), 0.31)).b;
    const grain = texture(noiseTexture(), vec2(across.mul(0.05).add(plank.mul(0.21)), p.z.mul(0.03))).r;
    const seam = smoothstep(0.0, 0.025, across).mul(smoothstep(1.0, 0.975, across));
    // the colour is a material uniform, not a shader constant: one compiled shader serves every colour
    m.color.set(hex);
    const base = materialColor;
    m.colorNode = base
      .mul(mix(float(0.82), float(1.08), tintN))
      .mul(mix(float(0.87), float(1.06), grain))
      .mul(mix(float(0.55), float(1), seam));
    m.roughnessNode = mix(float(0.62), float(0.2), seam.mul(grain.mul(0.6).add(0.4)));
    return m;
  });
}

/** Fine sand / soil: grain + patches, optional animated caustics (two scrolling cell layers, min-blended). */
export function sandMaterial(hex: ColorRepresentation, caustics = false): MeshStandardNodeMaterial {
  return shared(`sand|${new Color(hex).getHexString()}|${caustics}`, () => {
    const m = new MeshStandardNodeMaterial({ roughness: 0.9, metalness: 0 });
    m.userData.lowColor = new Color(hex).getHex();
    const fine = noiseAt(2.2);
    const big = noiseAt(0.18);
    // the colour is a material uniform, not a shader constant: one compiled shader serves every colour
    m.color.set(hex);
    const base = materialColor;
    const mid = noiseAt(0.5);
    // warm and cool patches, drifts and grains: a flat disc of one colour was most of what a game showed
    m.colorNode = base
      .mul(mix(float(0.84), float(1.07), big.b))
      .mul(mix(vec3(0.94, 0.95, 0.99), vec3(1.03, 1.01, 0.96), mid.g))
      .mul(mix(float(0.96), float(1.03), fine.r));
    m.roughnessNode = mix(float(0.78), float(0.97), fine.r);
    m.normalNode = grainy(flat(0.42), 0.22, 0.3);
    if (caustics) {
      const p = positionLocal;
      const uvA = vec2(p.x, p.z)
        .mul(0.09)
        .add(vec2(time.mul(0.012), time.mul(0.008)));
      const uvB = vec2(p.z, p.x)
        .mul(0.11)
        .sub(vec2(time.mul(0.01), time.mul(0.014)));
      const c = texture(noiseTexture(), uvA).a.min(texture(noiseTexture(), uvB).a);
      m.emissiveNode = vec3(1, 0.98, 0.9).mul(smoothstep(0.55, 0.95, c).mul(0.45));
    }
    return m;
  });
}

/** Grass / foliage: matte, two-scale colour variation; instance colours tint it per bush. */
export function grassMaterial(hex: ColorRepresentation): MeshStandardNodeMaterial {
  return shared(`grass|${new Color(hex).getHexString()}`, () => {
    const m = new MeshStandardNodeMaterial({ roughness: 0.85, metalness: 0 });
    m.userData.lowColor = new Color(hex).getHex();
    const n = noiseAt(0.6);
    // the colour is a material uniform, not a shader constant: one compiled shader serves every colour
    m.color.set(hex);
    const base = materialColor;
    m.colorNode = base
      .mul(mix(float(0.78), float(1.1), n.g))
      .mul(mix(float(0.91), float(1.05), noiseAt(1.6).r));
    m.normalNode = grainy(flat(0.6), 0.45, 0.4);
    return m;
  });
}

/**
 * `grassMaterial` coloured per vertex (V3 1.4): several leaf balls of close shades merged into one mesh draw
 * once instead of once per shade.
 */
export function grassVertexMaterial(): MeshStandardNodeMaterial {
  return shared('grass|vertex', () => {
    const m = grassMaterial('#ffffff').clone();
    m.vertexColors = true;
    // the flat stand-in keeps the vertex colours too: a pink or golden crown stays pink or golden on weak devices
    const low = new MeshLambertNodeMaterial({ vertexColors: true });
    low.userData.shared = true;
    low.userData.isLow = true;
    m.userData = { ...m.userData, shared: true, lowMaterial: low };
    return m;
  });
}

/** The shade of a cloud drifting slowly over the land (v4.1, D156): soft-edged and never deep. */
const cloudShade = () => {
  const at = vec2(positionWorld.x, positionWorld.z).mul(0.027);
  const n = texture(noiseTexture(), at.add(vec2(waterTime.mul(0.0035), waterTime.mul(0.0014)))).b;
  return mix(vec3(0.8, 0.86, 0.95), vec3(1.03, 1.02, 0.99), smoothstep(0.34, 0.56, n));
};

/**
 * The island lawn (D66): the grass colour broken up at five scales — sunny patches, mid mottling, clumps,
 * blade speckle and a very fine grain — sampled in flat xz so close-up views stay crisp instead of blurry.
 * Same one-shader-per-colour trick as `grassMaterial`.
 */
export function lawnMaterial(hex: ColorRepresentation): MeshStandardNodeMaterial {
  return shared(`lawn|${new Color(hex).getHexString()}`, () => {
    const m = new MeshStandardNodeMaterial({ roughness: 0.88, metalness: 0 });
    m.userData.lowColor = new Color(hex).getHex();
    m.color.set(hex);
    const p = positionLocal;
    const xz = vec2(p.x, p.z);
    const tex = noiseTexture();
    const patch = texture(tex, xz.mul(0.07)).b;
    const mottle = texture(tex, xz.mul(0.32)).g;
    const clump = texture(tex, xz.mul(1.4).add(vec2(0.31, 0.17))).g;
    m.normalNode = grainy(xz.mul(0.55), 0.6, 0.45);
    const blade = texture(tex, xz.mul(3.4)).r;
    const grain = texture(tex, xz.mul(9).add(vec2(0.13, 0.57))).r;
    m.colorNode = materialColor
      .mul(mix(vec3(0.8, 0.88, 0.86), vec3(1.1, 1.06, 0.92), patch))
      .mul(mix(float(0.84), float(1.07), mottle))
      .mul(mix(float(0.93), float(1.05), clump))
      .mul(mix(float(0.86), float(1.1), blade.mul(0.6).add(grain.mul(0.4))))
      .mul(cloudShade());
    m.roughnessNode = float(0.8).add(grain.mul(0.15));
    return m;
  });
}

/** Wind strength for every meadow (1 = breeze, 0 = still: reduced motion sets it to 0). */
export const meadowWind = uniform(1);
/** Where someone stands in the meadow (x, z, how far round it the grass lies down); 0 = nobody. */
export const meadowFoot = uniform(new Vector3(0, 0, 0));
/** Height of a meadow tuft in its own space (the sway grows from 0 at the root to full at this height). */
export const MEADOW_BLADE_H = 0.34;

/**
 * Instanced meadow tufts and flowers (V3 1.2): a white base tinted per instance, darker at the root, and a
 * breeze that bends each tuft from the root up — two sines with a per-instance phase so neighbours never
 * move in step. Vertex work only; one shader for every island.
 */
export function meadowMaterial(): MeshStandardNodeMaterial {
  return shared('meadow', () => {
    const m = new MeshStandardNodeMaterial({ roughness: 0.9, metalness: 0, side: DoubleSide });
    // nearly white: every tuft and flower brings its own colour (green here once greyed the pink flowers)
    m.userData.lowColor = 0xd9e6d2;
    const h = positionLocal.y.div(MEADOW_BLADE_H).clamp(0, 1);
    const bend = h.mul(h);
    const ph = instanceIndex.toFloat().mul(2.399);
    const sway = sin(time.mul(1.6).add(ph))
      .mul(0.65)
      .add(sin(time.mul(0.57).add(ph.mul(0.37))).mul(0.35))
      .mul(bend)
      .mul(meadowWind);
    // the grass parts round the friend's feet and lies down where it stands (the instance is placed already here,
    // the blade's own height is in `positionGeometry`)
    const tip = positionGeometry.y.div(MEADOW_BLADE_H).clamp(0, 1);
    const from = positionLocal.xz.sub(meadowFoot.xy);
    const far = from.length().max(0.001);
    const push = float(1)
      .sub(far.div(meadowFoot.z.max(0.001)).clamp(0, 1))
      .mul(tip);
    const away = from.div(far).mul(push).mul(0.34);
    m.positionNode = positionLocal.add(
      vec3(sway.mul(0.07).add(away.x), push.mul(-0.2), sway.mul(0.04).add(away.y)),
    );
    m.colorNode = materialColor.mul(mix(float(0.58), float(1.02), h));
    // the blades' normals point mostly up on both faces; double-sided lighting would flip them down on the back
    // face, which turned half the meadow near-black (V3 1.3 art review) — keep the geometry normal as is
    m.normalNode = normalViewGeometry;
    return m;
  });
}

/** Painted / brushed metal (bomb shells, buckets, rims). */
export function metalMaterial(hex: ColorRepresentation, roughness = 0.32): MeshStandardNodeMaterial {
  return shared(`metal|${new Color(hex).getHexString()}|${roughness}`, () => {
    const m = new MeshStandardNodeMaterial({ roughness, metalness: 0.85 });
    m.userData.lowColor = new Color(hex).getHex();
    const p = positionLocal;
    const brush = texture(noiseTexture(), vec2(p.x.add(p.z).mul(4), p.y.mul(0.05))).r;
    m.color.set(hex); // a uniform: every metal colour shares one shader
    m.roughnessNode = float(roughness).add(brush.mul(0.14));
    return m;
  });
}

export interface JellyMaterial {
  material: MeshPhysicalNodeMaterial;
  /** 0 = calm, 1 = wobbling hard. Decays in the caller. */
  wobble: { value: number };
}

export interface SoapMaterial {
  material: MeshPhysicalNodeMaterial;
  /** 0 = whole, 1 = gone: the film tears open from the front and runs back to the edge. */
  tear: { value: number };
}

/**
 * Soap film: nearly clear in the middle and strong at the edge, with bands of thin-film colour that drift down
 * it (the film is thinner at the top) and two soft window lights. The tint stays: the two bubbles of a pair
 * must be told apart, and the numbers on them read, whatever the film is doing.
 */
export function soapMaterial(hex: ColorRepresentation): SoapMaterial {
  const m = new MeshPhysicalNodeMaterial({ roughness: 0.06, metalness: 0, transparent: true, clearcoat: 1 });
  m.clearcoatRoughness = 0.03;
  m.depthWrite = false; // seen through: what is behind it is never cut out
  const tear = uniform(0);
  m.color.set(hex);
  const n = normalView;
  const facing = n.dot(positionViewDirection).abs().clamp(0, 1);
  const edge = float(1).sub(facing);
  // film thickness: thin at the top, stirred by slow swirls
  const p = positionLocal;
  const swirl = texture(
    noiseTexture(),
    vec2(p.x.add(p.z.mul(0.6)).mul(0.16), p.y.mul(0.2).sub(time.mul(0.012))),
  ).r;
  const film = p.y.mul(-0.55).add(swirl.mul(2.1)).add(edge.mul(1.5)).add(time.mul(0.05));
  const band = cos(vec3(film, film.mul(1.24).add(0.33), film.mul(1.5).add(0.67)).mul(6.283))
    .mul(0.5)
    .add(0.5);
  const sheen = band.mul(smoothstep(0.12, 0.85, edge)).mul(0.62);
  // two windows of the workshop: a big soft one top left, its little reflection bottom right
  const light = (x: number, y: number, r: number) =>
    smoothstep(r, r * 0.55, vec2(n.x.sub(x), n.y.sub(y).mul(1.35).add(n.x.sub(x).mul(0.35))).length());
  const windows = light(-0.5, 0.56, 0.2)
    .mul(0.95)
    .add(light(0.56, -0.55, 0.11).mul(0.55));
  m.colorNode = mix(materialColor, vec3(1), edge.mul(0.25));
  m.emissiveNode = materialColor.mul(0.2).add(sheen).add(windows);
  // the hole opens on the side of the child and runs to the rim, with a bright thick lip
  const gone = p.normalize().z.mul(-0.5).add(0.5);
  const lip = tear.mul(1.15);
  const whole = smoothstep(lip.sub(0.01), lip.add(0.05), gone.add(0.05));
  m.opacityNode = mix(float(0.44), float(0.96), smoothstep(0.15, 1, edge))
    .add(windows.mul(0.5))
    .clamp(0, 1)
    .mul(whole);
  return { material: m, tear };
}

/**
 * Wet, glossy jelly: clear coat + sheen + thin-film shimmer + faked subsurface glow (per slime: own wobble).
 * A soft body brings its own moving skin (`physics/jelly.ts`), so nothing bends here but the gooey ripples.
 */
export function jellyMaterial(hex: ColorRepresentation): JellyMaterial {
  const m = new MeshPhysicalNodeMaterial({
    roughness: 0.14,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: 0.94,
  });
  const wobble = uniform(0);
  // the colour is a material uniform, not a shader constant: one compiled shader serves every colour
  m.color.set(hex);
  const base = materialColor;
  m.colorNode = base;
  m.emissiveNode = base.mul(float(0.16).add(rim(1.6).mul(0.4)));
  // gooey wobble: slower, deeper ripples running up the body
  const w = sin(time.mul(7).add(positionLocal.y.mul(4.5)))
    .mul(wobble)
    .mul(0.1);
  m.positionNode = positionLocal.add(normalLocal.mul(w));
  return { material: m, wobble };
}

/**
 * Gerstner-wave water for a horizontal plane (`geo/shapes.waterPlane`): rolling displacement with
 * analytic normals, Fresnel sky reflection from the environment map, sun glints, crest/edge foam and a
 * soft round edge. The same wave set is evaluated on the CPU (`water/waves.ts`) so floating things bob
 * exactly on the surface.
 */
export function waterMaterial(
  deep: ColorRepresentation = '#11789e',
  shallow: ColorRepresentation = '#3cc0d6',
  radius = 4.6,
  waves: WaveParams = WAVES_POND,
  /** Open sea: no see-through (saves a full-screen blended layer and the seabed under it). */
  opaque = false,
  /**
   * A live mirror of the scene (`reflector()` from three/tsl, its target added to the mesh): the island and
   * its toys wobble in the waves. High tiers only — it renders the scene a second time. Not cached.
   */
  mirror?: ReflectorNode,
  /**
   * An island in the middle: inside this radius the swell lies down (shallow water in its lee), so the foam
   * round the beach is one soft band. Full swell there cut the flat foam into white shards (D100).
   */
  lee = 0,
): MeshStandardNodeMaterial {
  const key = `water|${new Color(deep).getHexString()}|${new Color(shallow).getHexString()}|${radius}|${waves.name}|${opaque}|${lee}`;
  const build = () => {
    const m = new MeshStandardNodeMaterial({ roughness: 0.05, metalness: 0, transparent: !opaque });
    m.userData.lowColor = new Color(opaque ? deep : shallow).getHex();
    const p = positionLocal;
    const xz = vec2(p.x, p.z);
    type N = Node<'float'>;
    const tx: N[] = [];
    const ty: N[] = [];
    const tz: N[] = [];
    const tnx: N[] = [];
    const tnz: N[] = [];
    const tny: N[] = [];
    for (const w of waves.list) {
      const k = (2 * Math.PI) / w.length;
      const c = Math.sqrt(9.8 / k) * w.speed;
      const d = vec2(w.dir[0], w.dir[1]).normalize();
      const f = d
        .dot(xz)
        .mul(k)
        .sub(waterTime.mul(c * k));
      const cf = cos(f);
      const sf = sin(f);
      const qa = w.steep * w.amp;
      tx.push(d.x.mul(cf).mul(qa));
      tz.push(d.y.mul(cf).mul(qa));
      ty.push(sf.mul(w.amp));
      tnx.push(d.x.mul(cf).mul(-k * w.amp));
      tnz.push(d.y.mul(cf).mul(-k * w.amp));
      tny.push(sf.mul(w.steep * k * w.amp));
    }
    const sum = (t: N[]) => t.reduce((a, b) => a.add(b) as N);
    const dx = sum(tx);
    const dy = sum(ty);
    const dz = sum(tz);
    const nx = sum(tnx);
    const nz = sum(tnz);
    const ny = float(1).sub(sum(tny));
    const r = xz.length();
    // keep the shoreline still so the water never pulls away from the bank
    const shore = smoothstep(radius, radius * 0.82, r);
    const swell =
      lee > 0
        ? shore.mul(
            smoothstep(lee, lee * 1.7, r)
              .mul(0.9)
              .add(0.1),
          )
        : shore;
    m.positionNode = p.add(vec3(dx, dy, dz).mul(swell));
    // fine ripples running over the swell: two noise layers scrolling against each other tilt the normal
    // (cheap: two texture reads), so light and reflections shimmer all over the surface
    // the open sea is big: ripples as small as a pond's were finer than a pixel there and turned to grain (D156)
    const fine = opaque ? 0.24 : 0.9;
    const calm = opaque ? 0.4 : 1;
    const rippleA = texture(
      noiseTexture(),
      xz.mul(fine).add(vec2(waterTime.mul(0.07 * calm), waterTime.mul(0.045 * calm))),
    );
    // turned against the first layer: laid square on each other they drew a chequered cloth over the open sea (v4.1)
    const turned = vec2(p.x.mul(0.8).sub(p.z.mul(0.6)), p.x.mul(0.6).add(p.z.mul(0.8)));
    const rippleB = texture(
      noiseTexture(),
      turned.mul(fine * 1.52).sub(vec2(waterTime.mul(0.05 * calm), waterTime.mul(0.08 * calm))),
    );
    // away from the shore long swells take over from the ripples, whose small tile showed from afar
    // (soft lumps of two sizes crossing each other: the fine grain stretched one way read as woven cloth, D156)
    const longA = opaque
      ? texture(noiseTexture(), turned.mul(0.043).add(vec2(waterTime.mul(0.004), waterTime.mul(0.007))))
      : rippleB;
    const longB = opaque
      ? texture(noiseTexture(), xz.mul(0.117).sub(vec2(waterTime.mul(0.011), waterTime.mul(0.006))))
      : rippleB;
    const away = opaque ? smoothstep(radius * 0.24, radius * 0.7, r).mul(0.96) : float(0);
    const chop = vec3(
      mix(rippleA.r.add(rippleB.g).sub(1), longA.g.add(longB.g).sub(1).mul(0.8), away).mul(0.45),
      float(0),
      mix(rippleA.g.add(rippleB.r).sub(1), longA.g.sub(longB.g).mul(0.8), away).mul(0.45),
      // the open sea keeps its ripples past the wave mesh and calms down slowly with distance: cut off at the mesh's
      // edge they drew a ring round the island and left the far sea a flat dark slab (v3.2)
    ).mul(
      opaque
        ? smoothstep(radius * 2.4, radius * 0.6, r)
            .mul(0.85)
            .add(0.06)
        : shore,
    );
    const n = vec3(nx.mul(swell), ny, nz.mul(swell)).add(chop).normalize();
    m.normalNode = transformNormalToView(n);
    const facing = normalView.dot(positionViewDirection).abs().clamp(0, 1);
    const fresnel = float(0.02).add(float(0.98).mul(float(1).sub(facing).pow(5)));
    const crest = smoothstep(waves.foamAt * 1.3, waves.foamAt * 2.2, dy).mul(0.45);
    const scrollA = xz.mul(0.35).add(vec2(waterTime.mul(0.02), waterTime.mul(0.013)));
    const scrollB = turned.mul(0.5).sub(vec2(waterTime.mul(0.017), waterTime.mul(0.021)));
    const ripple = texture(noiseTexture(), scrollA).g;
    // a foam rim where a pond meets its bank; the open sea has no bank (foam there drew a white ring, v3.2)
    const edge = opaque ? float(0) : smoothstep(radius * 0.93, radius * 0.99, r.add(ripple.mul(0.12)));
    const foam = crest.add(edge).clamp(0, 1);
    // pond: deep in the middle; open sea: shallow turquoise around the island, deep blue further out
    const body = opaque
      ? mix(color(new Color(shallow)), color(new Color(deep)), smoothstep(radius * 0.36, radius * 0.75, r))
      : mix(color(new Color(deep)), color(new Color(shallow)), smoothstep(radius * 0.45, radius * 1.05, r));
    // open sea: the far water takes on the sky's blue, so the horizon melts into it instead of a dark band (v3.2)
    const haze = opaque ? smoothstep(radius * 1.2, radius * 5.4, r).mul(0.62) : float(0);
    m.colorNode = mix(mix(body, waterSkyTop, haze), vec3(1, 1, 1), foam.mul(0.85));
    // far out (the open-sea ring) the grazing mirror of a pale sky used to pile up into a white band at the
    // horizon: there the surface turns a little matte and keeps more of its own deep blue (V3)
    const farOut = smoothstep(radius * 1.15, radius * 3.2, r);
    // tiny sparkling glints (sun on wave facets), strongest at grazing angles. Far from the eye one facet is
    // smaller than a pixel and the glints turned to white sand: there the open sea shines softly instead (v4.1)
    const eye = cameraPosition.sub(positionWorld).length();
    const close = opaque ? smoothstep(24, 9, eye) : float(1);
    m.roughnessNode = mix(float(0.04), float(0.6), foam)
      .add(farOut.mul(0.35))
      .add(away.mul(0.14))
      .add(close.oneMinus().mul(0.22));
    const sparkle = texture(noiseTexture(), scrollA.mul(opaque ? 1.3 : 6)).r.mul(
      texture(noiseTexture(), scrollB.mul(opaque ? 1.5 : 7)).r,
    );
    const glint = smoothstep(opaque ? 0.6 : 0.5, opaque ? 0.82 : 0.75, sparkle)
      .mul(float(1).sub(away).pow(2))
      .mul(close);
    // reflection: the sky (or, on high tiers, the live scene) mirrored by the rippled surface, strongest at
    // grazing angles (Fresnel), plus a sharp sun streak dancing on the wave facets
    const toEye = cameraPosition.sub(positionWorld).normalize();
    const refl = reflect(toEye.negate(), n);
    const skyRefl = mix(waterSkyBottom, waterSkyTop, smoothstep(0.0, 0.55, refl.y.max(0)));
    let reflected: Node<'vec3'> = skyRefl;
    if (mirror) {
      // ripple the mirror image with the same chop + swell slopes, and fade to the sky at the very edge
      mirror.uvNode = (mirror.uvNode as unknown as Node<'vec2'>).add(
        vec2(chop.x.add(nx.mul(0.3)), chop.z.add(nz.mul(0.3))).mul(0.06),
      );
      reflected = mix(skyRefl, mirror.rgb, float(0.85));
    }
    const sunStreak = refl.dot(waterSunDir).max(0).pow(220).mul(close.mul(5).add(1));
    const reflectAmount = fresnel
      .mul(0.75)
      .add(0.08)
      .mul(float(1).sub(foam.mul(0.8)))
      .mul(float(1).sub(farOut.mul(0.55)));
    m.emissiveNode = reflected
      .mul(reflectAmount)
      .add(vec3(1, 0.95, 0.82).mul(sunStreak.add(glint.mul(fresnel.add(0.15)).mul(1.4))))
      .add(body.mul(0.06));
    if (!opaque)
      m.opacityNode = mix(float(0.86), float(0.99), fresnel.add(foam).clamp(0, 1)).mul(
        smoothstep(radius, radius * 0.97, r),
      );
    m.userData.lowMaterial = waterLow(deep, shallow, radius, opaque);
    return m;
  };
  return mirror ? build() : shared(key, build);
}

/**
 * Low-tier water: unlit, no vertex waves — but not a flat dark disc: the body colour, a sky tint that grows
 * toward the far side, and bright ripple lines drifting over it (one texture read).
 */
export function waterLow(
  deep: ColorRepresentation,
  shallow: ColorRepresentation,
  radius: number,
  opaque: boolean,
) {
  const key = `waterLow|${new Color(deep).getHexString()}|${new Color(shallow).getHexString()}|${radius}|${opaque}`;
  return shared(key, () => {
    const m = new MeshBasicNodeMaterial({ transparent: !opaque });
    const p = positionLocal;
    const xz = vec2(p.x, p.z);
    const rr = xz.length();
    const body = opaque
      ? mix(color(new Color(shallow)), color(new Color(deep)), smoothstep(radius * 0.36, radius * 0.75, rr))
      : mix(color(new Color(deep)), color(new Color(shallow)), smoothstep(radius * 0.45, radius * 1.05, rr));
    const toEye = cameraPosition.sub(positionWorld).normalize();
    const grazing = float(1).sub(toEye.y.abs()).pow(3);
    // on the open sea long soft swells: a fine hard-edged pattern there read as white grit (V3 3.4)
    const n = texture(
      noiseTexture(),
      xz.mul(opaque ? vec2(0.08, 0.17) : vec2(0.6, 0.6)).add(vec2(waterTime.mul(0.03), waterTime.mul(0.02))),
    );
    const lines = opaque ? smoothstep(0.45, 0.9, n.r).mul(0.24) : smoothstep(0.58, 0.74, n.r).mul(0.3);
    m.colorNode = mix(body, waterSkyTop, grazing.mul(0.55)).add(vec3(lines, lines, lines));
    if (!opaque) m.opacityNode = float(0.9).mul(smoothstep(radius, radius * 0.97, rr));
    m.userData.shared = true;
    m.userData.isLow = true;
    return m;
  });
}

/**
 * Inverted-hull outline: a back-face copy pushed out along normals. The realistic look (D16) no longer
 * outlines the scene; kept for gameplay highlights only (one extra draw call per use).
 */
export function addOutline(target: Mesh, thickness = 0.035, hex: ColorRepresentation = '#3b3355'): Mesh {
  const mat = new MeshBasicNodeMaterial({ side: BackSide });
  mat.colorNode = color(new Color(hex));
  mat.positionNode = positionLocal.add(normalLocal.mul(thickness));
  const hull = new Mesh(target.geometry as BufferGeometry, mat);
  hull.name = 'outline';
  hull.raycast = () => {};
  target.add(hull);
  return hull;
}
