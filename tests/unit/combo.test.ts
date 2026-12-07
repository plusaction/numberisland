import { describe, expect, it } from 'vitest';
import { bestStreak, comboHit, comboLevel, goldenFrog } from '../../src/domain/combo';

describe('[D65] combos', () => {
  it('lights up at 3, 5 and 8 in a row', () => {
    expect([0, 2, 3, 4, 5, 7, 8, 12].map(comboLevel)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
    expect(comboHit(2, 3)).toBe(1);
    expect(comboHit(3, 4)).toBe(0);
    expect(comboHit(4, 5)).toBe(2);
    expect(comboHit(7, 8)).toBe(3);
    expect(comboHit(8, 9)).toBe(0);
  });
  it('a miss starts over without a combo, and never counts down', () => {
    expect(comboHit(5, 0)).toBe(0);
  });
  it('best run of a round', () => {
    const r = (s: string) => [...s].map((c) => ({ correct: c === 'o' }));
    expect(bestStreak(r(''))).toBe(0);
    expect(bestStreak(r('ooxooox'))).toBe(3);
    expect(bestStreak(r('oooooooo'))).toBe(8);
  });
  it('golden frog is a fixed rule, not luck', () => {
    expect(goldenFrog(4)).toBe(false);
    expect(goldenFrog(5)).toBe(true);
  });
});
