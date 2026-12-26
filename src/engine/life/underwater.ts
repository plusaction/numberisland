/**
 * What makes a place look under water (V3 5.1): the net of light on the sand, shafts of light, swaying seaweed,
 * rising bubbles and tube corals. The coral village and its four games share these; each is one draw.
 */
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  float,
  instanceIndex,
  materialColor,
  mix,
  normalView,
  positionLocal,
  positionViewDirection,
  sin,
  smoothstep,
  texture,
  type uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import {
  AdditiveBlending,
  type BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicNodeMaterial,
  MeshLambertNodeMaterial,
  MeshStandardNodeMaterial,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  TorusGeometry,
  Vector3,
} from 'three/webgpu';
import { ball } from '../geo/shapes';
import { toyMaterial } from '../tsl/materials';
import { noiseTexture } from '../tsl/noise-texture';

/** Seconds of flowing water; the owner moves it on (never in reduced motion). */
export type Flow = ReturnType<typeof uniform<'float', number>>;

export interface Weed {
  x: number;
  z: number;
  /** Where its root stands (default 0.2). */
  y?: number;
  h: number;
  hex: string;
}

export const WEED_GREENS = ['#2fb39a', '#5fcf8a', '#1f9fa0', '#9adf6a'] as const;

/** Light added over the picture (no surface of its own). */
const glow = () =>
  new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });

/** The wandering net of light the waves throw on the village's sand and, fainter, on the bed: one draw. */
export function lightNet(
  flow: Flow,
  /** The play top: its radius and height. */
  top: { r: number; y: number },
  /** The bed round it. */
  bed: { from: number; to: number; y: number },
): Mesh {
  const m = glow();
  const p = positionLocal;
  const xz = vec2(p.x, p.z);
  const a = texture(noiseTexture(), xz.mul(0.085).add(vec2(flow.mul(0.012), flow.mul(0.008)))).a;
  const b = texture(noiseTexture(), xz.yx.mul(0.105).sub(vec2(flow.mul(0.01), flow.mul(0.014)))).a;
  const far = xz.length();
  const how = mix(
    smoothstep(top.r, top.r - 1.3, far).mul(0.44),
    smoothstep(bed.to, bed.from + 0.8, far).mul(0.22),
    smoothstep(top.r, top.r + 0.3, far),
  );
  m.colorNode = vec3(1, 0.98, 0.86).mul(smoothstep(0.4, 0.95, a.min(b)).mul(how));
  const on = new CircleGeometry(top.r, 48).rotateX(-Math.PI / 2).translate(0, top.y, 0);
  const round = new RingGeometry(bed.from, bed.to, 48).rotateX(-Math.PI / 2).translate(0, bed.y, 0);
  const net = new Mesh(mergeGeometries([on, round], false) ?? on, m);
  net.renderOrder = 1;
  return net;
}

/**
 * Shafts of light behind the place, one draw. A stage looks down at the sand, so it sees only the foot of tall far
 * shafts: `near` ones stand just behind the play top, reach down to the bed and sway with the flow (v3.2).
 */
export function lightShafts(near?: { flow: Flow }): Mesh {
  const geos: BufferGeometry[] = [];
  const xs = near ? [-12.5, -8.6, -4, 1.2, 5.8, 10.4, 14.5] : [-13, -6.5, 0.5, 7, 14];
  xs.forEach((x, i) => {
    const g = new PlaneGeometry((near ? 1.5 : 2.6) + (i % 3) * (near ? 0.75 : 1.1), near ? 13 : 26);
    g.rotateZ(near ? -0.42 + i * 0.02 : -0.24 + i * 0.03);
    g.translate(x, near ? 4.6 : 9, near ? -9.2 - (i % 3) * 2.1 : -19 - (i % 2) * 4);
    // the shading pass reads a see-through surface's normal over what is behind it: give it the bed's (straight
    // up), or it takes each shaft for a wall and darkens it
    const nor = g.getAttribute('normal');
    for (let k = 0; k < nor.count; k++) nor.setXYZ(k, 0, 1, 0);
    geos.push(g);
  });
  const geo = mergeGeometries(geos, false) ?? new PlaneGeometry(1, 1);
  for (const g of geos) g.dispose();
  const m = glow();
  m.side = DoubleSide;
  m.fog = false;
  const u = uv();
  const across = float(1).sub(u.x.sub(0.5).abs().mul(2)).clamp(0, 1);
  const soft = across.mul(across);
  if (near) {
    const breathe = sin(near.flow.mul(0.55).add(positionLocal.x.mul(0.9)))
      .mul(0.22)
      .add(0.78);
    const down = smoothstep(0, 0.34, u.y).mul(u.y.mul(0.55).add(0.45));
    m.colorNode = vec3(0.85, 0.98, 0.94).mul(soft.mul(down).mul(breathe).mul(0.5));
  } else m.colorNode = vec3(0.75, 0.95, 1).mul(soft.mul(u.y.mul(u.y)).mul(0.42));
  return new Mesh(geo, m);
}

