/**
 * 📦 택배 배달 — pure rules (V2 7.4, column addition and subtraction). The sum is written the long way on a
 * parcel shelf: the first number on top, the second under it with its sign, a line, and an empty box for each
 * answer digit. The child fills the boxes with digit parcels, ones first (the box to fill glows; any box can
 * be picked), and may tap the little circle over a column to note a carry ("1" — 받아올림) or a borrow ("-1"
 * on the column that lends — 받아내림). Then "배달!": the truck checks the whole number. A wrong number: the truck honks, the parcels
 * stay so the child can fix one box (the slip is named — a forgotten carry is CARRY_FORGOTTEN); nothing lost.
 * A right number with every needed carry noted counts for the third map's mission.
 */

import { tagMistake } from '../../domain/edu/distractors';
import type { MisconceptionTag, Question, SkillId } from '../../domain/edu/types';
import type { PhaseTable } from '../../domain/fsm';
import type { InputFrame, StageRules } from '../../domain/stage/types';
import {
  advancePuzzle,
  finaleBonus,
  initRound,
  nextStageQuestion,
  type RoundCore,
  type RoundOptions,
  recordAttempt,
  roundSummary,
  sameKindQuestion,
  takeHint,
} from '../_shared/round';

export const PARCEL_SKILLS: readonly SkillId[] = ['ADD_NOCARRY', 'ADD_CARRY', 'SUB_NOBORROW', 'SUB_BORROW'];

/** Key ids: digit parcels 0–9, the carry circles per column, a box per column, and "take out". */
export const DIGIT_ID = 800;
export const MARK_ID = 820;
export const BOX_ID = 840;
export const ERASE_ID = 860;
/** Right number: the truck drives off with the parcels (~2.5 s). */
export const SENT_TICKS = 150;
/** Wrong number: honk, the truck rocks (~2 s). */
export const OOPS_TICKS = 120;

export interface ParcelPuzzle {
  a: number;
  b: number;
  op: '+' | '-';
  answer: number;
  /** Columns on the shelf (digits of the biggest number), ones = column 0. */
  cols: number;
}

export type ParcelPhase = 'play' | 'sent' | 'oops' | 'done';

export interface ParcelState {
  core: RoundCore;
  puzzle: ParcelPuzzle | null;
  /** The digit in each answer box, ones first (null = empty). */
  boxes: (number | null)[];
  /** The carry / borrow circles the child marked, by column (column 0 never has one). */
  marks: boolean[];
  /** The box a digit parcel goes into next. */
  cursor: number;
  /** Right deliveries with every needed carry / borrow noted (third map's mission). */
  marked: number;
  phase: ParcelPhase;
  phaseLeft: number;
  lastWrong: { value: number; made: number; slip?: MisconceptionTag } | null;
}

export type ParcelAction =
  | { t: 'digit'; d: number }
  | { t: 'box'; i: number }
  | { t: 'mark'; i: number }
  | { t: 'erase' }
  | { t: 'send' }
  | { t: 'hint' }
  | { t: 'retry' };

export const digitAt = (n: number, i: number) => Math.floor(Math.abs(n) / 10 ** i) % 10;
export const digitCount = (n: number) => Math.max(1, String(Math.abs(Math.trunc(n))).length);

/**
 * The columns that take a carry (+) or lend a ten (−), by column: for 38 + 24 column 1 takes the carry
 * from the ones; for 52 − 17 column 1 lends ten to the ones.
 */
export function marksNeeded(p: ParcelPuzzle): boolean[] {
  const out = new Array<boolean>(p.cols).fill(false);
  let carry = 0;
  for (let i = 0; i < p.cols; i++) {
    const x = digitAt(p.a, i);
    const y = digitAt(p.b, i);
    if (p.op === '+') {
      carry = x + y + carry >= 10 ? 1 : 0;
    } else {
      carry = x - y - carry < 0 ? 1 : 0;
    }
    if (carry && i + 1 < p.cols) out[i + 1] = true;
  }
  return out;
}

/** The number the boxes make (an empty box reads as 0 — only leading boxes may stay empty). */
export const boxValue = (boxes: readonly (number | null)[]) =>
  boxes.reduce<number>((sum, d, i) => sum + (d ?? 0) * 10 ** i, 0);

