/**
 * V2 3.1 — one rule for every 3D number: on screen, a digit is never shorter than a child can read at arm's
 * length (upright phone 28 px, other screens 24 px, and on a computer's wide screen 5% of its height). Each frame, a label that would come out smaller grows (its
 * inner `fit` group, up to MAX_BOOST, eased so nothing pops); one that is big enough is left at its size.
 * And it is always one straight line across the screen, however the toy under it turns (V3 7.1).
 */
import { type Object3D, type PerspectiveCamera, type Quaternion, type Scene, Vector3 } from 'three/webgpu';
import { NumberLabel } from './number-label';

export const MIN_GLYPH_PX = { phone: 28, other: 24 } as const;
export const MAX_BOOST = 1.8;
/** A computer screen is looked at from further away and is bigger: there the bar follows its height (V3.1 1.1). */
export const WIDE_SHARE = 0.05;

/** The shortest digit (CSS px) this screen may show. Pure (unit-tested). */
export function minGlyphPx(viewW: number, viewH: number): number {
  // a low, wide window too: grown to the phone's bar, the keys of a four-digit game ran into each other (v4.1)
  if (viewW > viewH) return Math.max(MIN_GLYPH_PX.other, viewH * WIDE_SHARE);
  return viewW < 600 ? MIN_GLYPH_PX.phone : MIN_GLYPH_PX.other;
}

const v = new Vector3();
const ws = new Vector3();
const toCam = new Vector3();
/** How far a plate stands out towards the camera, in digit heights (a plate is 1.3 high, so half is 0.65). */
const PLATE_LIFT = 0.6;

function shownDeep(o: { visible: boolean; parent: unknown } | null): boolean {
  for (let n = o; n; n = n.parent as typeof o) if (!n.visible) return false;
  return true;
}

/** The boost a label needs: 1 when already readable, at most MAX_BOOST. Pure (unit-tested). */
export function readableBoost(glyphPx: number, minPx: number): number {
  if (!(glyphPx > 0)) return 1;
  return Math.min(MAX_BOOST, Math.max(1, minPx / glyphPx));
}

/** Where a label's plate stands, in the label's own units: straight towards the camera. */
export function plateOffset(
  o: Object3D & { size: number; out: number },
  camera: PerspectiveCamera,
  boost: number,
  to: Vector3,
): Vector3 {
  o.worldToLocal(to.copy(camera.position)).normalize();
  return to.multiplyScalar(Math.max(o.size * boost * PLATE_LIFT, o.out));
}

/**
 * The turn (in the label's own space) that lays its digits along the screen. Digits are sprites, always upright
 * to the screen, but they stand side by side along the label's own axis: on a toy that turns or sways they slid
 * over each other ("46" on a waddling zombie's balloon). This undoes the toy's turn.
 */
export function screenTurn(o: Object3D, camera: PerspectiveCamera, to: Quaternion): Quaternion {
  return o.getWorldQuaternion(to).invert().multiply(camera.quaternion);
}

export function keepReadable(
  scene: Scene,
  camera: PerspectiveCamera,
  viewW: number,
  viewH: number,
  dt: number,
) {
  const minPx = minGlyphPx(viewW, viewH);
  const k = Math.min(1, dt * 10);
  const tanHalf = Math.tan((camera.fov * Math.PI) / 180 / 2) / (camera.zoom || 1);
  camera.updateMatrixWorld();
  scene.traverse((o) => {
    if (!(o instanceof NumberLabel) || !shownDeep(o)) return;
    v.setFromMatrixPosition(o.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    const depth = -v.z;
    if (depth <= 0.01) return;
    o.getWorldScale(ws);
    screenTurn(o, camera, o.fit.quaternion);
    const glyphPx = (o.size * ws.y * viewH) / (2 * depth * tanHalf);
    // aim a little above the bar: the eased grow and pixel rounding must still land on or over it
    const want = readableBoost(glyphPx, minPx * 1.03);
    const cur = o.fit.scale.x;
    const next = Math.abs(want - cur) < 0.01 ? want : cur + (want - cur) * k;
    o.fit.scale.setScalar(next);
    // a plate always faces the camera, so on a floor or a counter its edge dipped into the surface and the
    // number was cut in half: slide it along the line of sight (same place on screen) clear of what it sits on
    o.fit.position.copy(plateOffset(o, camera, next, toCam));
  });
}
