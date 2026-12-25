/**
 * Loads the Rust physics module (`native/toyphys`: Rapier compiled to WebAssembly, D94). The gzipped module is
 * inlined in this lazy chunk, so it works offline with no request of its own (P1).
 */
import gz from './toyphys.wasm.gz?inline';

export interface ToyPhys {
  readonly memory: WebAssembly.Memory;
  world_new(): number;
  world_free(w: number): void;
  world_out(w: number): number;
  world_live(w: number): number;
  world_ground(w: number, y: number, radius: number): void;
  world_clear_furniture(w: number): void;
  /** ball, position, quaternion, half extents (a ball reads only the first as its radius). */
  world_furniture(
    w: number,
    ball: number,
    ...at: [number, number, number, number, number, number, number, number, number, number]
  ): void;
  /** kind, tag (comes back in the buffer), position, velocity, spin. */
  world_spawn(
    w: number,
    kind: number,
    tag: number,
    ...v: [number, number, number, number, number, number, number, number, number]
  ): void;
  world_clear(w: number): void;
  world_step(w: number, dt: number): number;
  /** Pond water (water.rs): cells across, cells deep, half width, half depth. */
  pool_new(nx: number, nz: number, rx: number, rz: number): number;
  pool_free(p: number): void;
  pool_texture(p: number): number;
  pool_out(p: number): number;
  pool_drop(p: number, x: number, z: number, r: number, power: number): void;
  pool_floats(p: number, n: number): void;
  pool_place(p: number, i: number, x: number, z: number, r: number, load: number): void;
  pool_push(p: number, i: number, vy: number, sx: number, sz: number): void;
  pool_wind(p: number, wind: number): void;
  pool_step(p: number, dt: number): void;
  /** Jelly skins (jelly.rs): 0 = slime on a floor, 1 = soap bubble. */
  jelly_new(stuff: number): number;
  jelly_free(j: number): void;
  jelly_points(j: number): number;
  jelly_out(j: number): number;
  jelly_corners(j: number): number;
  jelly_faces(j: number): number;
  jelly_poke(j: number, x: number, y: number, z: number, strength: number): void;
  jelly_kick(j: number, x: number, y: number, z: number): void;
  jelly_step(j: number, dt: number, ax: number, ay: number, az: number, swell: number): void;
}

/** Floats per body in the module's buffer (same as `STRIDE` in lib.rs). */
export const STRIDE = 10;

let loading: Promise<WebAssembly.Module> | null = null;

async function compile(): Promise<WebAssembly.Module> {
  const raw = atob(gz.slice(gz.indexOf(',') + 1));
  const packed = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'));
  // compiled off the main thread by the browser: no hitch while the child plays
  return WebAssembly.compile(await new Response(stream).arrayBuffer());
}

export async function loadToyPhys(): Promise<ToyPhys> {
  loading ??= compile();
  const instance = await WebAssembly.instantiate(await loading, {});
  return instance.exports as unknown as ToyPhys;
}
