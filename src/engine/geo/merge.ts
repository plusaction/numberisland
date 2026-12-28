/**
 * Static batching: meshes that never move and share a material are merged into one geometry → one draw
 * call per material instead of one per object (the hub island drops from ~60 to ~12 static draws).
 * Only position/normal are kept (materials are procedural), so mixed primitive types merge cleanly.
 */
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  type BufferGeometry,
  Float32BufferAttribute,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  type MeshStandardNodeMaterial,
  type Object3D,
} from 'three/webgpu';
import { toyVertexMaterial } from '../tsl/materials';
import { isShared } from './shapes';

/**
 * `colors`: toy parts of different colours but the same look share one vertex-coloured mesh (V2 4.4) —
 * one draw call per look instead of one per colour. `look`: every opaque toy part takes this one look, with
 * `wood` the wooden and stone ones too, so a small thing is a single draw (v4.0).
 */
/**
 * Module-level no-op: an arrow made inside `mergeStatic` would share its closure context and keep `victims`
 * (every source mesh) alive for as long as the batch lives (V3 6.1 heap snapshot: ~600 orphan meshes).
 */
const noRaycast = () => {};

export function mergeStatic(
  root: Object3D,
  opts: { colors?: boolean; look?: string; wood?: boolean } = {},
): { before: number; after: number } {
  root.updateMatrixWorld(true);
  const inv = new Matrix4().copy(root.matrixWorld).invert();
  const byMat = new Map<Material, { geos: BufferGeometry[]; cast: boolean; receive: boolean }>();
  const victims: Mesh[] = [];
  root.traverse((o) => {
    if (!(o instanceof Mesh) || o instanceof InstancedMesh || !o.userData.static || Array.isArray(o.material))
      return;
    // kept indexed (v4.0): a ball's corners are shared, so a batch has a fifth of the vertices it had
    const g = o.geometry.clone() as BufferGeometry;
    if (!g.index) g.setIndex(Array.from({ length: g.getAttribute('position').count }, (_, i) => i));
    // a toy baked before keeps its colours when it is baked again into something bigger
    const painted = (o.material as MeshStandardNodeMaterial).vertexColors === true;
    for (const name of Object.keys(g.attributes))
      if (name !== 'position' && name !== 'normal' && !(painted && name === 'color')) g.deleteAttribute(name);
    g.applyMatrix4(new Matrix4().multiplyMatrices(inv, o.matrixWorld));
    let mat: Material = o.material;
    const toy = mat.userData.toyLook as string | undefined;
    const plain = toy !== undefined || (opts.wood && mat.userData.lowColor !== undefined);
    const look = opts.look && plain ? opts.look : toy;
    if (opts.colors && !painted && look !== undefined && !mat.transparent) {
      const c = (mat as MeshStandardNodeMaterial).color;
      const n = g.getAttribute('position').count;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
      g.setAttribute('color', new Float32BufferAttribute(col, 3));
      mat = toyVertexMaterial(look);
    }
    const slot = byMat.get(mat) ?? { geos: [], cast: false, receive: false };
    slot.geos.push(g);
    slot.cast ||= o.castShadow;
    slot.receive ||= o.receiveShadow;
    byMat.set(mat, slot);
    victims.push(o);
  });
  for (const v of victims) {
    v.removeFromParent();
    if (!isShared(v.geometry)) v.geometry.dispose();
    v.dispatchEvent({ type: 'dispose' } as never);
  }
  for (const [mat, slot] of byMat) {
    const merged = mergeGeometries(slot.geos, false);
    for (const g of slot.geos) g.dispose();
    if (!merged) continue;
    merged.computeBoundingSphere();
    const mesh = new Mesh(merged, mat);
    mesh.name = 'static-batch';
    mesh.castShadow = slot.cast;
    mesh.receiveShadow = slot.receive;
    mesh.matrixAutoUpdate = false;
    mesh.raycast = noRaycast;
    root.add(mesh);
  }
  const result = { before: victims.length, after: byMat.size };
  victims.length = 0;
  byMat.clear();
  return result;
}

/** Mark a mesh (and its children) as never moving, so `mergeStatic` may batch it. */
export function markStatic<
  T extends { traverse(cb: (o: { userData: Record<string, unknown> }) => void): void },
>(o: T): T {
  o.traverse((c) => {
    c.userData.static = true;
  });
  return o;
}

/**
 * Bake a toy model: its direct mesh children never move on their own, so they merge by look into one or
 * two vertex-coloured meshes (V3 1.6). Sub-groups (a head that tilts, a wheel that spins) stay movable —
 * bake those separately. Meshes added after the call are untouched.
 */
export function bakeParts<T extends Object3D>(g: T): T {
  for (const c of g.children) if (c instanceof Mesh && !(c instanceof InstancedMesh)) markStatic(c);
  mergeStatic(g, { colors: true });
  return g;
}
