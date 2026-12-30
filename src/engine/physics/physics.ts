/**
 * Decorative rigid-body physics: gems, candy, pebbles and drops. The solver is Rapier (Rust, compiled to
 * WebAssembly in `native/toyphys`, D94); this file only throws the bodies in, tells the solver what is solid in
 * the scene, and draws each kind as one InstancedMesh (one draw call).
 *
 * P5: physics never decides anything — answers are judged by the pure stage rules. If WebAssembly is missing
 * the world keeps its particle effects and the game plays the same.
 */
import {
  Box3,
  Color,
  type ColorRepresentation,
  Group,
  InstancedMesh,
  Matrix4,
  type Mesh,
  type Object3D,
  Quaternion,
  Vector3,
  type Vector3Like,
} from 'three/webgpu';
import { ball, gemGeo } from '../geo/shapes';
import { GEM_COLORS } from '../palette';
import { toyMaterial } from '../tsl/materials';
import { loadToyPhys, STRIDE } from './toyphys';

export type BurstKind = 'coin' | 'candy' | 'pebble' | 'drop';
/** Index = the body kind in lib.rs (`SPECS`), which also holds the sizes, bounce and friction. */
const KINDS: readonly BurstKind[] = ['coin', 'candy', 'pebble', 'drop'];
const CAP: Record<BurstKind, number> = { coin: 70, candy: 60, pebble: 50, drop: 60 };

export interface PhysicsFx {
  readonly object: Object3D;
  burst(kind: BurstKind, at: Vector3Like, count: number, colors?: readonly ColorRepresentation[]): void;
  /** Ground for this scene: a round slab top at `y` with `radius`; the play table is 1.2 below it. */
  setGround(y: number, radius: number): void;
  step(dt: number): void;
  clear(): void;
  dispose(): void;
  /** Live bodies (perf HUD / tests). */
  readonly live: number;
}

/** At most this many things of the scene are solid at once: the nearest ones to the burst. */
const MAX_FURNITURE = 64;
/** Shapes that a box or a ball stands in for well; a ring or a bowl would get an invisible lid. */
const BOXY = new Set(['BoxGeometry', 'RoundedBoxGeometry', 'CylinderGeometry', 'CapsuleGeometry']);

interface Solid {
  ball: boolean;
  at: Vector3;
  rot: Quaternion;
  half: Vector3;
  d: number;
}

/**
 * The solid things around a burst: toys, benches, counters, monsters. Read from the scene as it stands when
 * the burst starts (celebrations are short), so scenes need not declare anything.
 */
export function furnitureOf(scene: Object3D, from: Vector3Like, skip?: Object3D): Solid[] {
  const out: Solid[] = [];
  const box = new Box3();
  const local = new Vector3();
  const visit = (o: Object3D) => {
    if (!o.visible || o === skip) return;
    for (const c of o.children) visit(c);
    const mesh = o as Mesh;
    if (!mesh.isMesh || (o as InstancedMesh).isInstancedMesh || !mesh.castShadow) return;
    const type = mesh.geometry.type;
    const ballish = type === 'SphereGeometry';
    if (!ballish && !BOXY.has(type)) return;
    mesh.geometry.computeBoundingBox();
    box.copy(mesh.geometry.boundingBox as Box3);
    const at = new Vector3();
    const rot = new Quaternion();
    const scale = new Vector3();
    mesh.updateWorldMatrix(true, false);
    mesh.matrixWorld.decompose(at, rot, scale);
    const half = box.getSize(new Vector3()).multiply(scale).multiplyScalar(0.5);
    half.set(Math.abs(half.x), Math.abs(half.y), Math.abs(half.z));
    const size = half.length();
    if (!(size > 0.2 && size < 6) || Math.min(half.x, half.y, half.z) < 0.01) return;
    at.copy(box.getCenter(local)).applyMatrix4(mesh.matrixWorld);
    // a burst starts inside the thing that caused it (a caught fish, a happy monster): that one is not solid
    local.set(from.x, from.y, from.z).sub(at).applyQuaternion(rot.clone().invert());
    if (
      Math.abs(local.x) < half.x + 0.35 &&
      Math.abs(local.y) < half.y + 0.35 &&
      Math.abs(local.z) < half.z + 0.35
    )
      return;
    const even = Math.max(half.x, half.y, half.z) < Math.min(half.x, half.y, half.z) * 1.15;
    out.push({ ball: ballish && even, at, rot, half, d: local.length() - size });
  };
  visit(scene);
  return out.sort((a, b) => a.d - b.d).slice(0, MAX_FURNITURE);
}

