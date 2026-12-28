import { describe, expect, it } from 'vitest';
import { anotherWay } from '../../src/domain/edu/another-way';

const ask = (nums: number[], ops: string, correct = true) => ({
  questionId: `A3:X|EXPR|${nums.join(',')}|${ops}||`,
  correct,
});
const kinds = (nums: number[], ops: string) => [0, 1, 2, 3].map((t) => anotherWay([ask(nums, ops)], t)?.kind);

describe('[v4.0] 이렇게도 풀 수 있어', () => {
  it('every picture is true: the jumps lead to the answer (or are the answer when counting up)', () => {
    let seen = 0;
    for (let a = 1; a <= 99; a++)
      for (let b = 1; b <= 60; b++)
        for (const op of ['+', '-'])
          for (const turn of [0, 1]) {
            const w = anotherWay([ask([a, b], op)], turn);
            if (!w) continue;
            seen++;
            const by = w.jumps.reduce((x, y) => x + y, 0);
            const [x = 0, y = 0] = w.operands;
            expect(w.answer).toBe(op === '+' ? x + y : x - y);
            if (w.kind === 'countUp') expect([w.start + by, by]).toEqual([x, w.answer]);
            else expect(w.start + by).toBe(w.answer);
            // no stop below nothing, no jump of nothing
            expect(w.start + (w.jumps[0] ?? 0)).toBeGreaterThanOrEqual(0);
            expect(w.jumps.every((j) => j !== 0)).toBe(true);
          }
    expect(seen).toBeGreaterThan(1000);
  });

  it('the ways of the books: by ten, tens first, one more and back, counting up, the pair that makes ten', () => {
    expect(anotherWay([ask([8, 5], '+')], 0)).toMatchObject({ kind: 'bridge', start: 8, jumps: [2, 3] });
    expect(anotherWay([ask([27, 15], '+')], 0)).toMatchObject({ kind: 'places', jumps: [10, 5] });
    expect(anotherWay([ask([38, 19], '+')], 0)).toMatchObject({ kind: 'round', jumps: [20, -1] });
    expect(kinds([13, 8], '-')).toContain('countUp');
    expect(kinds([7, 6], '+')).toContain('double');
    expect(anotherWay([ask([2, 9, 8], '++')], 0)?.kind).toBe('tenFirst');
  });

  it('the missed sum comes first; a round with nothing to show has no picture', () => {
    expect(anotherWay([ask([8, 5], '+', false), ask([27, 15], '+')], 0)?.operands).toEqual([8, 5]);
    expect(anotherWay([ask([2, 1], '+')], 0)).toBeNull();
    expect(anotherWay([], 0)).toBeNull();
  });
});
