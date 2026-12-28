import { type TermSetting, termRank } from '../../domain/curriculum/curriculum';
import { digitCount, hasBorrow, hasCarry, placeOf, stopAtTen } from '../../domain/edu/arith';
import { countCarries } from '../../domain/edu/hints';
import { borrowsAcrossZero, gradeOneThree } from '../../domain/edu/steps';
import type { Op, Question } from '../../domain/edu/types';
import type { Rng } from '../../domain/rng/rng';
import type { RoundCore } from './round';

/**
 * A real choice (V3.1 Phase 3): a second set of parts for the same number, exactly as hard as the asked one —
 * the same number of digits, and a carry (or borrow) only when the asked one has it. 8 + 5 → 7 + 6.
 * Tens stay tens (900 − 500 never turns into 904 − 504), no more carries than asked, no 103 − 66, and three
 * numbers in grade 1 keep their own rule: one-digit, two of them making ten (V3.1 curriculum review).
 */

/** May a child of this term meet these numbers added up? Only sums of three have a rule of their own. */
export function sumFitsTerm(operands: readonly number[], term: TermSetting): boolean {
  if (operands.length < 3 || termRank(term) >= termRank('2-1')) return true;
  const result = operands.reduce((x, y) => x + y, 0);
  return operands.every((n) => n <= 9) && gradeOneThree({ operands: [...operands], ops: ['+', '+'], result });
}

const SHIFTS = [1, 2, 3, 4, 5, 10, 20, 100].flatMap((d) => [d, -d]);

/** Two other numbers with the same sum (or difference) as `a op b`; none of `used`, and `fits` says yes. */
export function otherPair(
  a: number,
  b: number,
  op: Op,
  rng: Rng,
  used: readonly number[],
  max: number,
  fits: (x: number, y: number) => boolean = () => true,
): [number, number] | null {
  const hard = op === '+' ? hasCarry : hasBorrow;
  const tens = a % 10 === 0 && b % 10 === 0;
  const most = countCarries({ operands: [a, b], ops: [op] });
  const asHard = (x: number, y: number) =>
    hard(x, y) === hard(a, b) &&
    (!tens || (x % 10 === 0 && y % 10 === 0)) &&
    countCarries({ operands: [x, y], ops: [op] }) <= most &&
    !(op === '-' && borrowsAcrossZero(x, y));
  const same = (x: number, like: number) =>
    x >= 1 && x <= max && !used.includes(x) && digitCount(x) === digitCount(like);
  for (const d of rng.shuffle(SHIFTS)) {
    const x = a + d;
    const y = op === '+' ? b - d : b + d;
    if (x !== y && same(x, a) && same(y, b) && asHard(x, y) && fits(x, y)) return [x, y];
  }
  return null;
}

/** The new numbers of a second way to a sum of two or three: two of the parts change, a third one stays. */
export function secondWay(
  q: Pick<Question, 'operands' | 'ops'>,
  rng: Rng,
  max: number,
  term: TermSetting,
): { value: number; minus: boolean }[] | null {
  const parts = q.operands.map((value, i) => ({ value, minus: i > 0 && q.ops[i - 1] === '-' }));
  const pairs = parts.flatMap((x, i) => parts.slice(i + 1).map((y) => [x, y] as const));
  for (const [x, y] of rng.shuffle(pairs)) {
    if (x.minus) continue;
    const rest = parts.filter((p) => p !== x && p !== y).map((p) => p.value);
    const plus = parts.every((p) => !p.minus);
    const pair = otherPair(
      x.value,
      y.value,
      y.minus ? '-' : '+',
      rng,
      q.operands,
      max,
      (v, w) => !plus || sumFitsTerm([v, w, ...rest], term),
    );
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

/**
 * One jump in two (v4.0), by the jump's own place so that a half is never harder than the whole: 8 + 5 stops at
 * ten (2, 3), 8200 − 900 at 8000 (200, 700), 27 + 15 goes tens first (10, 5). A jump that crosses nothing falls
 * into any two different parts. Null when it is too short, or when stopping at ten needs the same card twice.
 */
export function splitJump(from: number, by: number, op: Op, rng: Rng): [number, number] | null {
  const unit = placeOf(by);
  const n = by / unit;
  if (n >= 10) {
    const small = n % 10;
    return small ? [by - small * unit, small * unit] : null;
  }
  const cross = stopAtTen(from, by, op);
  if (cross) return cross[0] === cross[1] ? null : cross;
  if (n < 3) return null;
  const x = rng.int(1, Math.floor((n - 1) / 2));
  return [(n - x) * unit, x * unit];
}

/** Is this card the first half of the way: another unused card closes what is left after it? */
export const halfWay = (
  cards: readonly { id: number; value: number }[],
  used: readonly number[],
  left: number,
  card: { id: number; value: number },
): boolean =>
  card.value < left &&
  cards.some((c) => c.id !== card.id && !used.includes(c.id) && c.value === left - card.value);

/** Would this card make a pair with one already there? (Look-alikes must stay wrong.) */
export const pairsUp = (values: readonly number[], by: number, v: number) => values.includes(by - v);
