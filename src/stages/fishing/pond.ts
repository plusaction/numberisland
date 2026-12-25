/**
 * The fishing pond (D100): the living water of the frog's pond, round, with fish that part it as they swim.
 * Swimmers leave wakes, a bite and a catch throw rings, floating leaves ride them, and each spot has its own
 * weather on the water. Decoration only: where the fish are stays with the rules (P5).
 */
import { type Group, type Object3D, Vector3 } from 'three/webgpu';
import { createRng } from '../../domain/rng/rng';
import type { Floating } from '../../engine/water/pool';
import { createLivingWater } from '../_shared/living-water';
import type { FishingLook } from './maps';

/** Height of the calm water. */
export const WATER_Y = 0.16;

/** What stirs the water by itself: insects, the stream's inflow, nothing under the ice, surf, cave drips. */
type Weather = 'kiss' | 'stream' | 'still' | 'swell' | 'drip';
const WEATHER: readonly Weather[] = ['kiss', 'stream', 'still', 'swell', 'drip'];
const WIND: Record<Weather, number> = { kiss: 0.1, stream: 0.12, still: 0.04, swell: 0.2, drip: 0.03 };

export function createFishPond(root: Group, look: FishingLook, map: number, still: boolean, solve: boolean) {
  const rng = createRng(`fish-pond-${map}`);
  const body = createLivingWater(root, {
    y: WATER_Y,
    water: look.water,
    bank: look.bank,
    solve,
    rng,
    ...(look.bed ? { bed: look.bed } : {}),
    ...(look.pebbles ? { pebbles: look.pebbles } : {}),
  });
  const { pool } = body;
  const weather = WEATHER[map] ?? 'kiss';
  pool.wind(still ? 0.02 : WIND[weather]);
  const calm = still ? 0.35 : 1;

  let leaves: readonly Object3D[] = [];
  let next = 0.6;
  const f: Floating = { x: 0, y: 0, z: 0, sx: 0, sz: 0 };
  const up = new Vector3(0, 1, 0);
  const normal = new Vector3();

  return {
    /** The solver runs and is drawn: otherwise a scene keeps its painted foam. */
    get live() {
      return !body.flat;
    },
    /** Height of the surface at (x, z) above the calm water. */
    height: (x: number, z: number) => body.height(x, z),
    /** Leaves that float for the whole round. */
    drift(list: readonly Object3D[]) {
      leaves = list;
      pool.floats(list.length);
      list.forEach((o, i) => {
        pool.place(i, o.position.x, o.position.z, 0.38);
      });
    },
    /** Something swims through (x, z) at `speed`; call it every frame. */
    swim(x: number, z: number, speed: number, dt: number, r = 0.3) {
      if (body.inside(x, z)) pool.drop(x, z, r, Math.min(2.5, speed) * 34 * dt * calm);
    },
    /** Something breaks the surface: `power` 0.5 a flick … 3 the golden fish. */
    splash(x: number, z: number, r: number, power: number) {
      if (body.inside(x, z)) pool.drop(x, z, r, power * calm);
    },
    step(dt: number) {
      if (!still) {
        for (next -= dt; next <= 0; ) {
          const a = rng.float() * Math.PI * 2;
          const d = Math.sqrt(rng.float()) * 0.88;
          const x = Math.cos(a) * d * body.rx;
          const z = Math.sin(a) * d * body.rz;
          if (weather === 'stream') {
            // the brook runs in at the back left
            pool.drop(-2.95 + (rng.float() - 0.5) * 0.9, -2.95 + (rng.float() - 0.5) * 0.9, 0.24, 1.5);
            next += 0.1;
          } else if (weather === 'drip') {
            pool.drop(x, z, 0.18, 2.6);
            next += 0.5 + rng.float() * 0.9;
          } else if (weather === 'swell') {
            // the sea breathes in from the back
            pool.drop((rng.float() - 0.5) * 3, -3.9, 0.7, 0.8);
            next += 0.9 + rng.float() * 0.6;
          } else {
            if (weather === 'kiss') pool.drop(x, z, 0.18, 1.8);
            next += 1.4 + rng.float() * 1.6;
          }
        }
      }
      pool.step(dt);
      leaves.forEach((o, i) => {
        pool.at(i, f);
        o.position.set(f.x, WATER_Y + 0.03 + (body.flat ? 0 : f.y), f.z);
        const k = still ? 0.4 : 1;
        o.quaternion.setFromUnitVectors(up, normal.set(-f.sx * k, 1, -f.sz * k).normalize());
      });
    },
    dispose() {
      pool.dispose();
    },
  };
}
