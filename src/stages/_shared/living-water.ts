/**
 * A pond of living water (D97, D100): the wave solver, the clear water over it, a sandy bank that slopes under
 * the surface and pebbles along the waterline. The frog's number line and the fishing pond share it; what
 * floats, swims and falls in is up to the stage. Decoration only (P5).
 */
import {
  Color,
  DataUtils,
  type Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  Quaternion,
  Vector2,
  Vector3,
} from 'three/webgpu';
import type { Rng } from '../../domain/rng/rng';
import { ball, waterPlane } from '../../engine/geo/shapes';
import { sandMaterial, toyMaterial } from '../../engine/tsl/materials';
import type { Koi } from '../../engine/water/koi';
import { pondMaterial } from '../../engine/water/pond-material';
import { createPool } from '../../engine/water/pool';

/** The round water mesh; `sx`, `sz` stretch it into an oval. */
export const POND_R = 4.6;

export interface LivingWaterOpts {
  sx?: number;
  sz?: number;
  /** Where the middle of the pond lies, and the height of the calm water. */
  z?: number;
  y: number;
  water: readonly [deep: string, shallow: string];
  bank: string;
  /** The sand under the water; the bank's own, a little greyer, unless a warm sun would turn that muddy. */
  bed?: string;
  koi?: readonly Koi[];
  /** Off on the low tier: the water stays calm and the solver is never loaded. */
  solve: boolean;
  rng: Rng;
  pebbles?: readonly string[];
}

const PEBBLES = ['#c9ced6', '#e6ddd0', '#b3bccb', '#d8c3a8', '#f1ece4'];

export function createLivingWater(root: Group, o: LivingWaterOpts) {
  const sx = o.sx ?? 1;
  const sz = o.sz ?? 1;
  const cz = o.z ?? 0;
  const rx = POND_R * sx;
  const rz = POND_R * sz;
  const pool = createPool(rx, rz, o.solve, rx > POND_R * 1.2 ? 160 : 128);

  // the bank: rises out of the scenery, dips under the water — so the waterline itself moves with the waves
  const profile = [
    [4.94, -0.13],
    [4.9, -0.03],
    [4.8, 0.045],
    [4.68, 0.065],
    [4.56, 0.035],
    [4.44, -0.03],
    [4.3, -0.09],
    [0, -0.09],
  ].map(([r, y]) => new Vector2(r, o.y + (y as number)));
  const bank = new Mesh(new LatheGeometry(profile, 96), sandMaterial(o.bank));
  bank.scale.set(sx, 1, sz);
  bank.position.z = cz;
  bank.receiveShadow = true;
  root.add(bank);

  const bed = o.bed ? new Color(o.bed) : new Color(o.bank).lerp(new Color('#d6d0b8'), 0.6);
  const water = new Mesh(
    waterPlane(4.52, 128),
    pondMaterial({ deep: o.water[0], shallow: o.water[1], bed }, pool.texture, o.koi ?? [], {
      radius: POND_R,
      rx,
      rz,
    }),
  );
  water.name = 'pond-water';
  water.scale.set(sx, 1, sz);
  water.position.set(0, o.y, cz);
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
  const tints = (o.pebbles ?? PEBBLES).map((h) => new Color(h));
  for (let i = 0; i < N; i++) {
    const a = (Math.floor(i / 3) / (N / 3)) * Math.PI * 2 + o.rng.float() * 0.3;
    const r = 4.36 + o.rng.float() * 0.3;
    const size = 0.07 + o.rng.float() ** 2 * 0.17;
    p.set(Math.cos(a) * r * sx, o.y - 0.02 + size * 0.15, cz + Math.sin(a) * r * sz);
    q.setFromAxisAngle(up, o.rng.float() * 6);
    stones.setMatrixAt(i, m4.compose(p, q, s.set(size * 1.25, size * 0.62, size)));
    stones.setColorAt(i, tints[i % tints.length] as Color);
  }
  stones.receiveShadow = true;
  stones.castShadow = true;
  root.add(stones);

  const { data, width, height } = pool.texture.image as { data: Uint16Array; width: number; height: number };
  return {
    pool,
    rx,
    rz,
    /** The low tier draws the water flat, whatever the solver says. */
    get flat() {
      return !pool.ready || water.material.userData.isLow === true;
    },
    inside(x: number, z: number, within = 0.95) {
      return Math.hypot(x / rx, (z - cz) / rz) < within;
    },
    /** How far the surface at (x, z) stands above the calm water right now. */
    height(x: number, z: number): number {
      if (this.flat) return 0;
      const i = Math.floor((x / rx / 2 + 0.5) * width);
      const j = Math.floor(((z - cz) / rz / 2 + 0.5) * height);
      if (i < 0 || j < 0 || i >= width || j >= height) return 0;
      return DataUtils.fromHalfFloat(data[(j * width + i) * 4] as number);
    },
  };
}

export type LivingWater = ReturnType<typeof createLivingWater>;
