/**
 * The one difficulty dial (D61): three number steps chosen on the island and applied to every stage.
 * ① one-digit ± one-digit (subtraction too: 9 − 4), ② a two-digit number with a one-digit one (27 + 5,
 * 15 − 8), ③ two-digit with two-digit (38 + 24). Within a step, carrying/borrowing comes in by itself once
 * the child answers well, and goes away again after a miss — the size of the numbers never leaves the step.
 * Grade 2 adds ④ three-digit and ⑤ four-digit (V2 7.1); sources above the grown-up's term are skipped.
 */
import { type TermSetting, termRank } from '../curriculum/curriculum';
import type { LevelId, Question, SkillId } from './types';

export type NumberStep = 1 | 2 | 3 | 4 | 5;
export const NUMBER_STEPS: readonly NumberStep[] = [1, 2, 3, 4, 5];
export const DEFAULT_STEP: NumberStep = 1;

export const isStep = (v: unknown): v is NumberStep => v === 1 || v === 2 || v === 3 || v === 4 || v === 5;

/**
 * Grade 2 (V2 7.1): ④ three-digit numbers (2-1 sources; C3 joins at 2-2), ⑤ four-digit numbers (band C, 2-2).
 * They are offered only when the grown-up's term setting reaches that term; grade-1 terms stop at ③.
 */
export function maxStepForTerm(term: '1-1' | '1-2' | '2-1' | '2-2'): NumberStep {
  return term === '2-2' ? 5 : term === '2-1' ? 4 : 3;
}

/** The step a stage actually plays: stages built around tens and ones (or two-digit pads) stop at their cap. */
export const stageStep = (step: NumberStep, cap: NumberStep): NumberStep => (step > cap ? cap : step);

const CARRY_SKILLS: readonly SkillId[] = ['ADD_CARRY', 'SUB_BORROW'];
export const isCarrySkill = (s: SkillId) => CARRY_SKILLS.includes(s);

/** One (level, skill) source of questions; `force` lets a carry skill use a level's number ranges. */
export interface StepSource {
  level: LevelId;
  skill: SkillId;
  force?: boolean;
}

/**
 * Where each step's questions come from. `easy` = no carrying (always offered); `carry` = carrying /
 * borrowing (offered once the child is on a roll). Ranges come from the curriculum table:
 * L0_1 a,b ≤ 9 · A2 one-digit + one-digit = 10..18 · A3 two-digit ± one-digit · A4/A5 two-digit ± two-digit ·
 * A6 three one-digit terms.
 */
export const STEP_SOURCES: Record<NumberStep, { easy: readonly StepSource[]; carry: readonly StepSource[] }> =
  {
    1: {
      easy: [
        { level: 'L0_1', skill: 'ADD_NOCARRY' },
        { level: 'L0_1', skill: 'SUB_NOBORROW' },
        { level: 'L0_1', skill: 'MISSING_TERM' },
        { level: 'L0_1', skill: 'COMPOSE_10' },
        { level: 'L0_1', skill: 'COMPARE_EXPR' },
        { level: 'A6', skill: 'THREE_TERM' },
      ],
      // one-digit + one-digit over ten (8 + 5); there is no one-digit borrowing
      carry: [
        { level: 'A2', skill: 'ADD_CARRY' },
        { level: 'A2', skill: 'COMPOSE_10' },
      ],
    },
    2: {
      easy: [
        { level: 'A3', skill: 'ADD_NOCARRY' },
        { level: 'A3', skill: 'SUB_NOBORROW' },
      ],
      carry: [
        { level: 'A3', skill: 'ADD_CARRY', force: true },
        { level: 'A3', skill: 'SUB_BORROW', force: true },
        { level: 'A2', skill: 'SUB_BORROW' },
      ],
    },
    3: {
      easy: [
        { level: 'A4', skill: 'ADD_NOCARRY' },
        { level: 'A4', skill: 'SUB_NOBORROW' },
        { level: 'A4', skill: 'MISSING_TERM' },
      ],
      carry: [
        { level: 'A5', skill: 'ADD_CARRY' },
        { level: 'A5', skill: 'SUB_BORROW' },
      ],
    },
    // ④ three-digit (2-1): no carrying = tens/hundreds jumps on a three-digit number (340 + 50, 600 − 100,
    // "세 자리 수" 뛰어 세기); carrying = 2-1's two-digit sums past 100 (85 + 47 = 132), their inverses
    // (132 − 47) and □ (77 + □ = 174). C3 (three-digit ± two-digit with borrowing) only once the grown-up's
    // term reaches 2-2 — stepQuestion drops sources above the term.
    4: {
      easy: [
        { level: 'B1', skill: 'ADD_NOCARRY', force: true },
        { level: 'B1', skill: 'SUB_NOBORROW', force: true },
        { level: 'C3', skill: 'ADD_NOCARRY' },
        { level: 'C3', skill: 'SUB_NOBORROW' },
      ],
      carry: [
        { level: 'B2', skill: 'ADD_CARRY' },
        { level: 'B3', skill: 'SUB_BORROW' },
        { level: 'B4', skill: 'MISSING_TERM' },
        { level: 'C3', skill: 'ADD_CARRY' },
        { level: 'C3', skill: 'SUB_BORROW' },
      ],
    },
    // ⑤ four-digit: hundreds and tens on four-digit numbers (2-2 "네 자리 수": 3400 + 200, 5230 − 30)
    5: {
      easy: [
        { level: 'C2', skill: 'ADD_NOCARRY' },
        { level: 'C2', skill: 'SUB_NOBORROW' },
      ],
      carry: [
        { level: 'C2', skill: 'ADD_CARRY' },
        { level: 'C2', skill: 'SUB_BORROW' },
      ],
    },
  };

