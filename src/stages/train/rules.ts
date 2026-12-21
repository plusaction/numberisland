/**
 * 🚂 무지개 기차 — pure rules (D73): counting on in equal jumps. A train rolls in with numbered cars that
 * go up (or down) by the same jump every car — 3, 7, ?, 15, 19 — and one car is missing. Three loose cars
 * wait on the siding; the child hooks the right one into the gap. The asked sum IS the gap: the car before
 * it and the jump (7 + 4 = ?), so the numbers keep the island step's shape (D61) while the train shows the
 * pattern around it. Right: the train toots and rolls away. Wrong: the car clunks back off the hook, the
 * sentence shows what that car would really need (7 + 5 = 12) and the child tries again (P2, no timer).
 */

import { tagMistake } from '../../domain/edu/distractors';
import type { MisconceptionTag, Question, SkillId } from '../../domain/edu/types';
import type { PhaseTable } from '../../domain/fsm';
import type { Rng } from '../../domain/rng/rng';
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
  withRng,
} from '../_shared/round';

export const TRAIN_SKILLS: readonly SkillId[] = ['ADD_NOCARRY', 'ADD_CARRY', 'SUB_NOBORROW', 'SUB_BORROW'];
/** 🤝 둘이 동시에: the left child's trains count up, the right child's count down. */
export const LANE_SKILLS: Record<1 | 2, readonly SkillId[]> = {
  1: ['ADD_NOCARRY', 'ADD_CARRY'],
  2: ['SUB_NOBORROW', 'SUB_BORROW'],
};

export interface TrainChoice {
  id: number;
  value: number;
}

export interface TrainPuzzle {
  /** Car numbers front to back, the missing one included. */
  cars: number[];
  /** Index of the empty car. */
  gap: number;
  /** The equal jump from one car to the next (negative: counting down). */
  jump: number;
  /** The cars waiting on the siding (ids 0..2, shown in this order). */
  choices: TrainChoice[];
}

export type TrainPhase = 'play' | 'go' | 'clunk' | 'done';

export interface TrainState {
  core: RoundCore;
  puzzle: TrainPuzzle | null;
  phase: TrainPhase;
  phaseLeft: number;
  /** The car on the hook (during go / clunk). */
  hooked: number | null;
  /** Wrong try: the number picked and the jump it would really need from the car before the gap. */
  lastWrong: { value: number; made: number; slip?: MisconceptionTag } | null;
  /**
   * 🤝 둘이 동시에 (V3 2.2): this lane's train always goes one way — P1 counts up (addition), P2 counts
   * down (subtraction). Unset in a solo round: both kinds come mixed.
   */
  lane?: 1 | 2;
}

export type TrainAction = { t: 'hook'; id: number } | { t: 'hint' } | { t: 'retry' };

/** Right: the train toots and rolls away (2.5 s). */
export const GO_TICKS = 150;
/** Wrong: the car clunks back to the siding (1.8 s). */
export const CLUNK_TICKS = 110;
/** Most cars in a train (the gap is always the third). */
const CARS = 5;

export const answerOf = (p: TrainPuzzle) => p.cars[p.gap] as number;
export const solveTrain = (p: TrainPuzzle) =>
  p.choices.filter((c) => c.value === answerOf(p)).map((c) => c.id);
/** The car before the gap: where the asked jump starts. */
export const fromOf = (p: TrainPuzzle) => p.cars[p.gap - 1] as number;

export function preferTrain(q: Question): boolean {
  if (q.form !== 'EXPR' || q.operands.length !== 2) return false;
  const [a = 0, b = 0] = q.operands;
  return a > 0 && b > 0 && q.result >= 0 && q.result <= 99 && (q.ops[0] === '+' || q.ops[0] === '-');
}

/** Highest car number a step may show (step ① stays within 20). */
const capOf = (q: Question) => (Math.max(...q.operands, q.result) <= 18 ? 20 : 99);

/**
 * The train for a sum: the car before the gap is the bigger number (a + b: start at the bigger, jump the
 * smaller; a − b: start at a, jump down b), then the same jump on both sides, cars kept within 0..cap.
 */
export function trainFromQuestion(q: Question, rng: Rng): TrainPuzzle {
  const [a = 0, b = 0] = q.operands;
  const minus = q.ops[0] === '-';
  const from = minus ? a : Math.max(a, b);
  const jump = minus ? -b : Math.min(a, b);
  const cap = capOf(q);
  // cars k = 0..4 hold from + (k − 1) · jump: the gap (k = 2) is the answer
  const all = Array.from({ length: CARS }, (_, k) => from + (k - 1) * jump);
  const inRange = (v: number) => v >= 0 && v <= cap;
  const first = inRange(all[0] as number) ? 0 : 1;
  let last = CARS - 1;
  while (!inRange(all[last] as number)) last--;
  const cars = all.slice(first, last + 1);
  const gap = 2 - first;
  const answer = cars[gap] as number;
  // look-alikes: one off, ten off (place value), a jump too far / too short
  const near = [
    answer + 1,
    answer - 1,
    answer + 10,
    answer - 10,
    answer + jump,
    answer - jump,
    from + jump + 2,
  ];
  const pool = rng.shuffle([...new Set(near)]).filter((v) => inRange(v) && v !== answer && !cars.includes(v));
  const extra = [answer + 2, answer - 2, answer + 3, answer - 3, answer + 4].filter(
    (v) => inRange(v) && v !== answer && !cars.includes(v),
  );
  const decoys = [...pool, ...extra.filter((v) => !pool.includes(v))].slice(0, 2);
  const values = rng.shuffle([answer, ...decoys]);
  return { cars, gap, jump, choices: values.map((value, id) => ({ id, value })) };
}

