/**
 * One shared, tileable noise texture generated in code at startup (no file, P1). Sampling it is far cheaper
 * per pixel than evaluating procedural noise in the shader (measured: the hub's frame time roughly halves in
 * software rendering), and it is created once and reused by every material.
 *   R: fine grain (period 64)   G: medium (period 16)   B: large patches (period 4)   A: cellular (caustics)
 */
import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
} from 'three/webgpu';
import { createRng } from '../../domain/rng/rng';

const SIZE = 256;

function valueNoise(period: number, seed: string): Float32Array {
  const rng = createRng(seed);
  const lattice = Float32Array.from({ length: period * period }, () => rng.float());
  const out = new Float32Array(SIZE * SIZE);
  const s = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const fx = (x / SIZE) * period;
      const fy = (y / SIZE) * period;
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const tx = s(fx - x0);
      const ty = s(fy - y0);
      const at = (i: number, j: number) =>
        lattice[(((j % period) + period) % period) * period + (((i % period) + period) % period)] ?? 0;
      const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx;
      const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx;
      out[y * SIZE + x] = a + (b - a) * ty;
    }
  }
  return out;
}

function cellular(cells: number, seed: string): Float32Array {
  const rng = createRng(seed);
  const pts = Array.from({ length: cells * cells }, () => [rng.float(), rng.float()] as const);
  const out = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const fx = (x / SIZE) * cells;
      const fy = (y / SIZE) * cells;
      const cx = Math.floor(fx);
      const cy = Math.floor(fy);
      let d1 = 9;
      let d2 = 9;
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const gx = (((cx + i) % cells) + cells) % cells;
          const gy = (((cy + j) % cells) + cells) % cells;
          const p = pts[gy * cells + gx] ?? [0.5, 0.5];
          const d = Math.hypot(cx + i + p[0] - fx, cy + j + p[1] - fy);
          if (d < d1) {
            d2 = d1;
            d1 = d;
          } else if (d < d2) d2 = d;
        }
      }
      out[y * SIZE + x] = Math.min(1, (d2 - d1) * 1.6); // bright web along cell borders → caustic lines
    }
  }
  return out;
}

let tex: DataTexture | null = null;
let slopes: DataTexture | null = null;

/** Repeating, smooth, with mipmaps: how both shared textures are read. */
function tiled(data: Uint8Array<ArrayBuffer>, name: string): DataTexture {
  const t = new DataTexture(data, SIZE, SIZE, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4; // grounds are seen at a low angle: without it the grain smears to nothing a little way off
  t.needsUpdate = true;
  t.name = name;
  return t;
}

/**
 * The slopes of the same noise (v4.1, D154): RG = fine grain, BA = lumps, 0.5 = flat. One read tilts a surface's
 * normal, so felt, grass, clay and wood catch the light in their grain instead of being painted flat.
 */
export function reliefTexture(): DataTexture {
  if (slopes) return slopes;
  const src = noiseTexture().image.data as Uint8Array;
  const at = (x: number, y: number, c: number) =>
    src[(((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)) * 4 + c] ?? 0;
  const data = new Uint8Array(SIZE * SIZE * 4);
  const put = (v: number) => Math.max(0, Math.min(255, Math.round(127.5 + v)));
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 4;
      data[i] = put((at(x - 1, y, 0) - at(x + 1, y, 0)) * 0.35);
      data[i + 1] = put((at(x, y - 1, 0) - at(x, y + 1, 0)) * 0.35);
      data[i + 2] = put((at(x - 1, y, 1) - at(x + 1, y, 1)) * 2);
      data[i + 3] = put((at(x, y - 1, 1) - at(x, y + 1, 1)) * 2);
    }
  slopes = tiled(data, 'shared-relief');
  return slopes;
}

export function noiseTexture(): DataTexture {
  if (tex) return tex;
  const r = valueNoise(64, 'n-fine');
  const g = valueNoise(16, 'n-mid');
  const b = valueNoise(4, 'n-big');
  const a = cellular(8, 'n-cell');
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) {
    data[i * 4] = Math.round((r[i] ?? 0) * 255);
    data[i * 4 + 1] = Math.round((g[i] ?? 0) * 255);
    data[i * 4 + 2] = Math.round((b[i] ?? 0) * 255);
    data[i * 4 + 3] = Math.round((1 - (a[i] ?? 0)) * 255);
  }
  tex = tiled(data, 'shared-noise');
  return tex;
}
