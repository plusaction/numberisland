/**
 * Scene audit for v2 (V2_PLAN 0.1): where every visible 3D number sits on screen, how tall its digits are in
 * pixels, and whether a solid toy stands between it and the camera. Read-only — used by the scene-audit tool
 * and tests through `__stage.audit()`, never by game logic.
 */
import { type Camera, type Object3D, Raycaster, type Scene, Sprite, Vector3 } from 'three/webgpu';

export interface LabelRect {
  text: string;
  /** Screen rectangle in CSS pixels (viewport coordinates). */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Height of one digit on screen, CSS pixels. */
  glyphPx: number;
  /** A solid mesh is between the camera and the label centre. */
  occluded: boolean;
  /** Name of the first thing in the way (for the defect table). */
  occluder?: string;
  /** Where the covering hit is (world), and the instance when the cover is an instanced mesh. */
  occluderAt?: number[];
}

/** Shown, including every parent. */
function shownDeep(o: Object3D | null): boolean {
  for (let n = o; n; n = n.parent) if (!n.visible) return false;
  return true;
}

function isLabel(o: Object3D | null): boolean {
  for (let n = o; n; n = n.parent) if (n.name === 'number-label') return true;
  return false;
}

interface MaybeMat {
  transparent?: boolean;
  opacity?: number;
  visible?: boolean;
}

/** Things that do not hide a number: other labels, sprites, see-through or invisible surfaces. */
function solid(o: Object3D): boolean {
  if (o instanceof Sprite || isLabel(o) || !shownDeep(o)) return false;
  // confetti and sparkles fly past for a moment; they never cover a number for good
  for (let p: Object3D | null = o; p; p = p.parent) if (p.name.startsWith('particles')) return false;
  const mats = (o as { material?: MaybeMat | MaybeMat[] }).material;
  const list = Array.isArray(mats) ? mats : mats ? [mats] : [];
  if (list.length === 0) return false;
  return list.some((m) => m.visible !== false && !(m.transparent && (m.opacity ?? 1) < 0.6));
}

function descends(o: Object3D, root: Object3D): boolean {
  for (let p: Object3D | null = o; p; p = p.parent) if (p === root) return true;
  return false;
}

const v = new Vector3();
const right = new Vector3();
const up = new Vector3();
const ray = new Raycaster();

/** Project a world point to CSS pixels of a `w`×`h` canvas placed at (`left`, `top`). */
function toScreen(p: Vector3, camera: Camera, left: number, top: number, w: number, h: number) {
  v.copy(p).project(camera);
  return { x: left + ((v.x + 1) / 2) * w, y: top + ((1 - v.y) / 2) * h, z: v.z };
}

export function auditLabels(
  scene: Scene,
  camera: Camera,
  canvas: { left: number; top: number; width: number; height: number },
): LabelRect[] {
  const out: LabelRect[] = [];
  const { left, top, width, height } = canvas;
  camera.updateMatrixWorld();
  right.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
  up.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
  const camPos = new Vector3().setFromMatrixPosition(camera.matrixWorld);
  const labels: Object3D[] = [];
  scene.traverse((o) => {
    if (o.name === 'number-label' && shownDeep(o) && o.children.length > 0) labels.push(o);
  });
  const solids: Object3D[] = [];
  scene.traverse((o) => {
    if ((o as { isMesh?: boolean }).isMesh && solid(o)) solids.push(o);
  });
  const scale = new Vector3();
  const pos = new Vector3();
  for (const label of labels) {
    let x0 = Number.POSITIVE_INFINITY;
    let y0 = Number.POSITIVE_INFINITY;
    let x1 = Number.NEGATIVE_INFINITY;
    let y1 = Number.NEGATIVE_INFINITY;
    let glyphPx = Number.POSITIVE_INFINITY;
    let behind = false;
    let worldH = 0;
    const sprites: Object3D[] = [];
    label.traverse((c) => {
      if (c !== label) sprites.push(c);
    });
    for (const s of sprites) {
      if (!(s instanceof Sprite) || !s.visible) continue;
      s.getWorldPosition(pos);
      s.getWorldScale(scale);
      worldH = Math.max(worldH, scale.y);
      const c = toScreen(pos, camera, left, top, width, height);
      if (c.z > 1) behind = true;
      const a = toScreen(
        pos
          .clone()
          .addScaledVector(right, scale.x / 2)
          .addScaledVector(up, scale.y / 2),
        camera,
        left,
        top,
        width,
        height,
      );
      const hw = Math.abs(a.x - c.x);
      const hh = Math.abs(a.y - c.y);
      x0 = Math.min(x0, c.x - hw);
      x1 = Math.max(x1, c.x + hw);
      y0 = Math.min(y0, c.y - hh);
      y1 = Math.max(y1, c.y + hh);
      // the badge plate is drawn first (renderOrder 1); digits are renderOrder 2
      if (s.renderOrder === 2) glyphPx = Math.min(glyphPx, hh * 2);
    }
    if (behind || !Number.isFinite(x0)) continue;
    label.getWorldPosition(pos);
    const dist = pos.distanceTo(camPos);
    ray.set(camPos, pos.clone().sub(camPos).normalize());
    // a hit just behind the label's own depth is the face it is printed on, not a cover (V2 3.2)
    ray.far = Math.max(0, dist - Math.max(0.05, worldH * 0.6));
    // the object a label belongs to (its parent group: a card, a crate) never hides it — the label sits on it
    const home = label.parent;
    const hit = ray
      .intersectObjects(solids, false)
      // a degenerate instance (a hidden, zero-size one) can report a hit at NaN: not a real cover
      .find((h) => Number.isFinite(h.distance) && (!home || home === scene || !descends(h.object, home)));
    const text = (label as { value?: string }).value ?? '';
    const rect: LabelRect = {
      text,
      x: x0,
      y: y0,
      w: x1 - x0,
      h: y1 - y0,
      glyphPx: Number.isFinite(glyphPx) ? glyphPx : y1 - y0,
      occluded: !!hit,
    };
    if (hit) {
      const geo = (hit.object as { geometry?: { type?: string } }).geometry?.type ?? '';
      rect.occluder = `${hit.object.name || hit.object.parent?.name || hit.object.type}${geo ? `:${geo}` : ''}`;
      rect.occluderAt = [
        hit.point.x,
        hit.point.y,
        hit.point.z,
        ...(hit.instanceId !== undefined ? [hit.instanceId] : []),
      ];
    }
    out.push(rect);
  }
  return out;
}
