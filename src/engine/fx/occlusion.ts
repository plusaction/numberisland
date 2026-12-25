/**
 * Sight-line fade (D68): floating decoration — balloons, birds, cloud sheep, a map's puffs — must never
 * stand between the camera and what the child is looking at (a portal, the play area). Each frame the
 * fader measures how close every registered object sits to the eye→target line (only the stretch between
 * the two) or to the eye itself, and eases its opacity down to `minAlpha` while it is in the way, back to
 * solid once it has drifted past.
 *
 * Decoration only (P5). The faded objects get their own material copies (shared toy materials are left
 * alone), made transparent once up front so no shader is rebuilt while fading.
 */
import { type Material, Mesh, type Object3D, Vector3 } from 'three/webgpu';

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

/**
 * How much point `p` blocks the view from `eye` to `target` (pure): 1 when it sits on the line between them
 * (within `radius`), easing to 0 at 1.6 × radius; 0 behind the eye or beyond the target.
 */
export function sightBlock(eye: Point3, target: Point3, p: Point3, radius: number): number {
  const dx = target.x - eye.x;
  const dy = target.y - eye.y;
  const dz = target.z - eye.z;
  const len2 = dx * dx + dy * dy + dz * dz;
  if (len2 < 1e-9) return 0;
  const t = ((p.x - eye.x) * dx + (p.y - eye.y) * dy + (p.z - eye.z) * dz) / len2;
  if (t <= 0 || t >= 0.97) return 0;
  const cx = eye.x + dx * t - p.x;
  const cy = eye.y + dy * t - p.y;
  const cz = eye.z + dz * t - p.z;
  const d = Math.sqrt(cx * cx + cy * cy + cz * cz);
  return clamp01((radius * 1.6 - d) / (radius * 0.6));
}

/** 1 when `p` is right at the eye (within 0.6 × near), easing to 0 at `near` (pure). */
export function nearEye(eye: Point3, p: Point3, near: number): number {
  const d = Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z);
  return clamp01((near - d) / (near * 0.4));
}

/** The strongest block over all targets plus the near-eye check (pure). */
export function blockWeight(
  eye: Point3,
  targets: readonly Point3[],
  p: Point3,
  radius: number,
  near: number,
): number {
  let w = nearEye(eye, p, near);
  for (const tg of targets) w = Math.max(w, sightBlock(eye, tg, p, radius));
  return w;
}

/**
 * 1 when `p` is in the camera's view cone (`halfDeg` round the eye→look axis) and closer than `tMax` of the
 * way to the look point — the foreground, where a floating prop would sit over the scene (pure). Eases to 0
 * over the last third of the cone angle and past `tMax`.
 */
export function foreground(eye: Point3, look: Point3, p: Point3, halfDeg: number, tMax: number): number {
  const ax = look.x - eye.x;
  const ay = look.y - eye.y;
  const az = look.z - eye.z;
  const al = Math.hypot(ax, ay, az);
  const px = p.x - eye.x;
  const py = p.y - eye.y;
  const pz = p.z - eye.z;
  const pl = Math.hypot(px, py, pz);
  if (al < 1e-6 || pl < 1e-6) return 1;
  const along = (px * ax + py * ay + pz * az) / al;
  if (along <= 0) return 0;
  const angle = (Math.acos(Math.min(1, along / pl)) * 180) / Math.PI;
  const inCone = clamp01((halfDeg - angle) / (halfDeg / 3));
  const near = clamp01((tMax * al - along) / (0.15 * al));
  return Math.min(inCone, near);
}

function clamp01(v: number) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export interface SightFadeOpts {
  /** How far (world units) around the sight line counts as "in the way" (default 1.1). */
  radius?: number;
  /** Closer than this to the camera always fades (default 3.5). */
  near?: number;
  /** Opacity while in the way (default 0.2). */
  minAlpha?: number;
  /** Extra size per object: bigger things need a wider berth (default 0). */
  pad?: number;
  /** Also fade anything in the foreground of the view (see `foreground`). */
  front?: { halfDeg: number; tMax: number };
  /** Extra block weight 0..1 for a world point, e.g. "it is behind a UI panel on screen" (V3 1.3). */
  screen?: (p: Vector3) => number;
}

interface Entry {
  o: Object3D;
  mats: Material[];
  alpha: number;
}

const wp = new Vector3();

/** Keeps a set of floating objects out of the line of sight by fading them while they block it. */
export class SightFade {
  private entries: Entry[] = [];
  private radius: number;
  private near: number;
  private minAlpha: number;
  private front: { halfDeg: number; tMax: number } | undefined;
  private screen: ((p: Vector3) => number) | undefined;
  constructor(objects: readonly Object3D[], opts: SightFadeOpts = {}) {
    this.radius = (opts.radius ?? 1.1) + (opts.pad ?? 0);
    this.near = opts.near ?? 3.5;
    this.minAlpha = opts.minAlpha ?? 0.2;
    this.front = opts.front;
    this.screen = opts.screen;
    for (const o of objects) this.add(o);
  }
  /** Register one more object (its meshes get private transparent material copies). */
  add(o: Object3D) {
    const copies = new Map<Material, Material>();
    o.traverse((c) => {
      if (!(c instanceof Mesh) || Array.isArray(c.material)) return;
      const src = c.material as Material;
      let m = copies.get(src);
      if (!m) {
        m = src.clone();
        m.transparent = true;
        m.opacity = 1;
        // a private copy: not shared, so scene teardown disposes it
        m.userData = { ...src.userData, shared: false, fadeCopy: true };
        copies.set(src, m);
      }
      c.material = m;
    });
    this.entries.push({ o, mats: [...copies.values()], alpha: 1 });
  }
  /** Ease every object's opacity toward clear (in the way) or solid (out of the way). */
  update(dt: number, eye: Point3, targets: readonly Point3[], look?: Point3) {
    const k = 1 - Math.exp(-dt * 8);
    for (const e of this.entries) {
      e.o.getWorldPosition(wp);
      let w = blockWeight(eye, targets, wp, this.radius, this.near);
      if (look && this.front) w = Math.max(w, foreground(eye, look, wp, this.front.halfDeg, this.front.tMax));
      if (this.screen && w < 1) w = Math.max(w, this.screen(wp));
      const want = 1 - (1 - this.minAlpha) * w;
      e.alpha += (want - e.alpha) * k;
      if (Math.abs(e.alpha - want) < 0.002) e.alpha = want;
      const solid = e.alpha > 0.985;
      for (const m of e.mats) {
        m.opacity = solid ? 1 : e.alpha;
        m.depthWrite = solid;
      }
      e.o.userData.sightAlpha = e.alpha;
    }
  }
  /** Current opacity per object (for tests and the debug HUD). */
  alphas(): number[] {
    return this.entries.map((e) => e.alpha);
  }
  dispose() {
    for (const e of this.entries) for (const m of e.mats) m.dispose();
    this.entries = [];
  }
}