/** The plan from the current shelf: note the carries, fill every box ones first, clear extra boxes, send. */
export function deliverPlan(p: ParcelPuzzle, s: Pick<ParcelState, 'boxes' | 'marks'>): ParcelAction[] {
  const out: ParcelAction[] = [];
  const need = marksNeeded(p);
  const digits = digitCount(p.answer);
  for (let i = 0; i < p.cols; i++) {
    if (need[i] && !s.marks[i]) out.push({ t: 'mark', i });
    const want = i < digits ? digitAt(p.answer, i) : null;
    const have = s.boxes[i] ?? null;
    if (want === have) continue;
    out.push({ t: 'box', i });
    out.push(want === null ? { t: 'erase' } : { t: 'digit', d: want });
  }
  out.push({ t: 'send' });
  return out;
}

/** Plain column sums: two numbers + / − with no negative answer inside 0..9999. */
export function preferParcel(q: Question): boolean {
  if (q.operands.length !== 2 || q.form !== 'EXPR') return false;
  if (q.ops[0] !== '+' && q.ops[0] !== '-') return false;
  const [a = 0, b = 0] = q.operands;
  return a >= 0 && b >= 0 && q.answer >= 0 && q.answer <= 9999;
}

export function puzzleFromQuestion(q: Question): ParcelPuzzle {
  const [a = 0, b = 0] = q.operands;
  const op = q.ops[0] === '-' ? '-' : '+';
  const answer = op === '+' ? a + b : a - b;
  return { a, b, op, answer, cols: Math.max(digitCount(a), digitCount(b), digitCount(answer)) };
}

function newPuzzle(s: ParcelState, core: RoundCore): ParcelState {
  const q = core.asked?.question;
  if (!q) return { ...s, core };
  const puzzle = puzzleFromQuestion(q);
  return {
    ...s,
    core,
    puzzle,
    boxes: new Array(puzzle.cols).fill(null),
    marks: new Array(puzzle.cols).fill(false),
    cursor: 0,
    phase: 'play',
    phaseLeft: 0,
    lastWrong: null,
  };
}

export function initParcel(
  seed: number | string,
  level: Parameters<typeof initRound>[2],
  opts: RoundOptions = {},
): ParcelState {
  const s: ParcelState = {
    core: initRound('parcel', seed, level, opts),
    puzzle: null,
    boxes: [],
    marks: [],
    cursor: 0,
    marked: 0,
    phase: 'play',
    phaseLeft: 0,
    lastWrong: null,
  };
  return newPuzzle(s, nextStageQuestion(s.core, PARCEL_SKILLS, preferParcel));
}

/** Solver from an empty shelf (G1). */
export const solveParcel = (p: ParcelPuzzle): ParcelAction[] =>
  deliverPlan(p, { boxes: new Array(p.cols).fill(null), marks: new Array(p.cols).fill(false) });

function send(s: ParcelState): ParcelState {
  const p = s.puzzle;
  if (!p || s.boxes[0] === null) return s; // nothing in the ones box yet: the truck waits
  const v = boxValue(s.boxes);
  if (v === p.answer) {
    const need = marksNeeded(p);
    const noted = need.some(Boolean) && need.every((n, i) => !n || s.marks[i]);
    return {
      ...s,
      core: finaleBonus(recordAttempt(s.core, true, v)),
      marked: s.marked + (noted ? 1 : 0),
      phase: 'sent',
      phaseLeft: SENT_TICKS,
    };
  }
  const slip = tagMistake(v, p.answer, s.core.asked?.question);
  return {
    ...s,
    core: recordAttempt(s.core, false, v, slip),
    phase: 'oops',
    phaseLeft: OOPS_TICKS,
    lastWrong: { value: v, made: v, ...(slip ? { slip } : {}) },
  };
}

