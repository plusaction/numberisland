/**
 * Fish stories (V3 5.2, 🐠): what happens in a + or − (2-1 이야기 문제). Four kinds, all about counting fish:
 *   join  — 8, then 5 more came   whole — 8 red and 5 blue, together
 *   leave — 13, then 5 went away  more  — 13 red and 5 blue, how many more red
 * The numbers come from the island step's own + and − sources. With the story come three sentences to choose
 * from: the right one, the same numbers with the other sign, and one with a number read wrongly.
 */

import { levelSpec } from '../curriculum/curriculum';
import type { Rng } from '../rng/rng';
import type { Core } from './core';
import { generateQuestion, questionFromCore } from './generate';
import { fitsStep, type NumberStep, type StepSource } from './steps';
import type { Op, Question, SkillId, WordTemplate } from './types';

export type StoryKind = 'join' | 'whole' | 'leave' | 'more';
export interface Sentence {
  a: number;
  op: Op;
  b: number;
}

/** "물고기" in the noun list. */
const FISH = 4;
const WORD: Record<StoryKind, WordTemplate> = {
  join: 'JOIN',
  whole: 'JOIN',
  leave: 'TAKE',
  more: 'COMPARE_MORE',
};
export const storyOp = (kind: StoryKind): Op => (kind === 'join' || kind === 'whole' ? '+' : '-');
const SKILLS_OF: Record<Op, readonly SkillId[]> = {
  '+': ['ADD_NOCARRY', 'ADD_CARRY'],
  '-': ['SUB_NOBORROW', 'SUB_BORROW'],
};

export function storyQuestion(
  kind: StoryKind,
  sources: readonly StepSource[],
  step: NumberStep,
  rng: Rng,
  avoid: readonly string[],
): Question | null {
  const op = storyOp(kind);
  const usable = sources.filter((s) => SKILLS_OF[op].includes(s.skill));
  if (usable.length === 0) return null;
  let spare: Question | null = null;
  for (let i = 0; i < 80; i++) {
    const src = rng.pick(usable.concat());
    const q = generateQuestion({ level: src.level, skill: src.skill, rng, forceSkill: src.force ?? false });
    const [a = 0, b = 0] = q.operands;
    // 103 − 39 borrows through an empty tens place: past grade 2
    if (op === '-' && a >= 100 && Math.floor(a / 10) % 10 === 0 && a % 10 < b % 10) continue;
    // a story needs fish on both sides, and some left over
    if (q.skill !== src.skill || q.operands.length !== 2 || a < 1 || b < 1 || q.result < 1) continue;
    if (!fitsStep(q, step)) continue;
    const core: Core = {
      skill: 'WORD',
      form: 'WORD',
      operands: [a, b],
      ops: [op],
      answer: q.result,
      result: q.result,
      word: WORD[kind],
      wordNoun: FISH,
    };
    const out = questionFromCore(core, 'WORD', levelSpec(src.level), rng, new Set(avoid));
    if (!avoid.includes(out.key)) return out;
    spare ??= out;
  }
  return spare;
}

/** The three sentences, shuffled: right, the other sign, a number misread. All three have different values. */
export function sentencesFor(q: Pick<Question, 'operands' | 'ops'>, rng: Rng): Sentence[] {
  const [a = 0, b = 0] = q.operands;
  const op = q.ops[0] ?? '+';
  const right: Sentence = { a, op, b };
  const other: Sentence = op === '-' ? { a, op: '+', b } : { a: Math.max(a, b), op: '-', b: Math.min(a, b) };
  // round numbers stay round: 450 + 19 beside 450 + 20 would stand out without reading the story
  const round = a % 10 === 0 && b % 10 === 0;
  const big = Math.max(a, b);
  const by = round
    ? a % 100 === 0 && b % 100 === 0
      ? [100, -100]
      : [10, -10]
    : big >= 20
      ? [10, -10, 1, -1]
      : [1, -1, 2];
  // the misread one carries either sign: two of a kind must not point at the right sign
  const sign = rng.chance(0.5) ? op : other.op;
  const cands = rng.shuffle(
    by.flatMap((d): Sentence[] =>
      [op, sign].flatMap((o) => [
        { a: a + d, op: o, b },
        { a, op: o, b: b + d },
      ]),
    ),
  );
  const fits = (s: Sentence) =>
    s.a >= 1 &&
    s.b >= 1 &&
    String(s.a).length === String(a).length &&
    String(s.b).length === String(b).length &&
    (s.op === '+' || s.a > s.b) &&
    sentenceValue(s) !== sentenceValue(right) &&
    sentenceValue(s) !== sentenceValue(other);
  const near = cands.find((s) => s.op === sign && fits(s)) ?? cands.find(fits) ?? { a: a + 1, op, b };
  return rng.shuffle([right, other, near]);
}

/**
 * The + sentence turned round (v4.0) in the place of the misread number: 8 came and 5 more came is 8 + 5, and
 * 5 + 8 tells it too. A − story gets one as well (13 + 5 and 5 + 13, both wrong), so that a turned pair never
 * tells which sign the story has.
 */
export function withTurned(q: Pick<Question, 'operands' | 'ops'>, sentences: Sentence[]): Sentence[] {
  const [a = 0, b = 0] = q.operands;
  if (a === b) return sentences;
  const told = (s: Sentence) => s.a === a && s.b === b;
  const small = Math.min(a, b);
  const other = (s: Sentence) => s.a === Math.max(a, b) && s.b === small && s.op !== q.ops[0];
  return sentences.map((s) => (told(s) || other(s) ? s : { a: b, op: '+', b: a }));
}

export const sentenceValue = (s: Sentence): number => (s.op === '+' ? s.a + s.b : s.a - s.b);
