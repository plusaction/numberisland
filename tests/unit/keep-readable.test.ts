import { describe, expect, it } from 'vitest';
import { MAX_BOOST, minGlyphPx, readableBoost } from '../../src/engine/numbers/keep-readable';

describe('[V2 3.1] every 3D number stays readable', () => {
  it('the bar: phones 28 px, tablets 24 px, a computer 5% of the screen height', () => {
    expect(minGlyphPx(390, 844)).toBe(28);
    expect(minGlyphPx(820, 1180)).toBe(24);
    expect(minGlyphPx(1440, 900)).toBeCloseTo(45);
    expect(minGlyphPx(1280, 640)).toBeCloseTo(32);
    expect(minGlyphPx(844, 390)).toBe(24); // a low window: bigger, the four-digit keys touch
  });
  it('a number already big enough keeps its size', () => {
    expect(readableBoost(40, 28)).toBe(1);
    expect(readableBoost(28, 28)).toBe(1);
  });
  it('a small number grows to the minimum, never past the cap', () => {
    expect(readableBoost(14, 28)).toBe(MAX_BOOST);
    expect(readableBoost(20, 28)).toBeCloseTo(1.4);
    expect(readableBoost(0, 28)).toBe(1);
  });
});
