/**
 * ⚖️ 시소 저울 — pure rules (D64): what "=" means. The left pan holds a sum or difference (6 + 3), the right
 * pan holds one weight and an empty spot (4 + □). The scale leans to the heavier side. The child puts one
 * numbered weight on the empty spot; the right one makes the scale level ("같다!"). On every other shelf two small
 * weights do it together as well (V3.1 3.4). A wrong one tips it the other way or not far enough, the weight hops
 * back off and the child tries again — nothing is lost (P2).
 */

import { BALANCE } from '../../domain/balance';
import { type TermSetting, termRank } from '../../domain/curriculum/curriculum';
import { tagMistake } from '../../domain/edu/distractors';
import { countCarries } from '../../domain/edu/hints';
import { isCarrySkill } from '../../domain/edu/steps';
import { carries } from '../../domain/edu/three';
import type { MisconceptionTag, Question, SkillId } from '../../domain/edu/types';
import type { PhaseTable } from '../../domain/fsm';
import type { Rng } from '../../domain/rng/rng';
import type { InputFrame, StageRules } from '../../domain/stage/types';
import {
  advancePuzzle,
  bandOf,
  finaleBonus,
  initRound,
  nextStageQuestion,
  type RoundCore,
  type RoundOptions,
  recordAttempt,
  roundSummary,
  sameKindQuestion,
  takeHint,
  withRng,
} from '../_shared/round';
import { noteWay, sumFitsTerm } from '../_shared/ways';

export const SCALE_SKILLS: readonly SkillId[] = ['ADD_NOCARRY', 'ADD_CARRY', 'SUB_NOBORROW', 'SUB_BORROW'];

export interface Weight {
  id: number;
  value: number;
  color: number;
}

export interface ScalePuzzle {
  /** Left pan: a op b. */
  a: number;
  b: number;
  op: '+' | '-';
  /** Right pan: the weight already there (c + □). */
  c: number;
  weights: Weight[];
}

export type ScalePhase = 'play' | 'level' | 'tip' | 'done';

export interface ScaleState {
  core: RoundCore;
  puzzle: ScalePuzzle | null;
  phase: ScalePhase;
  phaseLeft: number;
  /** The weights put on the right pan, in order: one, or two small ones that make the missing weight together. */
  on: number[];
  lastWrong: { value: number; made: number; slip?: MisconceptionTag } | null;
}

export type ScaleAction = { t: 'put'; id: number } | { t: 'undo' } | { t: 'hint' } | { t: 'retry' };

/** Level: the beam swings to flat, sparkles (~2.5 s). */
export const LEVEL_TICKS = 150;
/** Tip: the beam swings the wrong way, wobbles, the weight hops off (~2.5 s). */
export const TIP_TICKS = 150;

export const leftValue = (p: Pick<ScalePuzzle, 'a' | 'b' | 'op'>) => (p.op === '+' ? p.a + p.b : p.a - p.b);
/** The weight that balances the scale. */
export const missing = (p: ScalePuzzle) => leftValue(p) - p.c;
export const rightValue = (p: ScalePuzzle, on: readonly number[]) =>
  on.reduce((t, id) => t + (p.weights.find((w) => w.id === id)?.value ?? 0), p.c);

/** The one weight that levels the pans, on top of what is on already. */
export function solveScale(p: ScalePuzzle, on: readonly number[] = []): number[] {
  const need = leftValue(p) - rightValue(p, on);
  return p.weights.filter((w) => !on.includes(w.id) && w.value === need).map((w) => w.id);
}

/** Two weights that level the pans together (V3.1 3.4), or none. */
export const solveScaleTwo = (p: ScalePuzzle): number[] => {
  const first = p.weights.find((w) => solveScale(p, [w.id]).length > 0);
  return first ? [first.id, solveScale(p, [first.id])[0] as number] : [];
};

