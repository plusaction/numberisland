/**
 * 🏢 숫자 엘리베이터 — pure rules (V2 7.4, place value B1/C1). The lift stands on a floor (the first number);
 * the panel has a key per place: ▲1000 ▲100 ▲10 ▲1 and ▼ the same. The child rides to the right floor and
 * rings 🔔: "347 + 25 = ?" → ▲10 ▲10 ▲1×5 → floor 372 → 🔔. For "347 + ? = 372" the target floor is shown
 * and the answer is how far the lift went.
 * Ringing on a wrong floor opens the doors on a silly floor ("어? 352층이네!"); the lift stays there and the
 * child keeps riding — nothing is lost (P2). Using the big keys (no more presses than the digits of the
 * number to add) counts as a "neat ride" for the third map's mission.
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

export const ELEVATOR_SKILLS: readonly SkillId[] = [
  'ADD_NOCARRY',
  'ADD_CARRY',
  'SUB_NOBORROW',
  'SUB_BORROW',
  'MISSING_TERM',
];

/** Panel key ids: KEY_ID + index into `keys(p)`; the bell and "back to the start floor" have their own. */
export const KEY_ID = 300;
export const BELL_ID = 399;
export const BACK_ID = 398;
/** The highest floor (four-digit numbers). */
export const TOP_FLOOR = 9999;
/** Right floor: doors open, the parcel friend hops out, cheer (~2.5 s). */
export const ARRIVE_TICKS = 150;
/** Wrong floor: doors open on a silly floor, then close again (~2 s). */
export const OOPS_TICKS = 120;

export interface LiftPuzzle {
  start: number;
  op: '+' | '-';
  /** How far to ride (the second number). */
  amount: number;
  target: number;
  /** "a ± b = ?" (answer = the floor) or "a ± ? = c" (answer = how far, the target floor is shown). */
  asksFloor: boolean;
  /** The places on the panel, biggest first (10·1, 100·10·1 or 1000·100·10·1). */
  places: number[];
}

export interface LiftKey {
  id: number;
  /** +100, −10 … */
  step: number;
}

export type ElevatorPhase = 'play' | 'arrive' | 'oops' | 'done';

export interface ElevatorState {
  core: RoundCore;
  puzzle: LiftPuzzle | null;
  floor: number;
  /** Key presses on this puzzle (for the neat-ride count). */
  presses: number;
  /** Rides that used no more presses than the digits of the amount. */
  neat: number;
  phase: ElevatorPhase;
  phaseLeft: number;
  lastWrong: { value: number; made: number; slip?: MisconceptionTag } | null;
}

export type ElevatorAction = { t: 'press'; id: number } | { t: 'hint' } | { t: 'retry' };

/** ▲ keys biggest first, then ▼ keys biggest first. */
export function keys(p: Pick<LiftPuzzle, 'places'>): LiftKey[] {
  const up = p.places.map((v) => v);
  const down = p.places.map((v) => -v);
  return [...up, ...down].map((step, i) => ({ id: KEY_ID + i, step }));
}

/** The places a puzzle needs on its panel, from its biggest number. */
export function placesFor(max: number): number[] {
  if (max >= 1000) return [1000, 100, 10, 1];
  if (max >= 100) return [100, 10, 1];
  return [10, 1];
}

/** Sum of the digits: the presses of a plain ride (25 → ▲10 ▲10 ▲1×5 = 7). */
export const digitSum = (n: number) =>
  String(Math.abs(n))
    .split('')
    .reduce((a, d) => a + Number(d), 0);

/** Key presses from `floor` to `target` place by place (biggest place first), then the bell. */
export function ridePlan(p: LiftPuzzle, floor: number): number[] {
  const ks = keys(p);
  const out: number[] = [];
  let diff = p.target - floor;
  for (const place of p.places) {
    const n = Math.trunc(Math.abs(diff) / place);
    const key = ks.find((k) => k.step === (diff > 0 ? place : -place));
    if (key) for (let i = 0; i < n; i++) out.push(key.id);
    diff -= Math.sign(diff) * n * place;
  }
  out.push(BELL_ID);
  return out;
}

/** The lift rides a two-number + / − with a short enough ride (≤ 20 presses) inside 0..9999. */
export function preferElevator(q: Question): boolean {
  if (q.operands.length !== 2) return false;
  if (q.form !== 'EXPR' && q.form !== 'MISSING') return false;
  if (q.form === 'MISSING' && q.missingIndex !== 1 && q.missingIndex !== -1) return false;
  const [a = 0, b = 0] = q.operands;
  if (q.ops[0] !== '+' && q.ops[0] !== '-') return false;
  return a > 0 && b > 0 && q.result >= 0 && q.result <= TOP_FLOOR && digitSum(b) <= 20;
}

export function puzzleFromQuestion(q: Question): LiftPuzzle {
  const [a = 0, b = 1] = q.operands;
  const op = q.ops[0] === '-' ? '-' : '+';
  const target = op === '+' ? a + b : a - b;
  return {
    start: a,
    op,
    amount: b,
    target,
    asksFloor: !(q.form === 'MISSING' && q.missingIndex === 1),
    places: placesFor(Math.max(a, b, target)),
  };
}

