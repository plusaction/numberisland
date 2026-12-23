/**
 * Living pond water: the wave solver in `native/toyphys/src/water.rs` (Rust → WebAssembly, D97) seen from the
 * scene. Things that fall in send out rings, rings bounce off the bank, and what floats (lily pads, lotus) is
 * lifted, tilted and nudged by them. The surface arrives as a small half-float texture for `pondMaterial`.
 *
 * P5: decoration only. Until the module is loaded — or where WebAssembly is missing — the texture is simply
 * flat and `ready` stays false, so a scene can bob its pads the plain way.
 */

import {
  ClampToEdgeWrapping,
  DataTexture,
  HalfFloatType,
  LinearFilter,
  NoColorSpace,
  RGBAFormat,
} from 'three/webgpu';
import { extraImport } from '../../infra/platform/chunk';
import type { ToyPhys } from '../physics/toyphys';

/** x, z where it is now; y above the calm surface; how the surface leans along x and z. */
export interface Floating {
  x: number;
  y: number;
  z: number;
  sx: number;
  sz: number;
}

export interface Pool {
  readonly texture: DataTexture;
  readonly ready: boolean;
  /** Settles once the solver runs (or is known to be missing). */
  readonly loading: Promise<void>;
  /** Something of size `r` falls in at (x, z): `power` 0.2 a raindrop … 3 a frog. */
  drop(x: number, z: number, r: number, power: number): void;
  /** How many things float; then `place` each one (its home, its radius, how deep a passenger presses it). */
  floats(n: number): void;
  place(i: number, x: number, z: number, r: number, load?: number): void;
  push(i: number, vy: number, sx?: number, sz?: number): void;
  at(i: number, out: Floating): Floating;
  /** Strength of the breeze that keeps the water breathing (0 = none). */
  wind(strength: number): void;
  step(dt: number): void;
  dispose(): void;
}

/** Cells across a long pond; a round one needs fewer for the same ripples. */
const CELLS = 160;
const FLOAT_STRIDE = 5;

/**
 * An elliptical pond with half axes `rx`, `rz`; every position is measured from its middle. With `solve` off
 * (the low tier) the solver is never loaded and the water stays calm.
 */
export function createPool(rx: number, rz: number, solve = true, nx = CELLS): Pool {
  const nz = Math.max(16, Math.round((nx * rz) / rx));
  const data = new Uint16Array(nx * nz * 4);
  const texture = new DataTexture(data, nx, nz, RGBAFormat, HalfFloatType);
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
  texture.colorSpace = NoColorSpace;
  texture.generateMipmaps = false;
  texture.name = 'pond-waves';
  texture.needsUpdate = true;

  let phys: ToyPhys | null = null;
  let p = 0;
  let gone = false;
  let breeze = 0;
  let texels = new Uint16Array(0);
  let out = new Float32Array(0);
  let homes: { x: number; z: number; r: number; load: number }[] = [];

  const loading = (
    solve
      ? extraImport(() => import('../physics/toyphys')).then((m) => m.loadToyPhys())
      : Promise.resolve(null)
  )
    .then((m) => {
      if (gone || !m) return;
      phys = m;
      p = m.pool_new(nx, nz, rx, rz);
      m.pool_wind(p, breeze);
      m.pool_floats(p, homes.length);
      homes.forEach((h, i) => {
        m.pool_place(p, i, h.x, h.z, h.r, h.load);
      });
    })
    .catch((err) => console.warn('[pool] no wave solver; the pond stays calm', err));

  return {
    texture,
    loading,
    get ready() {
      return phys !== null;
    },
    drop(x, z, r, power) {
      phys?.pool_drop(p, x, z, r, power);
    },
    floats(n) {
      homes = Array.from({ length: n }, () => ({ x: 0, z: 0, r: 0, load: 0 }));
      phys?.pool_floats(p, n);
    },
    place(i, x, z, r, load = 0) {
      const h = homes[i];
      if (!h || (h.x === x && h.z === z && h.r === r && h.load === load)) return;
      h.x = x;
      h.z = z;
      h.r = r;
      h.load = load;
      phys?.pool_place(p, i, x, z, r, load);
    },
    push(i, vy, sx = 0, sz = 0) {
      phys?.pool_push(p, i, vy, sx, sz);
    },
    at(i, o) {
      const k = i * FLOAT_STRIDE;
      const h = homes[i];
      const live = phys !== null && k + 4 < out.length;
      o.x = live ? (out[k] as number) : (h?.x ?? 0);
      o.y = live ? (out[k + 1] as number) : 0;
      o.z = live ? (out[k + 2] as number) : (h?.z ?? 0);
      o.sx = live ? (out[k + 3] as number) : 0;
      o.sz = live ? (out[k + 4] as number) : 0;
      return o;
    },
    wind(strength) {
      breeze = strength;
      phys?.pool_wind(p, strength);
    },
    step(dt) {
      if (!phys) return;
      phys.pool_step(p, dt);
      // the module's memory may have grown (and moved) since the last frame
      if (texels.buffer !== phys.memory.buffer) {
        texels = new Uint16Array(phys.memory.buffer, phys.pool_texture(p), data.length);
      }
      if (out.buffer !== phys.memory.buffer || out.length !== homes.length * FLOAT_STRIDE) {
        out = new Float32Array(phys.memory.buffer, phys.pool_out(p), homes.length * FLOAT_STRIDE);
      }
      data.set(texels);
      texture.needsUpdate = true;
    },
    dispose() {
      gone = true;
      if (phys) phys.pool_free(p);
      phys = null;
      texture.dispose();
    },
  };
}
