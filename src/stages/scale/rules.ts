/**
 * ⚖️ 시소 저울 — pure rules (D64): what "=" means. The left pan holds a sum or difference (6 + 3), the right
 * pan holds one weight and an empty spot (4 + □). The scale leans to the heavier side. The child puts one
 * numbered weight on the empty spot; the right one makes the scale level ("같다!"). A wrong one tips it the
 * other way or not far enough, the weight hops back off and the child tries again — nothing is lost (P2).
 */

import { tagMistake } from '../../domain/edu/distractors';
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
  /** The weight on the empty spot right now (while the scale settles). */
  placed: number | null;
  lastWrong: { value: number; made: number; slip?: MisconceptionTag } | null;
}

export type ScaleAction = { t: 'put'; id: number } | { t: 'hint' } | { t: 'retry' };

/** Level: the beam swings to flat, sparkles (~2.5 s). */
export const LEVEL_TICKS = 150;
/** Tip: the beam swings the wrong way, wobbles, the weight hops off (~2.5 s). */
export const TIP_TICKS = 150;

export const leftValue = (p: Pick<ScalePuzzle, 'a' | 'b' | 'op'>) => (p.op === '+' ? p.a + p.b : p.a - p.b);
/** The weight that balances the scale. */
export const missing = (p: ScalePuzzle) => leftValue(p) - p.c;
export const rightValue = (p: ScalePuzzle, placed: number | null) =>
  p.c + (placed === null ? 0 : (p.weights.find((w) => w.id === placed)?.value ?? 0));

export function solveScale(p: ScalePuzzle): number[] {
  return p.weights.filter((w) => p.c + w.value === leftValue(p)).map((w) => w.id);
}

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
export function puzzleFromQuestion(q: Question, rng: Rng): ScalePuzzle {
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
  const fits = (v: number) => v > 0 && v <= Math.max(cap, d + 2) && !values.includes(v);
  const count = bandOf(q.level) === 'A' ? 3 : 4;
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
  const r = withRng(core, (rng) => puzzleFromQuestion(q, rng));
  core = r.core;
  return { ...s, core, puzzle: r.value, phase: 'play', phaseLeft: 0, placed: null, lastWrong: null };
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
    placed: null,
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
        const r = withRng(core, (rng) => puzzleFromQuestion(q, rng));
        s = { ...s, core: r.core, puzzle: r.value, placed: null, lastWrong: null };
      }
    }
    if (a.t === 'put' && s.phase === 'play' && s.puzzle) {
      const p = s.puzzle;
      const w = p.weights.find((x) => x.id === a.id);
      if (!w) continue;
      // the child's answer is the right pan's total (the question asked for the total of the left)
      const made = p.c + w.value;
      if (made === leftValue(p)) {
        s = {
          ...s,
          core: finaleBonus(recordAttempt(s.core, true, made)),
          phase: 'level',
          phaseLeft: LEVEL_TICKS,
          placed: w.id,
        };
      } else {
        // V2 R3: name the slip (1 off, 10 off, digits swapped…) for the cue line and the grown-up report
        const slip = tagMistake(made, leftValue(p), s.core.asked?.question);
        s = {
          ...s,
          core: recordAttempt(s.core, false, made, slip),
          phase: 'tip',
          phaseLeft: TIP_TICKS,
          placed: w.id,
          lastWrong: { value: w.value, made, ...(slip ? { slip } : {}) },
        };
      }
    }
  }
  if (s.phase === 'level' || s.phase === 'tip') {
    const left = s.phaseLeft - 1;
    if (left > 0) return { ...s, phaseLeft: left };
    if (s.phase === 'tip') return { ...s, phase: 'play', phaseLeft: 0, placed: null };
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
    note: 'put the weight that makes both pans the same',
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