function newPuzzle(s: ElevatorState, core: RoundCore): ElevatorState {
  const q = core.asked?.question;
  if (!q) return { ...s, core };
  const puzzle = puzzleFromQuestion(q);
  return {
    ...s,
    core,
    puzzle,
    floor: puzzle.start,
    presses: 0,
    phase: 'play',
    phaseLeft: 0,
    lastWrong: null,
  };
}

export function initElevator(
  seed: number | string,
  level: Parameters<typeof initRound>[2],
  opts: RoundOptions = {},
): ElevatorState {
  const s: ElevatorState = {
    core: initRound('elevator', seed, level, opts),
    puzzle: null,
    floor: 0,
    presses: 0,
    neat: 0,
    phase: 'play',
    phaseLeft: 0,
    lastWrong: null,
  };
  return newPuzzle(s, nextStageQuestion(s.core, ELEVATOR_SKILLS, preferElevator));
}

/** Solver: the first right ride from the start floor (G1). */
export function solveElevator(p: LiftPuzzle): number[] {
  return ridePlan(p, p.start);
}

function ring(s: ElevatorState): ElevatorState {
  const p = s.puzzle;
  if (!p) return s;
  const moved = Math.abs(s.floor - p.start);
  const given = p.asksFloor ? s.floor : moved;
  if (s.floor === p.target) {
    const neat = s.presses <= digitSum(p.amount) ? s.neat + 1 : s.neat;
    return {
      ...s,
      core: finaleBonus(recordAttempt(s.core, true, given)),
      neat,
      phase: 'arrive',
      phaseLeft: ARRIVE_TICKS,
    };
  }
  // V2 R3: name the slip (one off, ten off, a hundred off …) for the cue line and the grown-up report
  const slip = tagMistake(s.floor, p.target, s.core.asked?.question);
  return {
    ...s,
    core: recordAttempt(s.core, false, given, slip),
    phase: 'oops',
    phaseLeft: OOPS_TICKS,
    lastWrong: { value: given, made: s.floor, ...(slip ? { slip } : {}) },
  };
}

export function stepElevator(state: ElevatorState, input: InputFrame<ElevatorAction>): ElevatorState {
  if (state.phase === 'done') return state;
  let s: ElevatorState = { ...state, core: { ...state.core, tick: state.core.tick + 1 } };
  for (const a of input.actions) {
    if (s.phase !== 'play' || !s.puzzle) continue;
    if (a.t === 'hint') s = { ...s, core: takeHint(s.core) };
    if (a.t === 'retry' && s.core.puzzleHints >= 4) {
      const core = sameKindQuestion(s.core, preferElevator);
      s = newPuzzle({ ...s }, core);
    }
    if (a.t !== 'press') continue;
    if (a.id === BELL_ID) {
      s = ring(s);
      continue;
    }
    const p = s.puzzle;
    if (!p) continue;
    if (a.id === BACK_ID) {
      s = { ...s, floor: p.start, presses: 0 };
      continue;
    }
    const key = keys(p).find((k) => k.id === a.id);
    if (!key) continue;
    const to = s.floor + key.step;
    // the building has floors 0..9999: a key past the roof or below the ground does nothing
    if (to < 0 || to > TOP_FLOOR) continue;
    s = { ...s, floor: to, presses: s.presses + 1 };
  }
  if (s.phase === 'arrive' || s.phase === 'oops') {
    const left = s.phaseLeft - 1;
    if (left > 0) return { ...s, phaseLeft: left };
    if (s.phase === 'oops') return { ...s, phase: 'play', phaseLeft: 0 };
    const core = advancePuzzle(s.core);
    if (core.done) return { ...s, core, phase: 'done' };
    return newPuzzle(s, nextStageQuestion(core, ELEVATOR_SKILLS, preferElevator));
  }
  return s;
}

export const elevatorRules: StageRules<ElevatorState, ElevatorAction> = {
  id: 'elevator',
  init: (seed, level, opts) => initElevator(seed, level, opts),
  step: stepElevator,
  isDone: (s) => s.phase === 'done',
  summary: (s) => ({ ...roundSummary(s.core), stats: { fewest: s.neat } }),
};

/** The phases as a table (docs + tests hold the step function to it; see `domain/fsm.ts`). */
export const ELEVATOR_PHASES_INITIAL: ElevatorPhase = 'play';
export const ELEVATOR_PHASES: PhaseTable<ElevatorPhase> = {
  play: {
    input: true,
    timed: false,
    to: ['arrive', 'oops'],
    note: 'ride with the place keys, ring the bell',
  },
  arrive: {
    input: false,
    timed: true,
    to: ['play', 'done'],
    note: 'right floor: doors open, friend hops out',
  },
  oops: { input: false, timed: true, to: ['play'], note: 'wrong floor: a silly floor, the lift stays' },
  done: { input: false, timed: false, to: [], note: 'round over' },
};
