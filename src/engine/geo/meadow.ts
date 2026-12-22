/**
 * Swaying meadow (V3 1.2): grass tufts and a few flowers, each kind one InstancedMesh (one draw call), on a
 * ring of lawn. Placement is seeded and keeps clear of everything the caller lists (portals, paths, houses,
 * play areas). The count follows the quality tier; with reduced motion the breeze stops (`meadowWind`).
 */
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three/webgpu';
import type { Tier } from '../quality/quality';
import { MEADOW_BLADE_H, meadowMaterial, meadowWind } from '../tsl/materials';

export interface Keepout {
  x: number;
  z: number;
  r: number;
}
export interface MeadowOptions {
  /** Lawn ring to cover (island units). */
  inner: number;
  outer: number;
  /** Ground height of the lawn top. */
  y: number;
  tier: Tier;
  /** Tuft colours (tinted per instance) and flower colours. */
  grass: readonly string[];
  flowers: readonly string[];
  /** Places to leave bare. */
  avoid: readonly Keepout[];
  /** Only where this says yes (a play top that is not round). */
  inside?: (x: number, z: number) => boolean;
  /** Ring paths to leave bare: radius and half width. */
  bareRings?: readonly { r: number; w: number }[];
  /** Seeded 0..1 source (the scene's rng), so the meadow is the same every visit. */
  rand: () => number;
  still: boolean;
  /** Tufts per tier before keep-outs (the default suits a hub island). */
  counts?: Partial<Record<Tier, number>>;
}

const COUNTS: Record<Tier, number> = { low: 160, balanced: 340, high: 560, ultra: 760 };

/** Three tapered blades fanned around the root, each a 3-segment strip leaning out a little. */
function tuftGeometry(): BufferGeometry {
  const pos: number[] = [];
  const nrm: number[] = [];
  const idx: number[] = [];
  const H = MEADOW_BLADE_H;
  for (let b = 0; b < 3; b++) {
    const a = (b / 3) * Math.PI * 2 + 0.4;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const lean = 0.07 + b * 0.03;
    const h = H * (0.7 + b * 0.13);
    const base = pos.length / 3;
    for (let j = 0; j <= 3; j++) {
      const t = j / 3;
      // chunky toy blades with a soft round-ish tip, not thin wild grass
      const w = 0.06 * (1 - t * t * 0.75);
      const out = lean * t * t;
      const cx = ca * out;
      const cz = sa * out;
      // the strip faces sideways to its lean direction
      pos.push(cx - sa * w, h * t, cz + ca * w, cx + sa * w, h * t, cz - ca * w);
      // normals mostly up: soft, even light on both faces (no black backs)
      nrm.push(ca * 0.3, 0.95, sa * 0.3, ca * 0.3, 0.95, sa * 0.3);
    }
    for (let j = 0; j < 3; j++) {
      const i = base + j * 2;
      idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nrm, 3));
  g.setIndex(idx);
  return g;
}

/** A five-petal flower head on a short stem, its top at the tuft height so it sways with the grass. */
function flowerGeometry(): BufferGeometry {
  const pos: number[] = [];
  const nrm: number[] = [];
  const idx: number[] = [];
  const top = MEADOW_BLADE_H * 0.95;
  // stem: one thin strip
  pos.push(-0.008, 0, 0, 0.008, 0, 0, -0.008, top, 0, 0.008, top, 0);
  for (let k = 0; k < 4; k++) nrm.push(0, 1, 0);
  idx.push(0, 1, 2, 1, 3, 2);
  // head: a centre fan of 10 points (petal tips and notches)
  const c = pos.length / 3;
  pos.push(0, top + 0.01, 0);
  nrm.push(0, 1, 0);
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    const r = k % 2 === 0 ? 0.07 : 0.035;
    pos.push(Math.cos(a) * r, top, Math.sin(a) * r);
    nrm.push(0, 1, 0);
  }
  for (let k = 0; k < 10; k++) idx.push(c, c + 1 + ((k + 1) % 10), c + 1 + k);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nrm, 3));
  g.setIndex(idx);
  return g;
}

export interface Meadow {
  tufts: InstancedMesh;
  flowers: InstancedMesh;
  dispose(): void;
}

export function createMeadow(o: MeadowOptions): Meadow {
  meadowWind.value = o.still ? 0 : 1;
  const want = o.counts?.[o.tier] ?? COUNTS[o.tier];
  const spots: { x: number; z: number; s: number; a: number }[] = [];
  const clear = (x: number, z: number) =>
    (o.inside?.(x, z) ?? true) &&
    o.avoid.every((k) => (x - k.x) ** 2 + (z - k.z) ** 2 > k.r * k.r) &&
    (o.bareRings ?? []).every((ring) => Math.abs(Math.hypot(x, z) - ring.r) > ring.w);
  // tufts grow in little clumps (a designed lawn, not an even scatter): clump centres first, tufts round them
  const centres: { x: number; z: number }[] = [];
  for (let i = 0; i < want && centres.length < Math.ceil(want / 6); i++) {
    const r = Math.sqrt(o.inner * o.inner + o.rand() * (o.outer * o.outer - o.inner * o.inner));
    const a = o.rand() * Math.PI * 2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (clear(x, z)) centres.push({ x, z });
  }
  for (let i = 0; i < want * 3 && spots.length < want && centres.length; i++) {
    const c = centres[i % centres.length] as { x: number; z: number };
    const a = o.rand() * Math.PI * 2;
    const d = Math.sqrt(o.rand()) * 0.42;
    const x = c.x + Math.cos(a) * d;
    const z = c.z + Math.sin(a) * d;
    const s = 0.75 + o.rand() * 0.5;
    const turn = o.rand() * Math.PI * 2;
    const r = Math.hypot(x, z);
    if (r > o.inner && r < o.outer && clear(x, z)) spots.push({ x, z, s, a: turn });
  }
  const nFlowers = Math.floor(spots.length / 7);
  const mat = meadowMaterial();
  const tufts = new InstancedMesh(tuftGeometry(), mat, Math.max(1, spots.length - nFlowers));
  const flowers = new InstancedMesh(flowerGeometry(), mat, Math.max(1, nFlowers));
  tufts.name = 'meadow-tufts';
  flowers.name = 'meadow-flowers';
  tufts.receiveShadow = true;
  flowers.receiveShadow = true;
  const m = new Matrix4();
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const tint = new Color();
  let t = 0;
  let f = 0;
  spots.forEach((p, i) => {
    q.setFromAxisAngle(up, p.a);
    m.compose(new Vector3(p.x, o.y, p.z), q, new Vector3(p.s, p.s, p.s));
    if (i % 7 === 3 && f < nFlowers) {
      flowers.setMatrixAt(f, m);
      flowers.setColorAt(f, tint.set(o.flowers[f % o.flowers.length] ?? '#ffffff'));
      f++;
    } else if (t < tufts.count) {
      tufts.setMatrixAt(t, m);
      tufts.setColorAt(
        t,
        tint.set(o.grass[t % o.grass.length] ?? '#7cc96f').offsetHSL(0, 0, (p.s - 1) * 0.08),
      );
      t++;
    }
  });
  tufts.count = t;
  flowers.count = f;
  for (const im of [tufts, flowers]) {
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
  }
  return {
    tufts,
    flowers,
    dispose() {
      tufts.removeFromParent();
      flowers.removeFromParent();
      tufts.geometry.dispose();
      flowers.geometry.dispose();
      tufts.dispose();
      flowers.dispose();
    },
  };
}