/** Right answers in a row before carrying joins in (a miss resets the run, so it goes away again). */
export const CARRY_AFTER_STREAK = 2;

/**
 * V2 R2: rounds in a row that ended with few stars at a step above ①. Any better round (or step ①, where
 * there is nothing easier) starts the count again. The island offers one step easier once it reaches the mark.
 */
export const lowRunAfter = (prev: number, stars: number, step: NumberStep, maxStars: number): number =>
  step > 1 && stars <= maxStars ? prev + 1 : 0;

const one = (n: number) => n >= 0 && n <= 9;
const two = (n: number) => n >= 10 && n <= 99;

/** Borrowing from an empty tens place: 103 − 66, 200 − 35. (Round hundreds from round hundreds are fine.) */
export const borrowsAcrossZero = (a: number, b: number): boolean =>
  a >= 100 && Math.floor(a / 10) % 10 === 0 && a % 10 < b % 10;

/**
 * Three numbers in grade 1 (1-2 "세 수의 덧셈과 뺄셈", "10 만들기"): all + or all −, and a sum past nine only when
 * two of them make ten. Mixed signs (8 − 6 + 1) and 8 + 7 + 4 are grade 2.
 */
export function gradeOneThree(
  q: Pick<Question, 'operands' | 'result'> & { ops?: readonly string[] },
): boolean {
  if (new Set(q.ops ?? []).size > 1) return false;
  if (q.ops?.[0] === '-' || q.result <= 9) return true;
  const [a = 0, b = 0, c = 0] = q.operands;
  return a + b === 10 || b + c === 10 || a + c === 10;
}

/**
 * Do the numbers the child combines have this step's shape? Looks at the operands (the hidden one too):
 * ①~③ keep every number within 0..99, ④/⑤ within 999/9999 with at least one number of that many digits.
 * Three numbers in one sentence (V3 5.2) are one-digit in grade 1 whatever the step (two-digit ones are 2-1).
 */
export function fitsStep(
  q: Pick<Question, 'operands' | 'result' | 'answer'> & { ops?: readonly string[] },
  step: NumberStep,
  term?: TermSetting,
): boolean {
  const ops = q.operands;
  if (ops.length < 2) return false;
  if (step >= 4) {
    // every number within the step's size, and at least one of them (a term, the sum or the gap) that big
    const top = step === 4 ? 999 : 9999;
    const low = step === 4 ? 100 : 1000;
    const all = [...ops, q.result, q.answer];
    if (all.some((n) => n < 0 || n > top || !Number.isInteger(n))) return false;
    // 103 − 66 borrows through an empty tens place: past grade 2, for every game (V3 7.3)
    if (q.ops?.[0] === '-' && borrowsAcrossZero(ops[0] ?? 0, ops[1] ?? 0)) return false;
    return ops.length === 2 && all.some((n) => n >= low);
  }
  if (q.result < 0 || q.result > 99 || q.answer < 0 || q.answer > 99) return false;
  const ones = ops.filter(one).length;
  const twos = ops.filter(two).length;
  if (ones + twos !== ops.length) return false;
  if (ops.length === 3 && term && termRank(term) < termRank('2-1') && !gradeOneThree(q)) return false;
  if (step === 1) return twos === 0;
  if (ops.length === 3 && term) {
    if (termRank(term) < termRank('2-1')) return twos === 0;
    if (step === 3) return twos >= 2;
  }
  if (step === 2) return twos === 1 && ones >= 1;
  return ops.length === 2 && twos === 2;
}

/** Non-number feel of a step (rival pace, opponent, how many decoys): easy / normal / lively. */
export const stepShift = (step: NumberStep): -1 | 0 | 1 => (step === 1 ? -1 : step === 2 ? 0 : 1);

/** Digits the biggest number of a step can have (labels and keypads size themselves by it). */
export const stepDigits = (step: NumberStep): number => (step <= 3 ? 2 : step === 4 ? 3 : 4);
