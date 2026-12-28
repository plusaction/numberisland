/**
 * The slip a child makes most these days (v4.0), and which sums could bring it up again. Pure reads of the
 * saved answers: a round then asks such a sum now and then (`_shared/round.ts`), and the grown-up page names it.
 */
import { BALANCE } from '../balance';
import type { AnswerLog } from '../profile';
import { digitCount, hasBorrow, hasCarry } from './arith';
import { parseQid } from './report';
import { MISCONCEPTIONS, type MisconceptionTag, type Op, type Question } from './types';

export interface Weakness {
  tag: MisconceptionTag;
  /** The sign the child was working with when it slipped. */
  op: Op;
}

interface Sum {
  a: number;
  b: number;
  op: Op;
}

/** What the child really works out: 8 + □ = 13 is 13 − 8, □ − 5 = 8 is 8 + 5. Two numbers only. */
export function workedOut(
  q: Pick<Question, 'operands'> & { ops: readonly Op[]; missingIndex?: number },
): Sum | null {
  const [a, b] = q.operands;
  const op = q.ops[0];
  if (q.operands.length !== 2 || a === undefined || b === undefined || !op) return null;
  const gap = q.missingIndex ?? -1;
  if (gap === -1) return { a, b, op };
  if (op === '+') return { a: a + b, b: gap === 0 ? b : a, op: '-' };
  return gap === 0 ? { a: a - b, b, op: '+' } : { a, b: a - b, op: '-' };
}

const turnsRound = (n: number) => n >= 10 && n < 100 && Math.floor(n / 10) !== n % 10;

/** Could this slip happen in this sum? */
export function invites({ a, b, op }: Sum, tag: MisconceptionTag): boolean {
  const big = Math.max(a, b);
  const small = Math.min(a, b);
  const over = op === '+' ? hasCarry(a, b) : hasBorrow(a, b);
  switch (tag) {
    case 'CARRY_FORGOTTEN':
      return op === '+' && over;
    case 'BORROW_REVERSED':
      return op === '-' && over;
    case 'OP_CONFUSED':
      return true;
    case 'PLACE_SHIFT':
      // columns out of line, or a two-digit answer written backwards (37 → 73)
      return (big >= 10 && digitCount(big) > digitCount(small)) || turnsRound(op === '+' ? a + b : a - b);
    case 'OFF_BY_TEN':
      return big >= 10; // 47 − 4 answered 53 or 33 too
    case 'OFF_BY_ONE':
      return small >= 2;
  }
}

const isTag = (t: string | undefined): t is MisconceptionTag =>
  (MISCONCEPTIONS as readonly string[]).includes(t ?? '');

/**
 * The slip of the last answers, or null. A slip stops counting once enough sums that could have brought it up
 * went right since, so a child who has got it is not asked for it for ever.
 */
export function weakSpot(history: readonly AnswerLog[]): Weakness | null {
  const { window, slips, healed } = BALANCE.weakness;
  const right: Sum[] = [];
  const count = new Map<string, { n: number; weak: Weakness }>();
  for (const a of history.slice(-window).reverse()) {
    const q = parseQid(a.qid);
    const sum = q && workedOut({ operands: q.operands, ops: q.ops, missingIndex: q.missing });
    if (!sum) continue;
    if (a.correct) {
      right.push(sum);
      continue;
    }
    const tag = a.misconception;
    if (!isTag(tag)) continue;
    if (right.filter((s) => s.op === sum.op && invites(s, tag)).length >= healed) continue;
    const key = `${tag}${sum.op}`;
    const c = count.get(key) ?? { n: 0, weak: { tag, op: sum.op } };
    c.n++;
    count.set(key, c);
  }
  let best: { n: number; weak: Weakness } | null = null;
  for (const c of count.values()) if (c.n >= slips && c.n > (best?.n ?? 0)) best = c;
  return best?.weak ?? null;
}

/** Is this a question the slip could come up in, worked out with the same sign? */
export function aimsAt(q: Question, weak: Weakness): boolean {
  const sum = workedOut(q);
  return !!sum && sum.op === weak.op && invites(sum, weak.tag);
}
