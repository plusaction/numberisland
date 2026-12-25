/**
 * What hangs on the island's number tree (V3 3.3): one spot per skill, showing a leaf, a blossom or a fruit —
 * three different shapes, not only colours (P9). Everything is one vertex-coloured mesh, one draw call.
 */
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Matrix4,
  Mesh,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three/webgpu';
import { toyVertexMaterial } from '../../engine/tsl/materials';

/** The crown's leaf balls: x, y, z, radius, lightness shift (centre = the crown group). */
export const CROWN_BALLS: readonly (readonly [number, number, number, number, number])[] = [
  [0, 0.05, 0, 0.95, 0],
  [0.72, -0.18, 0.18, 0.66, -0.04],
  [-0.66, -0.12, 0.32, 0.64, 0.03],
  [0.1, -0.2, -0.74, 0.62, -0.02],
  [-0.28, -0.25, -0.5, 0.55, 0.05],
  [0.3, -0.28, 0.68, 0.56, 0.04],
  [0.08, 0.72, 0.05, 0.62, 0.06],
];

const UP = new Vector3(0, 1, 0);

/** How far the crown reaches from its centre in a direction (the outermost leaf ball the ray leaves). */
function reach(dir: Vector3): number {
  let far = 0;
  for (const [x, y, z, r] of CROWN_BALLS) {
    const along = x * dir.x + y * dir.y + z * dir.z;
    const off2 = x * x + y * y + z * z - along * along;
    if (off2 < r * r) far = Math.max(far, along + Math.sqrt(r * r - off2));
  }
  return far;
}

/** Outward direction of spot `i` of `n`: a lower ring all round and a few near the top, so every side has some. */
function spotDir(i: number, n: number): Vector3 {
  const top = Math.round(n * 0.38);
  const step = n / Math.max(1, top);
  const upper = top > 0 && Math.floor((i + 1) / step) > Math.floor(i / step);
  const before = Math.floor(i / step);
  const a = upper ? 0.9 + (before / top) * Math.PI * 2 : 0.35 + ((i - before) / (n - top)) * Math.PI * 2;
  const el = upper ? 0.72 : 0.12 + (i % 2) * 0.16;
  return new Vector3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
}

type Part = { geo: BufferGeometry; hex: string };

/** Paint and place parts into one list of plain, unindexed geometries. */
function put(out: BufferGeometry[], parts: Part[], m: Matrix4) {
  const c = new Color();
  for (const { geo, hex } of parts) {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()) as BufferGeometry;
    geo.dispose();
    for (const name of Object.keys(g.attributes))
      if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    g.applyMatrix4(m);
    c.set(hex);
    const n = g.getAttribute('position').count;
    const col = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) col.set([c.r, c.g, c.b], k * 3);
    g.setAttribute('color', new Float32BufferAttribute(col, 3));
    out.push(g);
  }
}

/** One paddle leaf lying along +x, its tip a little up. */
const paddle = (len: number, w: number, turn: number, lift: number) =>
  new SphereGeometry(1, 12, 8)
    .scale(len / 2, 0.035, w / 2)
    .translate(len / 2, 0, 0)
    .rotateZ(lift)
    .rotateY(turn);

const STEM = '#7a4f33';

/** A pair of bright young leaves on a short stem (+y = away from the crown). */
const leafParts = (): Part[] => [
  { geo: new CylinderGeometry(0.03, 0.04, 0.2, 8).translate(0, 0.06, 0), hex: '#6fae3c' },
  { geo: paddle(0.36, 0.2, 0.3, 0.55).translate(0, 0.14, 0), hex: '#c9f06a' },
  { geo: paddle(0.3, 0.17, 0.3 + Math.PI, 0.55).translate(0, 0.14, 0), hex: '#a6dd4b' },
];

/** Five round white petals and a yellow heart, facing away from the crown. */
const blossomParts = (): Part[] => {
  const parts: Part[] = [];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    parts.push({
      geo: new SphereGeometry(1, 12, 8)
        .scale(0.14, 0.05, 0.12)
        .translate(0.15, 0, 0)
        .rotateZ(0.22)
        .rotateY(a)
        .translate(0, 0.06, 0),
      hex: k % 2 ? '#fff4fa' : '#ffffff',
    });
  }
  parts.push({
    geo: new SphereGeometry(0.085, 12, 10).scale(1, 0.7, 1).translate(0, 0.1, 0),
    hex: '#ffc93d',
  });
  return parts;
};

/** A shiny red apple with a stem and one leaf (upright, not turned with the crown). */
const fruitParts = (): Part[] => [
  { geo: new SphereGeometry(0.2, 18, 14).scale(1, 0.92, 1), hex: '#f0433f' },
  { geo: new CylinderGeometry(0.018, 0.024, 0.13, 6).translate(0, 0.22, 0), hex: STEM },
  { geo: paddle(0.2, 0.11, 0.6, 0.45).translate(0.01, 0.23, 0), hex: '#8fd64a' },
];

export interface GrowthTree {
  mesh: Mesh;
  /** One stage (0–3) per skill, in tree order. */
  set(stages: readonly number[]): void;
}

export function createGrowthTree(): GrowthTree {
  const mesh = new Mesh(new BufferGeometry(), toyVertexMaterial('0.4|0.35'));
  mesh.visible = false;
  let shown = '';
  return {
    mesh,
    set(stages) {
      const key = stages.join('');
      if (key === shown) return;
      shown = key;
      const geos: BufferGeometry[] = [];
      const m = new Matrix4();
      const q = new Quaternion();
      // a bit larger than life: they are read from across the island
      const size = new Vector3(1.35, 1.35, 1.35);
      stages.forEach((s, i) => {
        if (s <= 0) return;
        const dir = spotDir(i, stages.length);
        const r = reach(dir);
        if (s >= 3) {
          // the apple hangs just outside the leaves
          m.compose(dir.clone().multiplyScalar(r + 0.06), q.identity(), size);
          put(geos, fruitParts(), m);
          return;
        }
        q.setFromUnitVectors(UP, dir);
        m.compose(dir.clone().multiplyScalar(r - 0.01), q, size);
        put(geos, s === 2 ? blossomParts() : leafParts(), m);
      });
      mesh.geometry.dispose();
      mesh.geometry = (geos.length ? mergeGeometries(geos, false) : null) ?? new BufferGeometry();
      for (const g of geos) g.dispose();
      mesh.visible = geos.length > 0;
      mesh.castShadow = geos.length > 0;
      if (geos.length) mesh.geometry.computeBoundingSphere();
    },
  };
}
