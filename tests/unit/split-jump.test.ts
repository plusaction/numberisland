import { describe, expect, it } from 'vitest';
import { countCarries } from '../../src/domain/edu/hints';
import { createRng } from '../../src/domain/rng/rng';
import { splitJump } from '../../src/stages/_shared/ways';
import { rocketFromQuestion } from '../../src/stages/rocket/rules';

const carries = (a: number, b: number) => countCarries({ operands: [a, b], ops: ['+'] });

describe('[v4.0] 두 번에 나눠 가기', () => {
  const rng = createRng('split');

  it('stops at the round number of its own place', () => {
    expect(splitJump(8, 5, '+', rng)).toEqual([2, 3]);
    expect(splitJump(27, 15, '+', rng)).toEqual([10, 5]);
    expect(splitJump(8200, 900, '-', rng)).toEqual([200, 700]);
    expect(splitJump(7400, 700, '-', rng)).toEqual([400, 300]);
    expect(splitJump(134, 70, '-', rng)).toEqual([30, 40]);
    // the same card twice is no second way
    expect(splitJump(8, 4, '+', rng)).toBeNull();
    expect(splitJump(20, 10, '-', rng)).toBeNull();
    expect(splitJump(2300, 1000, '-', rng)).toBeNull();
  });

  it('two halves make the jump, and neither is harder than the whole', () => {
    for (let from = 3; from <= 99; from++)
      for (let by = 1; by <= 60; by++) {
        const s = splitJump(from, by, '+', rng);
        if (!s) continue;
        expect(s[0] + s[1]).toBe(by);
        expect(s[0]).not.toBe(s[1]);
        expect(Math.min(...s)).toBeGreaterThan(0);
        expect(carries(from, s[0]) + carries(from + s[0], s[1])).toBeLessThanOrEqual(
          Math.max(1, carries(from, by)),
        );
      }
  });

  it('hundreds stand beside hundreds on the lever', () => {
    for (let i = 0; i < 200; i++) {
      const a = 100 * rng.int(6, 90);
      const b = 100 * rng.int(1, 5);
      const q = { operands: [a, b], ops: ['-'], result: a - b } as unknown as Parameters<
        typeof rocketFromQuestion
      >[0];
      for (const c of rocketFromQuestion(q, rng).cards) expect(c.value % 100, `${a}-${b}`).toBe(0);
    }
  });
});