/** Seaweed ribbons that sway from the root up: one instanced draw. */
export function seaweed(spots: readonly Weed[], flow: Flow) {
  const strip = new PlaneGeometry(0.16, 1, 1, 8);
  strip.translate(0, 0.5, 0);
  // narrower toward the tip, a gentle S along the way
  const pos = strip.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    pos.setX(i, pos.getX(i) * (1 - y * y * 0.75));
    pos.setZ(i, Math.sin(y * 7) * 0.05);
  }
  strip.computeVertexNormals();
  const m = new MeshStandardNodeMaterial({ roughness: 0.75, side: DoubleSide });
  const sway = (scale: number) =>
    sin(flow.mul(1.1).add(instanceIndex.toFloat().mul(1.9)).add(positionLocal.y.mul(2.4)))
      .mul(positionLocal.y.mul(positionLocal.y))
      .mul(scale);
  const bend = positionLocal.add(vec3(sway(0.2), 0, sway(0.12)));
  m.positionNode = bend;
  m.colorNode = materialColor.mul(mix(float(0.62), float(1.12), positionLocal.y));
  const low = new MeshLambertNodeMaterial({ side: DoubleSide });
  low.positionNode = bend;
  m.userData.lowMaterial = low;
  const mesh = new InstancedMesh(strip, m, spots.length);
  const mat = new Matrix4();
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const c = new Color();
  spots.forEach((s, i) => {
    q.setFromAxisAngle(up, i * 2.4);
    mesh.setMatrixAt(i, mat.compose(new Vector3(s.x, s.y ?? 0.2, s.z), q, new Vector3(1.25, s.h, 1.25)));
    mesh.setColorAt(i, c.set(s.hex));
  });
  return { mesh, low };
}

/** Bubbles rising from springs in the sand: one instanced draw. `place(t)` moves them. */
export function risingBubbles(
  springs: readonly { x: number; z: number }[],
  count: number,
  y = 0.3,
  rise = 5.2,
) {
  const mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const facing = normalView.dot(positionViewDirection).abs().clamp(0, 1);
  mat.colorNode = vec3(0.92, 0.99, 1);
  mat.opacityNode = mix(float(0.95), float(0.16), smoothstep(0.15, 0.7, facing));
  const mesh = new InstancedMesh(ball(1, 12), mat, count);
  mesh.frustumCulled = false;
  const m4 = new Matrix4();
  const place = (t: number) => {
    for (let i = 0; i < count; i++) {
      const s = springs[i % springs.length] as { x: number; z: number };
      const k = (t * (0.09 + (i % 5) * 0.012) + i * 0.618) % 1;
      const r = (0.035 + (i % 4) * 0.018) * Math.min(1, k * 8) * (k > 0.93 ? (1 - k) / 0.07 : 1);
      m4.makeScale(r, r, r).setPosition(
        s.x + Math.sin(t * 1.3 + i) * 0.12 + Math.cos(i * 2.2) * 0.14,
        y + k * rise,
        s.z + Math.cos(t * 1.1 + i * 1.7) * 0.12,
      );
      mesh.setMatrixAt(i, m4);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  return { mesh, place };
}

/** Tube corals: a bunch of open pipes about 1 tall. */
export function tubeCoral(hex: string): Group {
  const g = new Group();
  for (let j = 0; j < 5; j++) {
    const hgt = 0.6 + ((j * 37) % 10) * 0.09;
    const [x, z] = [Math.cos(j * 1.3) * 0.26, Math.sin(j * 1.3) * 0.26];
    const tube = new Mesh(new CylinderGeometry(0.17, 0.12, hgt, 12), toyMaterial(hex, { finish: 'satin' }));
    tube.position.set(x, hgt / 2, z);
    const lip = new Mesh(new TorusGeometry(0.15, 0.045, 8, 16), toyMaterial('#fff2e0', { finish: 'satin' }));
    lip.rotation.x = Math.PI / 2;
    lip.position.set(x, hgt, z);
    g.add(tube, lip);
  }
  return g;
}