/** A lane keeps its own sign; a solo round takes both. */
const preferFor = (lane: 1 | 2 | undefined) =>
  lane === undefined ? preferTrain : (q: Question) => preferTrain(q) && q.ops[0] === (lane === 1 ? '+' : '-');

function newPuzzle(s: TrainState): TrainState {
  let core = nextStageQuestion(
    s.core,
    s.lane === undefined ? TRAIN_SKILLS : LANE_SKILLS[s.lane],
    preferFor(s.lane),
  );
  const q = core.asked?.question;
  if (!q) return { ...s, core };
  const r = withRng(core, (rng) => trainFromQuestion(q, rng));
  core = r.core;
  return { ...s, core, puzzle: r.value, phase: 'play', phaseLeft: 0, hooked: null, lastWrong: null };
}

export function initTrain(
  seed: number | string,
  level: Parameters<typeof initRound>[2],
  opts: RoundOptions = {},
): TrainState {
  return newPuzzle({
    core: initRound('train', seed, level, opts),
    puzzle: null,
    phase: 'play',
    phaseLeft: 0,
    hooked: null,
    lastWrong: null,
    ...(opts.lane ? { lane: opts.lane } : {}),
  });
}

export function stepTrain(state: TrainState, input: InputFrame<TrainAction>): TrainState {
  if (state.phase === 'done') return state;
  let s: TrainState = { ...state, core: { ...state.core, tick: state.core.tick + 1 } };
  for (const a of input.actions) {
    if (a.t === 'hint') s = { ...s, core: takeHint(s.core) }; // 💡 answers in every phase, not only 'play'
    if (a.t === 'retry' && s.phase === 'play' && s.core.puzzleHints >= 4) {
      const core = sameKindQuestion(s.core, preferFor(s.lane));
      const q = core.asked?.question;
      if (q) {
        const r = withRng(core, (rng) => trainFromQuestion(q, rng));
        s = { ...s, core: r.core, puzzle: r.value, hooked: null, lastWrong: null };
      }
    }
    if (a.t === 'hook' && s.phase === 'play' && s.puzzle) {
      const p = s.puzzle;
      const c = p.choices.find((x) => x.id === a.id);
      if (!c) continue;
      if (c.value === answerOf(p)) {
        s = {
          ...s,
          core: finaleBonus(recordAttempt(s.core, true, c.value)),
          phase: 'go',
          phaseLeft: GO_TICKS,
          hooked: c.id,
        };
      } else {
        // V2 R3: name the slip (1 off, 10 off, digits swapped…) for the cue line and the grown-up report
        const slip = tagMistake(c.value, answerOf(p), s.core.asked?.question);
        s = {
          ...s,
          core: recordAttempt(s.core, false, c.value, slip),
          phase: 'clunk',
          phaseLeft: CLUNK_TICKS,
          hooked: c.id,
          lastWrong: { value: c.value, made: Math.abs(c.value - fromOf(p)), ...(slip ? { slip } : {}) },
        };
      }
    }
  }
  if (s.phase === 'go' || s.phase === 'clunk') {
    const left = s.phaseLeft - 1;
    if (left > 0) return { ...s, phaseLeft: left };
    if (s.phase === 'clunk') return { ...s, phase: 'play', phaseLeft: 0, hooked: null };
    const core = advancePuzzle(s.core);
    if (core.done) return { ...s, core, phase: 'done' };
    return newPuzzle({ ...s, core });
  }
  return s;
}

export const trainRules: StageRules<TrainState, TrainAction> = {
  id: 'train',
  init: (seed, level, opts) => initTrain(seed, level, opts),
  step: stepTrain,
  isDone: (s) => s.phase === 'done',
  summary: (s) => roundSummary(s.core),
};

export const TRAIN_PHASES_INITIAL: TrainPhase = 'play';
export const TRAIN_PHASES: PhaseTable<TrainPhase> = {
  play: {
    input: true,
    timed: false,
    to: ['go', 'clunk'],
    note: 'hook the car whose number keeps the equal jumps into the gap',
  },
  go: { input: false, timed: true, to: ['play', 'done'], note: 'right: the train toots and rolls away' },
  clunk: {
    input: false,
    timed: true,
    to: ['play'],
    note: 'wrong: the car clunks back to the siding, the sentence shows the jump it needs',
  },
  done: { input: false, timed: false, to: [], note: 'round over' },
};
