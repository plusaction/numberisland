/**
 * Three numbers in one sentence (V3 5.2, 🐙): "8 + 5 + 2", "9 − 3 + 4". A question is planned — a round pair to
 * find (8 + 2 first), plain sums, or a sentence with a take-away that must go from the left — instead of left to
 * chance, so every round has something to choose. Sizes follow the island's number step and the term: grade 1
 * keeps to one-digit numbers, two-digit ones come with 2-1.
 */
import { levelSpec, type TermSetting, termRank } from '../curriculum/curriculum';
import type { Rng } from '../rng/rng';
import { evaluate, partials } from './arith';
import type { Core } from './core';
import { mathKey } from './core';
import { questionFromCore } from './generate';
import { countCarries } from './hints';
import type { NumberStep } from './steps';
import type { LevelId, Op, Question, SkillId } from './types';

/** `ten`: only +, two of them make a round number · `plain`: only + · `minus`: at least one take-away. */
export type ThreeKind = 'ten' | 'plain' | 'minus';

export interface ThreeArgs {
  kind: ThreeKind;
  step: NumberStep;
  term: TermSetting;
  rng: Rng;
  avoid: readonly string[];
  /** No carrying or borrowing on the way (the round pair of `ten` aside). */
  gentle: boolean;
}

/** Does this one step carry or borrow? */
export const carries = (x: number, op: Op, y: number): boolean =>
  op === '+' ? (x % 10) + (y % 10) >= 10 : x % 10 < y % 10;

/** Two numbers that make a round number (8 + 2, 27 + 3). */
export const roundPair = (x: number, y: number): boolean => x > 0 && y > 0 && (x + y) % 10 === 0;

/** How many of the three have two digits (③: two of them — three would nearly always pass 99). */
const twoDigits = (step: NumberStep, term: TermSetting): number =>
  termRank(term) < termRank('2-1') || step === 1 ? 0 : step === 2 ? 1 : 2;

/**
 * One planned question, or null when the plan has no fresh numbers (the caller tries another kind). The worked
 * example and the retry of its hints are drawn from the same plan: same kind, same step, same signs.
 */
export function threeTermQuestion(o: ThreeArgs): Question | null {
  const core = threeCore(o);
  if (!core) return null;
  const level: LevelId = twoDigits(o.step, o.term) ? 'B3' : 'A6';
  const q = questionFromCore(core, 'THREE_TERM', levelSpec(level), o.rng, new Set(o.avoid));
  const like = (avoid: readonly string[]) =>
    threeCore({ ...o, rng: o.rng.fork(`demo-${avoid.length}`), avoid }, core.ops, countCarries(core)) ?? core;
  const demo = like([mathKey(core)]);
  const retry = like([mathKey(core), mathKey(demo)]);
  const told = (c: Core) => ({ operands: c.operands, ops: c.ops, answer: c.answer, form: c.form });
  return {
    ...q,
    hintPlan: q.hintPlan.map((h) =>
      h.kind === 'demo' ? { ...h, example: told(demo), retry: told(retry) } : h,
    ),
  };
}

/** `most`: no more tens made or broken than this (a worked example is never harder than its question). */
function threeCore(o: ThreeArgs, signs?: readonly Op[], most = 9): Core | null {
  const { rng } = o;
  const big = twoDigits(o.step, o.term);
  const top = big ? 99 : (levelSpec('A6').three?.max ?? 20);
  const num = (two: boolean) => (two ? rng.int(11, big === 2 ? 48 : 79) : rng.int(1, 9));
  let spare: Core | null = null;
  for (let i = 0; i < 240; i++) {
    const ops: Op[] = signs
      ? [...signs]
      : o.kind === 'minus'
        ? // + and − in one sentence is 2-1; grade 1 takes away twice (9 − 3 − 2)
          termRank(o.term) < termRank('2-1')
          ? ['-', '-']
          : rng.pick([
              ['-', '+'],
              ['+', '-'],
              ['-', '-'],
            ] as Op[][])
        : ['+', '+'];
    // the big number comes first when something is taken away; else anywhere
    let sizes = [big > 0, big > 1, false];
    if (o.kind !== 'minus') sizes = rng.shuffle(sizes);
    const operands = sizes.map(num);
    if (o.kind === 'ten') {
      // make two of them a round pair, wherever they stand
      const [at, by] = rng.pick([
        [0, 1],
        [1, 2],
        [2, 0],
      ] as const);
      const x = operands[at] as number;
      const y = operands[by] as number;
      const tens = Math.floor(y / 10) * 10;
      operands[by] = tens + ((10 - (x % 10)) % 10);
    }
    const parts = partials(operands, ops);
    if (operands.some((v, k) => v < 1 || v > 99 || v >= 10 !== sizes[k])) continue;
    if (parts.some((v) => v < 0 || v > top)) continue;
    // grade 1: plain sums of three stay within nine (past ten only with a pair of ten)
    if (o.kind === 'plain' && termRank(o.term) < termRank('2-1') && (parts[1] ?? 0) > 9) continue;
    const pairs = [
      [0, 1],
      [1, 2],
      [0, 2],
    ].filter(([x = 0, y = 0]) => roundPair(operands[x] as number, operands[y] as number));
    if (o.kind === 'ten' ? pairs.length !== 1 : pairs.length > 0 && o.kind === 'plain') continue;
    if (o.kind !== 'ten' && o.gentle) {
      const [a = 0, b = 0, c = 0] = operands;
      if (carries(a, ops[0] as Op, b) || carries(parts[0] ?? 0, ops[1] as Op, c)) continue;
    }
    if (countCarries({ operands, ops }) > most) continue;
    const value = evaluate(operands, ops);
    const core: Core = { skill: 'THREE_TERM', form: 'EXPR', operands, ops, answer: value, result: value };
    if (o.avoid.includes(mathKey(core))) {
      spare ??= core;
      continue;
    }
    return core;
  }
  return spare;
}

/** The two-number sum the child does inside a longer one, with its own picture, choices and hints. */
export function pairQuestion(x: number, op: Op, y: number, rng: Rng): Question {
  const value = evaluate([x, y], [op]);
  const carry = carries(x, op, y);
  const skill: SkillId =
    op === '+' ? (carry ? 'ADD_CARRY' : 'ADD_NOCARRY') : carry ? 'SUB_BORROW' : 'SUB_NOBORROW';
  const big = [x, y].filter((v) => v >= 10).length;
  const most = Math.max(x, y, value);
  const level: LevelId =
    most < 10 ? 'L0_1' : most <= 18 && carry ? 'A2' : big < 2 ? 'A3' : carry ? 'A5' : 'A4';
  const core: Core = { skill, form: 'EXPR', operands: [x, y], ops: [op], answer: value, result: value };
  return questionFromCore(core, skill, levelSpec(level), rng);
}
