/**
 * "이렇게도 풀 수 있어!" (v4.0): after a round, one of its sums done another way, as jumps along a number line.
 * Nothing is asked and nothing is scored; the child looks, or goes on.
 */
import { type TermSetting, termRank } from '../curriculum/curriculum';
import { placeOf, stopAtTen } from './arith';
import { parseQid } from './report';
import type { Op } from './types';

export type WayKind = 'bridge' | 'double' | 'places' | 'round' | 'countUp' | 'tenFirst';

export interface AnotherWay {
  kind: WayKind;
  /** The sum as it was asked. */
  operands: number[];
  ops: Op[];
  answer: number;
  /** Where the jumps begin, and the jumps (signed). */
  start: number;
  jumps: number[];
}

function waysOf(operands: number[], ops: Op[], term: TermSetting | undefined): AnotherWay[] {
  const answer = operands.reduce((v, n, i) => (i === 0 ? n : ops[i - 1] === '+' ? v + n : v - n), 0);
  const base = { operands, ops, answer };
  const [a = 0, b = 0, c] = operands;
  if (c !== undefined) {
    // 2 + 9 + 8: the two that make ten go first
    if (operands.length !== 3 || ops.some((o) => o !== '+')) return [];
    if (a + b === 10) return [{ ...base, kind: 'tenFirst', start: a, jumps: [b, c] }];
    if (a + c === 10) return [{ ...base, kind: 'tenFirst', start: a, jumps: [c, b] }];
    if (b + c === 10) return [{ ...base, kind: 'tenFirst', start: b, jumps: [c, a] }];
    return [];
  }
  const op = ops[0] ?? '+';
  if (a < 1 || b < 1 || answer < 0) return [];
  const sign = op === '+' ? 1 : -1;
  const out: AnotherWay[] = [];
  const over = stopAtTen(a, b, op);
  const unit = placeOf(b);
  const last = ((b / unit) % 10) * unit;
  if (b / unit >= 10 && last > 0) {
    // 27 + 19 = 27 + 20 − 1 (2-1 여러 가지 방법, and only where the ones cross ten); always there: tens first
    // and then ones, 27 + 15 = 27 + 10 + 5
    const up = 10 * unit - last;
    const mine = Math.floor(a / unit) % 10;
    const crosses = op === '+' ? mine + last / unit >= 10 : mine < last / unit;
    const taught = !term || termRank(term) >= termRank('2-1');
    if (taught && crosses && up <= 2 * unit && (op === '+' || a >= b + up))
      out.push({ ...base, kind: 'round', start: a, jumps: [sign * (b + up), -sign * up] });
    out.push({ ...base, kind: 'places', start: a, jumps: [sign * (b - last), sign * last] });
  } else if (over) {
    out.push({ ...base, kind: 'bridge', start: a, jumps: [sign * over[0], sign * over[1]] });
  }
  // 6 + 7 = 6 + 6 + 1
  if (op === '+' && a < 10 && b < 10 && a > 2 && Math.abs(a - b) === 1) {
    const small = Math.min(a, b);
    out.push({ ...base, kind: 'double', start: small, jumps: [small, 1] });
  }
  // 13 − 8: from 8 up to 13
  if (op === '-' && answer >= 1 && answer <= 9 && b >= 3) {
    const up = stopAtTen(b, answer, '+');
    out.push({ ...base, kind: 'countUp', start: b, jumps: up ?? [answer] });
  }
  return out;
}

/**
 * The picture for a round: a sum that was missed comes first, then the last one that has another way.
 * `term`: a way taught later than the grown-up's term is left out. `turn` (the plays so far) walks through the ways, so the same sum does not always show the same one.
 */
export function anotherWay(
  answers: readonly { questionId: string; correct: boolean; operands?: readonly number[] }[],
  turn: number,
  term?: TermSetting,
): AnotherWay | null {
  const order = [...answers].reverse().sort((x, y) => Number(x.correct) - Number(y.correct));
  for (const r of order) {
    const q = parseQid(r.questionId);
    const ways = q ? waysOf(r.operands ? [...r.operands] : q.operands, q.ops, term) : [];
    const way = ways[Math.abs(turn) % Math.max(1, ways.length)];
    if (way) return way;
  }
  return null;
}
