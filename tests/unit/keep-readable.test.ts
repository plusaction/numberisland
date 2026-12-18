import { describe, expect, it } from 'vitest';
import { MAX_BOOST, readableBoost } from '../../src/engine/numbers/keep-readable';

describe('[V2 3.1] every 3D number stays readable', () => {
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
