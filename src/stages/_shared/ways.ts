import { digitCount, hasBorrow, hasCarry } from '../../domain/edu/arith';
import type { Op, Question } from '../../domain/edu/types';
import type { Rng } from '../../domain/rng/rng';
import type { RoundCore } from './round';

/**
 * A real choice (V3.1 Phase 3): a second set of parts for the same number, exactly as hard as the asked one —
 * the same number of digits, and a carry (or borrow) only when the asked one has it. 8 + 5 → 7 + 6.
 */

const SHIFTS = [1, 2, 3, 4, 5, 10, 20, 100].flatMap((d) => [d, -d]);

/** Two other numbers with the same sum (or difference) as `a op b`; none of `used`. */
export function otherPair(
  a: number,
  b: number,
  op: Op,
  rng: Rng,
  used: readonly number[],
  max: number,
): [number, number] | null {
  const hard = op === '+' ? hasCarry : hasBorrow;
  const same = (x: number, like: number) =>
    x >= 1 && x <= max && !used.includes(x) && digitCount(x) === digitCount(like);
  for (const d of rng.shuffle(SHIFTS)) {
    const x = a + d;
    const y = op === '+' ? b - d : b + d;
    if (x !== y && same(x, a) && same(y, b) && hard(x, y) === hard(a, b)) return [x, y];
  }
  return null;
}

/** The new numbers of a second way to a sum of two or three: two of the parts change, a third one stays. */
export function secondWay(
  q: Pick<Question, 'operands' | 'ops'>,
  rng: Rng,
  max: number,
): { value: number; minus: boolean }[] | null {
  const parts = q.operands.map((value, i) => ({ value, minus: i > 0 && q.ops[i - 1] === '-' }));
  const pairs = parts.flatMap((x, i) => parts.slice(i + 1).map((y) => [x, y] as const));
  for (const [x, y] of rng.shuffle(pairs)) {
    if (x.minus) continue;
    const pair = otherPair(x.value, y.value, y.minus ? '-' : '+', rng, q.operands, max);
    if (pair)
      return [
        { value: pair[0], minus: false },
        { value: pair[1], minus: y.minus },
      ];
  }
  return null;
}

const key = (values: readonly number[]) => [...values].sort((x, y) => x - y).join(',');

/** The asked numbers' own set first: the glow of a hint and its worked example speak of the same numbers. */
export function askedFirst(
  sets: number[][],
  numberOf: (id: number) => number | undefined,
  q: Question | undefined,
): number[][] {
  const asked = key(q?.operands ?? []);
  const own = (set: number[]) => key(set.map((id) => numberOf(id) ?? Number.NaN)) === asked;
  return [...sets].sort((x, y) => Number(own(y)) - Number(own(x)));
}

/** The round's note "다른 길도 찾았어!" — solved with other numbers than the asked ones. A note only, never a cost. */
export const noteWay = (core: RoundCore, other: boolean): RoundCore =>
  other && !core.highlights.includes('otherWay')
    ? { ...core, highlights: [...core.highlights, 'otherWay'] }
    : core;

export const isOtherWay = (core: RoundCore, values: readonly number[]): boolean =>
  key(values) !== key(core.asked?.question.operands ?? []);
