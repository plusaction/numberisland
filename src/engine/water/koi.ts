/**
 * Koi under the pond's surface. They only exist in the water shader (`pondMaterial` draws them on the bent ray,
 * so they wobble under every ripple); here they are just steered: a lazy tour of the pond, away from the bank,
 * and a quick dart away from a splash.
 */
import { Color, type ColorRepresentation, Vector4 } from 'three/webgpu';

export interface Koi {
  /** x, z, heading cos, heading sin (pond coordinates). */
  readonly pose: Vector4;
  /** tail phase, length, 0, 0. */
  readonly swim: Vector4;
  readonly skin: Color;
  readonly patch: Color;
  readonly speed: number;
  angle: number;
  hurry: number;
  readonly seed: number;
}

export function createKoi(skins: readonly (readonly [ColorRepresentation, ColorRepresentation])[]): Koi[] {
  return skins.map(([skin, patch], i) => {
    const a = (i / skins.length) * Math.PI * 2 + 0.6;
    return {
      pose: new Vector4(Math.cos(a) * 3.4, Math.sin(a) * 1.5, 1, 0),
      swim: new Vector4(i * 2, 0.86 + (i % 2) * 0.16, 0, 0),
      skin: new Color(skin),
      patch: new Color(patch),
      speed: 0.34 + i * 0.05,
      angle: a + Math.PI / 2,
      hurry: 0,
      seed: i * 1.7,
    };
  });
}

/** One frame for all of them; `rx`, `rz` are the pond's half axes. */
export function swimKoi(koi: readonly Koi[], rx: number, rz: number, t: number, dt: number) {
  for (const k of koi) {
    k.hurry = Math.max(0, k.hurry - dt * 0.8);
    let turn = Math.sin(t * 0.37 + k.seed * 3) * 0.35 + Math.sin(t * 0.91 + k.seed) * 0.25;
    // near the bank: turn toward the middle, the shorter way round
    const e = Math.hypot(k.pose.x / rx, k.pose.y / rz);
    if (e > 0.6) {
      const home = Math.atan2(-k.pose.y / rz, -k.pose.x / rx);
      const d = Math.atan2(Math.sin(home - k.angle), Math.cos(home - k.angle));
      turn += d * Math.min(1, (e - 0.6) * 5) * 1.6;
    }
    k.angle += turn * dt * (1 + k.hurry);
    const v = k.speed * (1 + k.hurry * 3.5);
    k.pose.set(
      k.pose.x + Math.cos(k.angle) * v * dt,
      k.pose.y + Math.sin(k.angle) * v * dt,
      Math.cos(k.angle),
      Math.sin(k.angle),
    );
    // never on the sand, however fast it darted
    const out = Math.hypot(k.pose.x / rx, k.pose.y / rz) / 0.86;
    if (out > 1) {
      k.pose.x /= out;
      k.pose.y /= out;
    }
    k.swim.x += dt * (3.2 + k.hurry * 14);
  }
}

/** A splash at (x, z): the ones close by dart away from it. */
export function scareKoi(koi: readonly Koi[], x: number, z: number, reach = 2.4) {
  for (const k of koi) {
    const dx = k.pose.x - x;
    const dz = k.pose.y - z;
    if (Math.hypot(dx, dz) > reach) continue;
    k.angle = Math.atan2(dz, dx);
    k.hurry = 1;
  }
}
