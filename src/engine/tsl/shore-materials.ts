/** The coast's surfaces (v4.1, D156): sand that darkens where the sea wets it, and the waves that wash over it. */
import {
  materialColor,
  mix,
  normalViewGeometry,
  positionLocal,
  smoothstep,
  texture,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import {
  Color,
  type ColorRepresentation,
  MeshBasicNodeMaterial,
  MeshStandardNodeMaterial,
  type Node,
} from 'three/webgpu';
import { WASH_IN, WASH_OUT } from '../geo/shore';
import { sandMaterial, shared, waterTime } from './materials';
import { noiseTexture } from './noise-texture';

type N = Node<'float'>;

/** Sand that is wet and dark by the water line (`sea`: its height in the mesh's own space). */
export function beachMaterial(hex: ColorRepresentation, sea: number): MeshStandardNodeMaterial {
  return shared(`beach|${new Color(hex).getHexString()}|${sea}`, () => {
    const dry = sandMaterial(hex);
    const m = dry.clone() as MeshStandardNodeMaterial;
    m.userData = { lowColor: new Color(hex).getHex() };
    const p = positionLocal;
    // the wet line is ragged: the last big wave did not reach equally far everywhere
    const n = texture(noiseTexture(), vec2(p.x, p.z).mul(0.12)).g;
    const line = n.mul(0.12).add(-0.06);
    const wet = smoothstep(sea * 0.42, sea * 0.86, p.y.add(line));
    m.colorNode = (dry.colorNode as Node<'vec3'>).mul(mix(vec3(1, 1, 1), vec3(0.8, 0.74, 0.7), wet));
    m.roughnessNode = mix(dry.roughnessNode as N, 0.28, wet) as N;
    return m;
  });
}

/**
 * The water at the beach: a clear, pale shallow, and two waves that come in one after the other, break into a lacy
 * line and run out on the sand. Lies on `washStrip`; whatever the sea under it does, the coast keeps its foam.
 */
export function washMaterial(shallow: ColorRepresentation): MeshStandardNodeMaterial {
  return shared(`wash|${new Color(shallow).getHexString()}`, () => {
    const m = new MeshStandardNodeMaterial({ roughness: 0.32, metalness: 0, transparent: true });
    m.depthWrite = false;
    m.userData.lowColor = 0xffffff;
    m.color.set(shallow);
    const p = positionLocal;
    const xz = vec2(p.x, p.z);
    const d = uv()
      .x.mul(WASH_IN + WASH_OUT)
      .sub(WASH_IN) as N;
    const tex = noiseTexture();
    const slow = texture(tex, xz.mul(0.045).add(vec2(waterTime.mul(0.004), 0))).g;
    const rag = texture(tex, xz.mul(0.17).add(vec2(0, waterTime.mul(0.008)))).g.sub(0.5);
    const lace = texture(tex, xz.mul(0.26).add(vec2(waterTime.mul(0.01), waterTime.mul(-0.007)))).a;
    const wave = (shift: number) => {
      const ph = waterTime.mul(0.11).add(shift).add(slow.mul(0.7)).fract();
      // fast over the shallows, slower and slower up the sand
      const at = mix(1.25, -0.2, ph.oneMinus().pow(1.8).oneMinus()).add(rag.mul(0.34));
      const off = d.sub(at);
      const show = smoothstep(0, 0.22, ph).mul(smoothstep(1, 0.72, ph));
      const crest = smoothstep(-0.035, 0, off).mul(smoothstep(0.13, 0.02, off));
      const trail = smoothstep(-0.01, 0.05, off)
        .mul(smoothstep(0.62, 0.05, off))
        .mul(smoothstep(0.5, 0.2, lace));
      return crest.add(trail.mul(0.75)).mul(show);
    };
    const edge = smoothstep(0.1, 0, d.sub(rag.mul(0.12)).abs()).mul(0.45);
    const foam = wave(0).add(wave(0.5)).add(edge).clamp(0, 1);
    const clear = smoothstep(-0.03, 0.05, d)
      .mul(smoothstep(WASH_OUT, 0, d))
      .mul(0.72);
    m.colorNode = mix(materialColor, vec3(1, 1, 1), foam);
    m.normalNode = normalViewGeometry;
    m.opacityNode = clear.max(foam.mul(0.95));
    // weak devices: the same coast, one still line of foam
    const low = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    low.opacityNode = smoothstep(0.3, 0.02, d.sub(rag.mul(0.2)).abs()).mul(0.8);
    low.userData = { shared: true, isLow: true };
    m.userData.lowMaterial = low;
    return m;
  });
}