export async function createPhysicsFx(): Promise<PhysicsFx> {
  const phys = await loadToyPhys();
  const w = phys.world_new();
  const root = new Group();
  root.name = 'physics-fx';
  const meshes: Record<BurstKind, InstancedMesh> = {
    // the currency is called 보석 on screen: little cut gems in four candy colours (tinted per instance)
    coin: new InstancedMesh(
      gemGeo(0.13),
      toyMaterial('#ffffff', { roughness: 0.06, rimStrength: 0.35 }),
      CAP.coin,
    ),
    candy: new InstancedMesh(ball(0.12, 14), toyMaterial('#ffffff'), CAP.candy),
    pebble: new InstancedMesh(ball(0.1, 8), toyMaterial('#cfc4b6', { finish: 'matte' }), CAP.pebble),
    drop: new InstancedMesh(ball(0.07, 10), toyMaterial('#7fdcf0', { roughness: 0.05 }), CAP.drop),
  };
  const white = new Color('#ffffff');
  for (const k of KINDS) {
    const m = meshes[k];
    m.castShadow = true;
    m.frustumCulled = false; // bodies move every frame; their bounds would need recomputing each frame
    m.count = 0;
    // nothing flies: no draw at all (each kind cost one, and one more in the shadow map)
    m.visible = false;
    for (let i = 0; i < CAP[k]; i++) m.setColorAt(i, white);
    root.add(m);
  }

  let live = 0;
  let disposed = false;
  let seed = 1;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const tint = new Color();
  const q = new Quaternion();
  const p = new Vector3();
  const s = new Vector3();
  const m4 = new Matrix4();

  return {
    object: root,
    get live() {
      return live;
    },
    setGround(y, radius) {
      if (!disposed) phys.world_ground(w, y, radius);
    },
    burst(k, at, count, colors) {
      if (disposed) return;
      phys.world_clear_furniture(w);
      if (root.parent)
        for (const f of furnitureOf(root.parent, at, root))
          phys.world_furniture(
            w,
            f.ball ? 1 : 0,
            f.at.x,
            f.at.y,
            f.at.z,
            f.rot.x,
            f.rot.y,
            f.rot.z,
            f.rot.w,
            f.half.x,
            f.half.y,
            f.half.z,
          );
      const pal = colors?.length ? colors : k === 'coin' ? GEM_COLORS : ['#ffffff'];
      for (let c = 0; c < count; c++) {
        const a = rand() * Math.PI * 2;
        const sp = 1.2 + rand() * 2.2;
        // a little fountain; each body carries its colour (24-bit fits a float exactly) as its tag
        phys.world_spawn(
          w,
          KINDS.indexOf(k),
          tint.set(pal[c % pal.length] as ColorRepresentation).getHex(),
          at.x + Math.cos(a) * 0.2,
          at.y + rand() * 0.3,
          at.z + Math.sin(a) * 0.2,
          Math.cos(a) * sp,
          3 + rand() * 3,
          Math.sin(a) * sp,
          rand() * 10 - 5,
          rand() * 10 - 5,
          rand() * 10 - 5,
        );
      }
      live = phys.world_live(w);
    },
    step(dt) {
      if (live === 0 || disposed) return;
      live = phys.world_step(w, dt);
      // the module's memory may have grown: look at the buffer afresh
      const out = new Float32Array(phys.memory.buffer, phys.world_out(w), live * STRIDE);
      const counts = [0, 0, 0, 0];
      for (let i = 0; i < live; i++) {
        const [kind = 0, tag = 0, scale = 1, x = 0, y = 0, z = 0, qx = 0, qy = 0, qz = 0, qw = 1] =
          out.subarray(i * STRIDE, (i + 1) * STRIDE);
        const m = meshes[KINDS[kind] as BurstKind];
        const idx = counts[kind] ?? 0;
        counts[kind] = idx + 1;
        m.setMatrixAt(idx, m4.compose(p.set(x, y, z), q.set(qx, qy, qz, qw), s.setScalar(scale)));
        m.setColorAt(idx, tint.setHex(tag));
      }
      KINDS.forEach((k, id) => {
        const m = meshes[k];
        m.count = counts[id] ?? 0;
        m.visible = m.count > 0;
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      });
    },
    clear() {
      if (!disposed) phys.world_clear(w);
      live = 0;
      for (const k of KINDS) {
        meshes[k].count = 0;
        meshes[k].visible = false;
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      live = 0;
      phys.world_free(w);
      for (const k of KINDS) {
        meshes[k].removeFromParent();
        meshes[k].dispose();
      }
    },
  };
}
