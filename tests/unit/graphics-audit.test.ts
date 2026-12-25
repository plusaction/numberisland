import { Color, SRGBColorSpace } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { foreground } from '../../src/engine/fx/occlusion';
import { capLightness, liftLightness, MOOD_FLOOR } from '../../src/engine/world';
import { clearOfPortals } from '../../src/scenes/island/island';
import { clearLift } from '../../src/stages/_shared/declutter';
import { SEA_GROUND_MAX_L, SEA_GROUND_MIN_SAT } from '../../src/stages/_shared/diorama';
import { SCALE_LOOKS } from '../../src/stages/scale/maps';

const lightness = (hex: string) => {
  const hsl = { h: 0, s: 0, l: 0 };
  new Color(hex).getHSL(hsl, SRGBColorSpace);
  return hsl.l;
};

describe('[D69] graphics audit rules', () => {
  it('night skies are lifted to a soft dusk, bright skies are left alone', () => {
    expect(lightness(liftLightness('#1d1b3f', MOOD_FLOOR.skyTop))).toBeGreaterThanOrEqual(
      MOOD_FLOOR.skyTop - 0.01,
    );
    expect(liftLightness('#8fd3ff', MOOD_FLOOR.skyTop)).toBe('#8fd3ff');
  });

  it('two overlapping number badges: the back one rises just clear, apart they stay put', () => {
    expect(clearLift(0, 0, 1)).toBeCloseTo(1.2);
    expect(clearLift(0, 0.5, 1)).toBeCloseTo(0.7);
    expect(clearLift(2, 0, 1)).toBe(0); // side by side
    expect(clearLift(0, 1.25, 1)).toBe(0); // already above
    expect(clearLift(0, -1.2, 1)).toBe(0); // well below
  });

  it('a bush never lands right in front of a portal', () => {
    const portals = [0, 45, 90, 135, 180, 225, 270, 315].map((d) => (d * Math.PI) / 180);
    for (let d = 0; d < 360; d += 1) {
      const a = clearOfPortals((d * Math.PI) / 180, portals);
      for (const p of portals) {
        const gap = Math.abs(Math.atan2(Math.sin(a - p), Math.cos(a - p)));
        expect(gap).toBeGreaterThanOrEqual((13.9 * Math.PI) / 180);
      }
    }
  });

  it('a prop in the near foreground of the view fades, one off to the side or far back does not', () => {
    const eye = { x: 0, y: 8, z: 13 };
    const look = { x: 0, y: 1, z: 3 };
    expect(foreground(eye, look, { x: 0, y: 6, z: 10 }, 30, 0.55)).toBe(1);
    expect(foreground(eye, look, { x: 9, y: 6, z: 10 }, 30, 0.55)).toBe(0);
    expect(foreground(eye, look, { x: 0, y: 1, z: 2 }, 30, 0.55)).toBe(0);
  });
  it('[D71] pale sea-stage grounds are deepened so toys stand out; strong colours stay', () => {
    for (const look of SCALE_LOOKS) {
      expect(lightness(capLightness(look.ground, SEA_GROUND_MAX_L, SEA_GROUND_MIN_SAT))).toBeLessThanOrEqual(
        SEA_GROUND_MAX_L + 0.01,
      );
    }
    expect(lightness(capLightness('#ffd6e8', 0.8))).toBeLessThan(lightness('#ffd6e8'));
    expect(capLightness('#ff8fb8', 0.8)).toBe('#ff8fb8');
  });
});
