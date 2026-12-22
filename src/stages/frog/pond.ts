/**
 * The frog's pond (D97): a sandy bank that slopes into the water, pebbles along the waterline, koi, and the
 * living water itself (`engine/water/pool.ts`). Lily pads float in it: they ride the rings, dip when the frog
 * lands and send rings of their own. Decoration only — the number line stays where the rules need it.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  type Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  type Object3D,
  Quaternion,
  Vector2,
  Vector3,
} from 'three/webgpu';
import { createRng } from '../../domain/rng/rng';
import { ball, cached, waterPlane } from '../../engine/geo/shapes';
import { sandMaterial, toyMaterial, toyVertexMaterial } from '../../engine/tsl/materials';
import { createKoi, scareKoi, swimKoi } from '../../engine/water/koi';
import { pondMaterial } from '../../engine/water/pond-material';
import { createPool, type Floating } from '../../engine/water/pool';
import type { FrogLook, PondWeather } from './maps';

/** The round water mesh and how it is stretched into an oval long enough for the number line. */
const R = 4.6;
const SX = 1.5;
const SZ = 0.76;
const RX = R * SX;
const RZ = R * SZ;
/** Height of the calm water. */
export const WATER_Y = 0.15;
/** How high a leaf lies above the water under it. */
const LEAF_UP = 0.05;

const KOI = [
  ['#fff6ec', '#ff7a3c'],
  ['#ffb347', '#fff1dc'],
  ['#fffaf2', '#f2553d'],
] as const;

/**
 * A lily leaf, 1 unit in radius: a notch, veins and a rim that curls up a little. Coloured per vertex, so all
 * leaves of one green share a geometry.
 */
