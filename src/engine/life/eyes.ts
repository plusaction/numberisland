/** Two toy eyes, shared by every little animal. */
import {
  Group,
  InstancedMesh,
  type Intersection,
  Mesh,
  type Object3D,
  Raycaster,
  SphereGeometry,
  Vector3,
} from 'three/webgpu';
import { ball } from '../geo/shapes';
import { toyMaterial } from '../tsl/materials';

export const eyeWhite = () => toyMaterial('#ffffff', { finish: 'satin' });
export const eyeDark = () => toyMaterial('#2a2440', { finish: 'satin' });

/** `mouthY`: where a laugh opens when the friend has a mouth of its own (else a little under the eyes). */
export function eyes(g: Group, y: number, z: number, gap: number, r = 0.05, mouthY?: number) {
  for (const sx of [-1, 1]) {
    const w = new Mesh(ball(r, 10), eyeWhite());
    w.position.set(sx * gap, y, z);
    const p = new Mesh(ball(r * 0.55, 8), eyeDark());
    p.position.set(sx * gap, y, z + r * 0.6);
    g.add(w, p);
  }
  canLaugh(g, { y, z, r, gap, ...(mouthY === undefined ? {} : { mouthY }) });
}

/** Where a friend's eyes are, so a big smile can be put under them. */
export interface FaceSpot {
  y: number;
  z: number;
  r: number;
  gap: number;
  mouthY?: number;
}

/** Marks a friend whose face is built elsewhere, so `smileAll` finds it. */
export function canLaugh(g: Object3D, face: FaceSpot) {
  g.userData.face = face;
}

const SMILE_MS = 1900;
/** Friends that smile at once: the biggest ones (two small meshes each). */
const MOST = 5;
const ray = new Raycaster();
const from = new Vector3();
const ahead = new Vector3();
const mouth = new SphereGeometry(1, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);

/**
 * Everyone laughs: an open smile under the eyes of the biggest friends in a scene for a moment (V3 7.3 — the
 * customers kept a blank face while the numbers were cheered). Decoration on a plain timer.
 */
export function smileAll(root: Object3D) {
  const found: { g: Object3D; face: FaceSpot; size: number }[] = [];
  root.traverseVisible((g) => {
    const face = g.userData.face as FaceSpot | undefined;
    if (!face || g.userData.smiling) return;
    const e = g.matrixWorld.elements;
    found.push({ g, face, size: face.r * Math.hypot(e[0] ?? 1, e[1] ?? 0, e[2] ?? 0) });
  });
  found.sort((a, b) => b.size - a.size);
  for (const { g, face } of found.slice(0, MOST)) {
    const w = Math.max(face.r * 1.5, face.gap * 0.9);
    const y = face.mouthY ?? face.y - w * 1.3;
    // on the skin, whatever bulges there (a cat's muzzle, a cushion): a ray from the front, along the face
    from.set(0, y, face.z + face.r * 14);
    g.localToWorld(from);
    ray.set(from, ahead.set(0, 0, -1).transformDirection(g.matrixWorld));
    // baked toys ignore the pointer's rays (merge.ts), so the plain mesh test is asked for
    const hits: Intersection[] = [];
    g.traverse((o) => {
      if (o instanceof Mesh && !(o instanceof InstancedMesh)) Mesh.prototype.raycast.call(o, ray, hits);
    });
    const hit = hits.sort((a, b) => a.distance - b.distance)[0];
    const z = hit ? g.worldToLocal(hit.point).z : face.z;
    const smile = new Group();
    const open = new Mesh(mouth, toyMaterial('#a92f4d', { finish: 'satin' }));
    open.scale.set(w, w, w * 0.4);
    const tongue = new Mesh(mouth, toyMaterial('#ff9db0', { finish: 'satin' }));
    tongue.scale.set(w * 0.57, w * 0.47, w * 0.4);
    tongue.position.set(0, -w * 0.5, w * 0.08);
    smile.add(open, tongue);
    smile.position.set(0, y, z);
    g.add(smile);
    g.userData.smiling = true;
    setTimeout(() => {
      smile.removeFromParent();
      g.userData.smiling = false;
    }, SMILE_MS);
  }
}
