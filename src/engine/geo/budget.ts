/**
 * Draw-call budget helpers (V3 1.4). Every shadow caster costs one more draw in the shadow pass, and every
 * mesh the sea mirror sees costs one more in the mirror pass; small props add little to either picture.
 *  • `pruneShadowCasters`: only things bigger than a few centimetres of toy cast a shadow.
 *  • `MIRROR_LAYER` / `mirrorBig`: the sea mirror's camera sees only this layer; big shapes are put on it.
 */
import { type Object3D, Quaternion, Vector3 } from 'three/webgpu';

/** The layer the sea mirror's camera renders (the main camera stays on layer 0, pointer proxies on 1). */
export const MIRROR_LAYER = 2;

const pos = new Vector3();
const rot = new Quaternion();
const scale = new Vector3();

/** World-space radius of a mesh's bounds (0 for things without geometry). */
function worldRadius(o: Object3D): number {
  const geo = (
    o as { geometry?: { boundingSphere: { radius: number } | null; computeBoundingSphere(): void } }
  ).geometry;
  if (!geo) return 0;
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  if (!geo.boundingSphere) return 0;
  o.updateWorldMatrix(true, false);
  o.matrixWorld.decompose(pos, rot, scale);
  return geo.boundingSphere.radius * Math.max(Math.abs(scale.x), Math.abs(scale.y), Math.abs(scale.z));
}

/** Meshes under `root` smaller than `minRadius` stop casting shadows. Returns how many still cast. */
export function pruneShadowCasters(root: Object3D, minRadius: number): number {
  let casters = 0;
  root.traverse((o) => {
    if (!(o as { isMesh?: boolean }).isMesh || !o.castShadow) return;
    // an instanced mesh (bushes) is one draw however many copies: it keeps its shadow
    if ((o as { isInstancedMesh?: boolean }).isInstancedMesh) {
      casters++;
      return;
    }
    if (worldRadius(o) < minRadius) o.castShadow = false;
    else casters++;
  });
  return casters;
}

/** Of one toy's parts, only those near the size of its biggest one cast a shadow (`share` of its radius). */
export function shadowOfBiggest(toy: Object3D, share = 0.7): void {
  const parts: { o: Object3D; r: number }[] = [];
  toy.traverse((o) => {
    if ((o as { isMesh?: boolean }).isMesh && o.castShadow) parts.push({ o, r: worldRadius(o) });
  });
  const most = Math.max(0, ...parts.map((p) => p.r));
  for (const p of parts) if (p.r < most * share) p.o.castShadow = false;
}

/** No water in the water; and trunks, planks, posts and little shiny fittings are behind the rim or too thin to see. */
const UNSEEN = ['water', 'wood', 'toyv|0.3|0.6'];

/** Puts meshes under `root` at least `minRadius` big on the mirror layer too (they stay on layer 0). */
export function mirrorBig(root: Object3D, minRadius: number): number {
  let n = 0;
  root.traverse((o) => {
    if (!(o as { isMesh?: boolean }).isMesh) return;
    // only what the main view draws (not the pointer-only proxies on layer 1), and never water: the mirror
    // is the water
    if (!o.layers.isEnabled(0)) return;
    const name = (o as { material?: { name?: string } }).material?.name ?? '';
    if (o.userData.noMirror === true || UNSEEN.some((n) => name.startsWith(n))) return;
    if (worldRadius(o) >= minRadius) {
      o.layers.enable(MIRROR_LAYER);
      n++;
    }
  });
  return n;
}