export function stepParcel(state: ParcelState, input: InputFrame<ParcelAction>): ParcelState {
  if (state.phase === 'done') return state;
  let s: ParcelState = { ...state, core: { ...state.core, tick: state.core.tick + 1 } };
  for (const a of input.actions) {
    const p = s.puzzle;
    if (s.phase !== 'play' || !p) continue;
    if (a.t === 'hint') s = { ...s, core: takeHint(s.core) };
    if (a.t === 'retry' && s.core.puzzleHints >= 4) s = newPuzzle(s, sameKindQuestion(s.core, preferParcel));
    if (a.t === 'send') s = send(s);
    if (a.t === 'box' && a.i >= 0 && a.i < p.cols) s = { ...s, cursor: a.i };
    if (a.t === 'mark' && a.i >= 1 && a.i < p.cols) {
      const marks = [...s.marks];
      marks[a.i] = !marks[a.i];
      s = { ...s, marks };
    }
    if (a.t === 'erase') {
      const boxes = [...s.boxes];
      boxes[s.cursor] = null;
      s = { ...s, boxes };
    }
    if (a.t === 'digit' && Number.isInteger(a.d) && a.d >= 0 && a.d <= 9) {
      const boxes = [...s.boxes];
      boxes[s.cursor] = a.d;
      // the next box to the left (stays on the last one)
      s = { ...s, boxes, cursor: Math.min(p.cols - 1, s.cursor + 1) };
    }
  }
  if (s.phase === 'sent' || s.phase === 'oops') {
    const left = s.phaseLeft - 1;
    if (left > 0) return { ...s, phaseLeft: left };
    if (s.phase === 'oops') return { ...s, phase: 'play', phaseLeft: 0 };
    const core = advancePuzzle(s.core);
    if (core.done) return { ...s, core, phase: 'done' };
    return newPuzzle(s, nextStageQuestion(core, PARCEL_SKILLS, preferParcel));
  }
  return s;
}

/** The keyboard / tap target ids of a puzzle: digit parcels, then the boxes, the circles and "take out". */
export function parcelTargets(p: ParcelPuzzle): number[] {
  return [
    ...Array.from({ length: 10 }, (_, d) => DIGIT_ID + d),
    // one box only (a one-digit answer): nothing to choose, so the box is no target of its own
    ...(p.cols > 1 ? Array.from({ length: p.cols }, (_, i) => BOX_ID + i) : []),
    ...Array.from({ length: p.cols - 1 }, (_, i) => MARK_ID + i + 1),
    ERASE_ID,
  ];
}

/** A target id as the action it stands for. */
export function actionFor(id: number): ParcelAction | null {
  if (id >= DIGIT_ID && id < DIGIT_ID + 10) return { t: 'digit', d: id - DIGIT_ID };
  if (id >= MARK_ID && id < MARK_ID + 10) return { t: 'mark', i: id - MARK_ID };
  if (id >= BOX_ID && id < BOX_ID + 10) return { t: 'box', i: id - BOX_ID };
  if (id === ERASE_ID) return { t: 'erase' };
  return null;
}

/** The target id of an action (for the glow): the inverse of `actionFor`. */
export function targetOf(a: ParcelAction): number | null {
  if (a.t === 'digit') return DIGIT_ID + a.d;
  if (a.t === 'mark') return MARK_ID + a.i;
  if (a.t === 'box') return BOX_ID + a.i;
  if (a.t === 'erase') return ERASE_ID;
  return null;
}

export const parcelRules: StageRules<ParcelState, ParcelAction> = {
  id: 'parcel',
  init: (seed, level, opts) => initParcel(seed, level, opts),
  step: stepParcel,
  isDone: (s) => s.phase === 'done',
  summary: (s) => ({ ...roundSummary(s.core), stats: { marked: s.marked } }),
};

/** The phases as a table (docs + tests hold the step function to it; see `domain/fsm.ts`). */
export const PARCEL_PHASES_INITIAL: ParcelPhase = 'play';
export const PARCEL_PHASES: PhaseTable<ParcelPhase> = {
  play: { input: true, timed: false, to: ['sent', 'oops'], note: 'fill the boxes ones first, then "배달!"' },
  sent: { input: false, timed: true, to: ['play', 'done'], note: 'right: the truck drives off' },
  oops: { input: false, timed: true, to: ['play'], note: 'wrong: honk, the parcels stay to fix' },
  done: { input: false, timed: false, to: [], note: 'round over' },
};
