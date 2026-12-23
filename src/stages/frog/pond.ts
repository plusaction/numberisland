/**
 * The frog's pond (D97): living water (`_shared/living-water.ts`) with koi and lily pads. The pads ride the
 * rings, dip when the frog lands and send rings of their own. Decoration only — the number line stays where
 * the rules need it.
 */
import { type Group, type Object3D, Vector3 } from 'three/webgpu';
import { createRng } from '../../domain/rng/rng';
import { createKoi, scareKoi, swimKoi } from '../../engine/water/koi';
import type { Floating } from '../../engine/water/pool';
import { lilyLeaf } from '../_shared/lily';
import { createLivingWater, POND_R } from '../_shared/living-water';
import type { FrogLook, PondWeather } from './maps';

/** The water is stretched into an oval long enough for the number line. */
const SX = 1.5;
const SZ = 0.76;
const RX = POND_R * SX;
const RZ = POND_R * SZ;
/** Height of the calm water. */
export const WATER_Y = 0.15;
/** How high a leaf lies above the water under it. */
const LEAF_UP = 0.05;

const KOI = [
  ['#fff6ec', '#ff7a3c'],
  ['#ffb347', '#fff1dc'],
  ['#fffaf2', '#f2553d'],
] as const;

export function createPond(
  root: Group,
  look: FrogLook,
  weather: PondWeather,
  centreZ: number,
  still: boolean,
  solve: boolean,
) {
  const rng = createRng(`pond-${look.water[0]}`);
  const koi = createKoi(KOI);
  const body = createLivingWater(root, {
    sx: SX,
    sz: SZ,
    z: centreZ,
    y: WATER_Y,
    water: look.water,
    bank: look.bank,
    koi,
    solve,
    rng,
  });
  const { pool } = body;
  const up = new Vector3(0, 1, 0);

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
    /** Pads come and go with each question: the leaf's shape stays. */
    leaf: lilyLeaf,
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
      const y = (body.flat ? Math.max(0, f.y) : f.y) + LEAF_UP;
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
