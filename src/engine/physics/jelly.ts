/**
 * Jelly shells: the skin solver in `native/toyphys/src/jelly.rs` (Rust → WebAssembly, D114) seen from the scene.
 * 642 points keep their volume, spread on the floor they sit on, lag behind when carried and ring when poked;
 * the solver also hands over true normals, so the light runs over every bulge.
 *
 * P5: decoration only. Until the module is loaded — or on the low tier, or without WebAssembly — the mesh keeps
 * the plain ball it was given and `ready` stays false.
 */
import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  type Mesh,
  Sphere,
  Vector3,
} from 'three/webgpu';
import { extraImport } from '../../infra/platform/chunk';
import type { ToyPhys } from './toyphys';

/** Floats per point in the module's buffer: position, normal. */
const FLOATS = 6;
/** What the skin is made of (`STUFFS` in jelly.rs). */
const STUFF = { slime: 0, bubble: 1 } as const;

export interface Jelly {
  readonly ready: boolean;
  /** Settles once the solver runs (or is known to be missing). */
  readonly loading: Promise<void>;
  /** Draw this mesh (a unit ball until then, scaled by its owner) with the skin. */
  wear(mesh: Mesh): void;
  /** Push the side that faces `dir` inward (a poke, a landing). */
  poke(dir: { x: number; y: number; z: number }, strength: number): void;
  /** Kick the whole body along `dir` (a jump, a yank). */
  kick(dir: { x: number; y: number; z: number }, strength: number): void;
  /** `accel`: how the carrier speeds up, in ball radii/s² (inertia); `swell`: breathing, share of the volume. */
  step(dt: number, accel: Vector3, swell: number): void;
  /** How far the skin at the front (+Z) is from the plain ball: a face or a number rides on it. */
  front(out: Vector3): Vector3;
  dispose(): void;
}

/** For the leak test: skins alive now, and the solver's memory in bytes. */
const tally = { live: 0, bytes: 0 };
(globalThis as { __jelly?: typeof tally }).__jelly = tally;

export function createJelly(stuff: keyof typeof STUFF, solve = true): Jelly {
  let phys: ToyPhys | null = null;
  let j = 0;
  let gone = false;
  let live = new Float32Array(0);
  let skin: { geometry: BufferGeometry; buffer: InterleavedBuffer; front: number } | null = null;
  const worn: Mesh[] = [];

  /** The module's memory may have grown (and moved) since the last frame. */
  const view = (m: ToyPhys) => {
    if (live.buffer !== m.memory.buffer)
      live = new Float32Array(m.memory.buffer, m.jelly_out(j), m.jelly_points(j) * FLOATS);
    return live;
  };
  const start = (m: ToyPhys) => {
    phys = m;
    j = m.jelly_new(STUFF[stuff]);
    tally.live++;
    tally.bytes = m.memory.buffer.byteLength;
    const data = view(m).slice();
    const buffer = new InterleavedBuffer(data, FLOATS).setUsage(DynamicDrawUsage);
    const geometry = new BufferGeometry();
    geometry.name = 'jelly';
    geometry.setAttribute('position', new InterleavedBufferAttribute(buffer, 3, 0));
    geometry.setAttribute('normal', new InterleavedBufferAttribute(buffer, 3, 3));
    const faces = new Uint32Array(m.memory.buffer, m.jelly_faces(j), m.jelly_corners(j));
    geometry.setIndex(new BufferAttribute(Uint16Array.from(faces), 1));
    // points move every frame but never leave this ball: no need to measure it again
    geometry.boundingSphere = new Sphere(new Vector3(), 1.75);
    let front = 0;
    for (let i = 0; i < data.length; i += FLOATS)
      if ((data[i + 2] as number) > (data[front + 2] as number)) front = i;
    skin = { geometry, buffer, front };
    for (const mesh of worn) mesh.geometry = geometry;
  };

  const loading = (
    solve ? extraImport(() => import('./toyphys')).then((m) => m.loadToyPhys()) : Promise.resolve(null)
  )
    .then((m) => {
      if (m && !gone) start(m);
    })
    .catch((err) => console.warn('[jelly] no skin solver; it stays a plain ball', err));

  return {
    loading,
    get ready() {
      return phys !== null;
    },
    wear(mesh) {
      worn.push(mesh);
      if (skin) mesh.geometry = skin.geometry;
    },
    poke(d, strength) {
      phys?.jelly_poke(j, d.x, d.y, d.z, strength);
    },
    kick(d, strength) {
      phys?.jelly_kick(j, d.x * strength, d.y * strength, d.z * strength);
    },
    step(dt, a, swell) {
      if (!phys || !skin) return;
      phys.jelly_step(j, dt, a.x, a.y, a.z, swell);
      (skin.buffer.array as Float32Array).set(view(phys));
      skin.buffer.needsUpdate = true;
    },
    front(out) {
      if (!skin) return out.set(0, 0, 0);
      const a = skin.buffer.array;
      const i = skin.front;
      return out.set(a[i] as number, a[i + 1] as number, (a[i + 2] as number) - 1);
    },
    dispose() {
      gone = true;
      if (phys) {
        phys.jelly_free(j);
        tally.live--;
      }
      phys = null;
      skin?.geometry.dispose();
      skin = null;
    },
  };
}