function leafGeometry(hex: string): BufferGeometry {
  const SEG = 72;
  const RINGS = [0.16, 0.45, 0.75, 0.93, 1];
  const NOTCH = 0.34;
  const green = new Color(hex);
  const vein = green.clone().lerp(new Color('#f4ffd8'), 0.42);
  const edge = green.clone().multiplyScalar(0.78);
  const pos: number[] = [0, 0.03, 0];
  const col: number[] = [vein.r, vein.g, vein.b];
  const c = new Color();
  const ringOf = (k: number, y: (a: number) => number, tint: (a: number) => Color) => {
    for (let i = 0; i <= SEG; i++) {
      // the notch opens to the back right, away from the number
      const a = -0.9 + NOTCH / 2 + (i / SEG) * (Math.PI * 2 - NOTCH);
      const end = Math.min(i, SEG - i);
      const r = k * (end < 3 ? 1 - (3 - end) * 0.025 * k : 1);
      pos.push(Math.cos(a) * r, y(a), Math.sin(a) * r);
      const t = tint(a);
      col.push(t.r, t.g, t.b);
    }
  };
  for (const k of RINGS) {
    ringOf(
      k,
      (a) => 0.03 + 0.06 * k ** 5 + 0.012 * k * Math.cos(a * 9),
      (a) => {
        const ray = Math.max(0, Math.cos(a * 9)) ** 14 * (1 - k * 0.55);
        return c
          .copy(green)
          .lerp(vein, ray)
          .lerp(edge, k > 0.95 ? 0.7 : 0);
      },
    );
  }
  // the thick rim going down to the water
  ringOf(
    0.95,
    () => -0.045,
    () => c.copy(edge),
  );
  const idx: number[] = [];
  const at = (ring: number, i: number) => 1 + ring * (SEG + 1) + i;
  for (let i = 0; i < SEG; i++) idx.push(0, at(0, i + 1), at(0, i));
  for (let k = 0; k < RINGS.length; k++)
    for (let i = 0; i < SEG; i++)
      idx.push(at(k, i), at(k, i + 1), at(k + 1, i + 1), at(k, i), at(k + 1, i + 1), at(k + 1, i));
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function createPond(
  root: Group,
  look: FrogLook,
  weather: PondWeather,
  centreZ: number,
  still: boolean,
  solve: boolean,
) {
  const rng = createRng(`pond-${look.water[0]}`);
  const pool = createPool(RX, RZ, solve);
  const koi = createKoi(KOI);

  // the bank: rises out of the scenery, dips under the water — so the waterline itself moves with the waves
  const profile = [
    [4.94, 0.02],
    [4.9, 0.12],
    [4.8, 0.195],
    [4.68, 0.215],
    [4.56, 0.185],
    [4.44, 0.12],
    [4.3, 0.06],
    [0, 0.06],
  ].map(([r, y]) => new Vector2(r, y));
  const bank = new Mesh(new LatheGeometry(profile, 96), sandMaterial(look.bank));
  bank.scale.set(SX, 1, SZ);
  bank.position.z = centreZ;
  bank.receiveShadow = true;
  root.add(bank);

  const bed = new Color(look.bank).lerp(new Color('#d6d0b8'), 0.6);
  const water = new Mesh(
    waterPlane(4.52, 128),
    pondMaterial({ deep: look.water[0], shallow: look.water[1], bed }, pool.texture, koi, {
      radius: R,
      rx: RX,
      rz: RZ,
    }),
  );
  water.name = 'pond-water';
  water.scale.set(SX, 1, SZ);
  water.position.set(0, WATER_Y, centreZ);
  water.receiveShadow = true;
  root.add(water);

  // round pebbles along the waterline, in little groups
  const N = 54;
  const stones = new InstancedMesh(ball(1, 12), toyMaterial('#ffffff', { finish: 'satin' }), N);
  const m4 = new Matrix4();
  const q = new Quaternion();
  const p = new Vector3();
  const s = new Vector3();
  const up = new Vector3(0, 1, 0);
  const tints = ['#c9ced6', '#e6ddd0', '#b3bccb', '#d8c3a8', '#f1ece4'].map((h) => new Color(h));
  for (let i = 0; i < N; i++) {
    const a = (Math.floor(i / 3) / (N / 3)) * Math.PI * 2 + rng.float() * 0.3;
    const r = 4.36 + rng.float() * 0.3;
    const size = 0.07 + rng.float() ** 2 * 0.17;
    p.set(Math.cos(a) * r * SX, 0.13 + size * 0.15, centreZ + Math.sin(a) * r * SZ);
    q.setFromAxisAngle(up, rng.float() * 6);
    stones.setMatrixAt(i, m4.compose(p, q, s.set(size * 1.25, size * 0.62, size)));
    stones.setColorAt(i, tints[i % tints.length] as Color);
  }
  stones.receiveShadow = true;
  stones.castShadow = true;
  root.add(stones);

  // pads come and go with each question: the leaf's shape stays
  const leaf = (hex: string) => {
    const m = new Mesh(
      cached(`lily|${hex}`, () => leafGeometry(hex)),
      toyVertexMaterial('0.42|0.25'),
    );
    m.receiveShadow = true;
    m.castShadow = true;
    return m;
  };

  /** Flowers that float along (they keep their own index after the pads). */
  let drifters: { o: Object3D; x: number; z: number; r: number }[] = [];
  let pads = 0;
  let t = 0;
  let next = 0.5;
  const f: Floating = { x: 0, y: 0, z: 0, sx: 0, sz: 0 };
  // forward axes for a leaf leaning with the water
  const normal = new Vector3();
  const lean = (o: Object3D, k: number) => {
    normal.set(-f.sx * k, 1, -f.sz * k).normalize();
    o.quaternion.setFromUnitVectors(up, normal);
  };
  const placeDrifters = () => {
    drifters.forEach((d, i) => {
      pool.place(pads + i, d.x, d.z, d.r);
    });
  };
  pool.wind(still ? 0.02 : weather === 'rain' ? 0.06 : 0.1);

  return {
    leaf,
    /** Things that float for the whole round (lotus flowers). */
    drift(list: readonly Object3D[]) {
      drifters = list.map((o) => ({ o, x: o.position.x, z: o.position.z - centreZ, r: 0.28 * o.scale.x }));
      pool.floats(pads + drifters.length);
      placeDrifters();
    },
    /** A new number line of `n` leaves. */
    setPads(n: number) {
      pads = n;
      pool.floats(pads + drifters.length);
      placeDrifters();
    },
    /** Leaf `i` belongs at (x, z) with radius `r`; `load` = how deep the frog sitting on it presses it. */
    place(i: number, x: number, z: number, r: number, load: number) {
      pool.place(i, x, z - centreZ, r, load);
    },
    /** Put leaf `i` where the water carries it now. Returns its height above the calm water. */
    ride(i: number, o: Object3D): number {
      pool.at(i, f);
      // a number never goes under: the leaf rides a little high (and the low tier's water is drawn flat)
      const y = (water.material.userData.isLow ? Math.max(0, f.y) : f.y) + LEAF_UP;
      o.position.set(f.x, WATER_Y + y, f.z + centreZ);
      lean(o, still ? 0.4 : 1);
      return y;
    },
    get live() {
      return pool.ready;
    },
    /** The frog lands on leaf `i`, coming from the side `dir` (−1, 0, 1). */
    land(i: number, x: number, z: number, dir: number, power = 1) {
      const k = still ? 0.35 : 1;
      pool.push(i, -1.5 * power * k, dir * 1.6 * k, 0);
      pool.drop(x, z - centreZ, 0.62, 1.1 * power * k);
      scareKoi(koi, x, z - centreZ, 1.6);
    },
    /** Something falls into the open water. */
    splash(x: number, z: number, r: number, power: number) {
      pool.drop(x, z - centreZ, r, still ? power * 0.35 : power);
      if (power > 1) scareKoi(koi, x, z - centreZ);
    },
    /** A ripple under the pointer or behind a swimmer; ignored on dry land. */
    stir(x: number, z: number, power: number, r = 0.24) {
      const lz = z - centreZ;
      if ((x / RX) ** 2 + (lz / RZ) ** 2 < 0.9) pool.drop(x, lz, r, still ? power * 0.35 : power);
    },
    step(dt: number) {
      t += dt;
      if (!still) {
        // the weather on the water: rain rings, a waterfall's churn, or now and then a koi kissing the surface
        for (next -= dt; next <= 0; ) {
          const a = rng.float() * Math.PI * 2;
          const r = Math.sqrt(rng.float()) * 0.92;
          if (weather === 'rain') {
            pool.drop(Math.cos(a) * r * RX, Math.sin(a) * r * RZ, 0.17, 1.8 + rng.float() * 1.6);
            next += 0.06;
          } else if (weather === 'falls') {
            pool.drop((rng.float() - 0.5) * 2, -RZ * 0.86, 0.26, 1.7);
            next += 0.09;
          } else {
            const k = koi[Math.floor(rng.float() * koi.length)];
            if (k) pool.drop(k.pose.x, k.pose.y, 0.22, 2.2);
            next += 1.6 + rng.float() * 1.8;
          }
        }
      }
      swimKoi(koi, RX, RZ, t, still ? dt * 0.4 : dt);
      pool.step(dt);
      drifters.forEach((d, i) => {
        pool.at(pads + i, f);
        d.o.position.set(f.x, WATER_Y + 0.03 + f.y, f.z + centreZ);
        lean(d.o, still ? 0.4 : 1);
      });
    },
    dispose() {
      pool.dispose();
    },
  };
}

export type Pond = ReturnType<typeof createPond>;