/** A plain two-number + / − whose total can be split again (at least 2). */
export function preferScale(q: Question): boolean {
  if (q.form !== 'EXPR' || q.operands.length !== 2) return false;
  const [a = 0, b = 0] = q.operands;
  return a > 0 && b > 0 && q.result >= 2 && q.result <= 99 && (q.ops[0] === '+' || q.ops[0] === '-');
}

/**
 * Right pan: a different way to make the same total. The known weight is near one of the left numbers
 * (6 + 3 = 5 + □: "one less here, one more there") and keeps the size of the left numbers (one-digit stays
 * one-digit), so the child can reason by balancing as well as by working out the total.
 */
export function puzzleFromQuestion(q: Question, rng: Rng, term: TermSetting = '2-2'): ScalePuzzle {
  const [a = 1, b = 1] = q.operands;
  const op = q.ops[0] === '-' ? '-' : '+';
  const L = op === '+' ? a + b : a - b;
  const cap = Math.max(9, a, b);
  const ok = (c: number) => Number.isInteger(c) && c >= 1 && c < L && L - c <= cap && c <= cap;
  // no carrying in the question → none in "c + □" either (51 + 5 = 7 + □ needs a borrow)
  const gentle = (c: number) => isCarrySkill(q.skill) || !carries(L, '-', c);
  const near = rng.shuffle([a - 1, a + 1, a - 2, a + 2, b - 1, b + 1, b + 2, b - 2]);
  let c = near.find((x) => ok(x) && gentle(x) && !(op === '+' && (x === a || x === b)));
  for (let i = 0; c === undefined && i < 100; i++) {
    const x = rng.int(1, L - 1);
    if (ok(x) && gentle(x)) c = x;
  }
  for (let x = 1; c === undefined && x < L; x++) if (ok(x)) c = x;
  c ??= Math.max(1, L - 1);
  const d = L - c;
  const values = [d];
  const fits = (v: number) =>
    v > 0 && v <= Math.max(cap, d + 2) && !values.includes(v) && !values.includes(d - v);
  // every other shelf: the missing weight also comes in two small ones (□ = 7, or 4 and 3), the second one-digit.
  // c + 4 + 3 is a sum of three: it keeps the term's rule and carries no more often than the question
  const known = c;
  const pairs = rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).filter((k) => {
    const rest = d - k;
    if (rest < 1 || rest === k || !sumFitsTerm([known, rest, k], term)) return false;
    return countCarries({ operands: [known, rest, k], ops: ['+', '+'] }) <= (isCarrySkill(q.skill) ? 1 : 0);
  });
  // well below the missing weight if possible: a near miss (□ = 7, 6 put on) is a slip, not half of a pair
  const small = pairs.find((k) => k >= 3 && d - k >= 3) ?? pairs[0];
  // (grade 1 has fewer such pairs — two of the three must make ten: whenever there is one, it is offered)
  const two =
    small !== undefined && (termRank(term) < termRank('2-1') || rng.chance(BALANCE.secondWayChance));
  if (two) values.push(d - small, small);
  const count = two || bandOf(q.level) !== 'A' ? 4 : 3;
  for (const v of rng.shuffle([d + 1, d - 1, d + 2, d - 2, d + 10, d - 10]))
    if (values.length < count && fits(v)) values.push(v);
  for (let i = 0; values.length < count && i < 200; i++) {
    const v = rng.int(1, Math.max(3, d + 4));
    if (fits(v)) values.push(v);
  }
  const weights = rng.shuffle(values).map((value, id) => ({ id, value, color: id % 4 }));
  return { a, b, op, c, weights };
}

function newPuzzle(s: ScaleState): ScaleState {
  let core = nextStageQuestion(s.core, SCALE_SKILLS, preferScale);
  const q = core.asked?.question;
  if (!q) return { ...s, core };
  const r = withRng(core, (rng) => puzzleFromQuestion(q, rng, core.term));
  core = r.core;
  return { ...s, core, puzzle: r.value, phase: 'play', phaseLeft: 0, on: [], lastWrong: null };
}

export function initScale(
  seed: number | string,
  level: Parameters<typeof initRound>[2],
  opts: RoundOptions = {},
): ScaleState {
  return newPuzzle({
    core: initRound('scale', seed, level, opts),
    puzzle: null,
    phase: 'play',
    phaseLeft: 0,
    on: [],
    lastWrong: null,
  });
}

export function stepScale(state: ScaleState, input: InputFrame<ScaleAction>): ScaleState {
  if (state.phase === 'done') return state;
  let s: ScaleState = { ...state, core: { ...state.core, tick: state.core.tick + 1 } };
  for (const a of input.actions) {
    if (a.t === 'hint') s = { ...s, core: takeHint(s.core) }; // 💡 answers in every phase, not only 'play'
    if (a.t === 'retry' && s.phase === 'play' && s.core.puzzleHints >= 4) {
      const core = sameKindQuestion(s.core, preferScale);
      const q = core.asked?.question;
      if (q) {
        const r = withRng(core, (rng) => puzzleFromQuestion(q, rng, core.term));
        s = { ...s, core: r.core, puzzle: r.value, on: [], lastWrong: null };
      }
    }
    if (a.t === 'undo' && s.phase === 'play') s = { ...s, on: s.on.slice(0, -1) };
    if (a.t === 'put' && s.phase === 'play' && s.puzzle) {
      const p = s.puzzle;
      const w = p.weights.find((x) => x.id === a.id);
      if (!w) continue;
      // the child's answer is the right pan's total (the question asked for the total of the left)
      if (s.on.includes(w.id)) {
        s = { ...s, on: s.on.filter((id) => id !== w.id) }; // a weight on the pan comes back off, free
        continue;
      }
      const on = [...s.on, w.id];
      const made = rightValue(p, on);
      if (on.length === 1 && solveScale(p, on).length > 0) {
        s = { ...s, on, lastWrong: null }; // too light, but another weight here makes it level: it stays
      } else if (made === leftValue(p)) {
        s = {
          ...s,
          core: finaleBonus(recordAttempt(noteWay(s.core, on.length === 2), true, made)),
          phase: 'level',
          phaseLeft: LEVEL_TICKS,
          on,
        };
      } else {
        // V2 R3: name the slip (1 off, 10 off, digits swapped…) for the cue line and the grown-up report
        const slip = tagMistake(made, leftValue(p), s.core.asked?.question);
        s = {
          ...s,
          core: recordAttempt(s.core, false, made, slip),
          phase: 'tip',
          phaseLeft: TIP_TICKS,
          on,
          lastWrong: { value: w.value, made, ...(slip ? { slip } : {}) },
        };
      }
    }
  }
  if (s.phase === 'level' || s.phase === 'tip') {
    const left = s.phaseLeft - 1;
    if (left > 0) return { ...s, phaseLeft: left };
    if (s.phase === 'tip') return { ...s, phase: 'play', phaseLeft: 0, on: s.on.slice(0, -1) };
    const core = advancePuzzle(s.core);
    if (core.done) return { ...s, core, phase: 'done' };
    return newPuzzle({ ...s, core });
  }
  return s;
}

export const scaleRules: StageRules<ScaleState, ScaleAction> = {
  id: 'scale',
  init: (seed, level, opts) => initScale(seed, level, opts),
  step: stepScale,
  isDone: (s) => s.phase === 'done',
  summary: (s) => roundSummary(s.core),
};

export const SCALE_PHASES_INITIAL: ScalePhase = 'play';
export const SCALE_PHASES: PhaseTable<ScalePhase> = {
  play: {
    input: true,
    timed: false,
    to: ['level', 'tip'],
    note: 'put the weight (or two small ones) that makes both pans the same',
  },
  level: {
    input: false,
    timed: true,
    to: ['play', 'done'],
    note: 'right weight: the beam swings flat, "같다!"',
  },
  tip: {
    input: false,
    timed: true,
    to: ['play'],
    note: 'wrong weight: the beam leans, the weight hops back',
  },
  done: { input: false, timed: false, to: [], note: 'round over' },
};
