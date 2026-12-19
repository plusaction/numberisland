/**
 * 🚀 로켓 착륙 — pure rules (D76): counting back. The rocket hangs at a height (15) over a tower whose
 * landing pad sits at another height (7). Three cards (numbers only) say how far to come down; the child
 * picks the one that lands the rocket exactly on the pad (15 − ? = 7). The rocket then sinks down the
 * height scale mark by mark — counting back out loud with little "통" sounds — and settles on the pad.
 * A wrong card stops it in mid-air above or below the pad; it shows where it is (15 − 6 = 9), floats back
 * up and the child tries again. No timer, no countdown — it is a landing, not a launch (expectation ethics).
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

export const ROCKET_SKILLS: readonly SkillId[] = ['SUB_NOBORROW', 'SUB_BORROW'];

export interface RocketCard {
  id: number;
  value: number;
}

export interface RocketPuzzle {
  /** The rocket's height. */
  from: number;
  /** The landing pad's height. */
  pad: number;
  cards: RocketCard[];
}

export type RocketPhase = 'play' | 'land' | 'hover' | 'done';

export interface RocketState {
  core: RoundCore;
  puzzle: RocketPuzzle | null;
  phase: RocketPhase;
  phaseLeft: number;
  /** The card being flown (during land / hover). */
  picked: number | null;
  lastWrong: { value: number; made: number; slip?: MisconceptionTag } | null;
}

export type RocketAction = { t: 'card'; id: number } | { t: 'hint' } | { t: 'retry' };

/** Right: the rocket counts down the scale and lands (2.7 s). */
export const LAND_TICKS = 160;
/** Wrong: it stops in mid-air, shows where it is, floats back up (2.2 s). */
export const HOVER_TICKS = 130;

export const answerOf = (p: RocketPuzzle) => p.from - p.pad;
export const solveRocket = (p: RocketPuzzle) =>
  p.cards.filter((c) => c.value === answerOf(p)).map((c) => c.id);

export function preferRocket(q: Question): boolean {
  if (q.form !== 'EXPR' || q.operands.length !== 2 || q.ops[0] !== '-') return false;
  const [a = 0, b = 0] = q.operands;
  // at least 4 high: three different cards that never take the rocket below the ground
  return a >= 4 && b >= 1 && q.result >= 0;
}

/** Cards: the right drop plus look-alikes — one off, ten off, and the pad's own number (a common mix-up). */
export function rocketFromQuestion(q: Question, rng: Rng): RocketPuzzle {
  const [a = 0, b = 0] = q.operands;
  const ok = (v: number) => v >= 1 && v <= a && v !== b;
  const near = rng.shuffle([b + 1, b - 1, b + 10, b - 10, q.result, b + 2, b - 2]).filter(ok);
  const decoys = [...new Set(near)].slice(0, 2);
  for (let v = 1; decoys.length < 2 && v <= a; v++) if (!decoys.includes(v) && v !== b) decoys.push(v);
  const values = rng.shuffle([b, ...decoys]);
  return { from: a, pad: q.result, cards: values.map((value, id) => ({ id, value })) };
}

function newPuzzle(s: RocketState): RocketState {
  let core = nextStageQuestion(s.core, ROCKET_SKILLS, preferRocket);
  const q = core.asked?.question;
  if (!q) return { ...s, core };
  const r = withRng(core, (rng) => rocketFromQuestion(q, rng));
  core = r.core;
  return { ...s, core, puzzle: r.value, phase: 'play', phaseLeft: 0, picked: null, lastWrong: null };
}

export function initRocket(
  seed: number | string,
  level: Parameters<typeof initRound>[2],
  opts: RoundOptions = {},
): RocketState {
  return newPuzzle({
    core: initRound('rocket', seed, level, opts),
    puzzle: null,
    phase: 'play',
    phaseLeft: 0,
    picked: null,
    lastWrong: null,
  });
}

export function stepRocket(state: RocketState, input: InputFrame<RocketAction>): RocketState {
  if (state.phase === 'done') return state;
  let s: RocketState = { ...state, core: { ...state.core, tick: state.core.tick + 1 } };
  for (const a of input.actions) {
    if (s.phase !== 'play' || !s.puzzle) break;
    const p = s.puzzle;
    if (a.t === 'hint') s = { ...s, core: takeHint(s.core) };
    if (a.t === 'retry' && s.core.puzzleHints >= 4) {
      const core = sameKindQuestion(s.core, preferRocket);
      const q = core.asked?.question;
      if (q) {
        const r = withRng(core, (rng) => rocketFromQuestion(q, rng));
        s = { ...s, core: r.core, puzzle: r.value, picked: null, lastWrong: null };
      }
    }
    if (a.t === 'card') {
      const c = p.cards.find((x) => x.id === a.id);
      if (!c) continue;
      if (c.value === answerOf(p)) {
        s = {
          ...s,
          core: finaleBonus(recordAttempt(s.core, true, c.value)),
          phase: 'land',
          phaseLeft: LAND_TICKS,
          picked: c.id,
        };
      } else {
        const at = p.from - c.value;
        // V2 R3: name the slip (1 off, 10 off, digits swapped…) for the cue line and the grown-up report
        const slip = tagMistake(c.value, answerOf(p), s.core.asked?.question);
        s = {
          ...s,
          core: recordAttempt(s.core, false, c.value, slip),
          phase: 'hover',
          phaseLeft: HOVER_TICKS,
          picked: c.id,
          lastWrong: { value: c.value, made: at, ...(slip ? { slip } : {}) },
        };
      }
    }
  }
  if (s.phase === 'land' || s.phase === 'hover') {
    const left = s.phaseLeft - 1;
    if (left > 0) return { ...s, phaseLeft: left };
    if (s.phase === 'hover') return { ...s, phase: 'play', phaseLeft: 0, picked: null };
    const core = advancePuzzle(s.core);
    if (core.done) return { ...s, core, phase: 'done' };
    return newPuzzle({ ...s, core });
  }
  return s;
}

export const rocketRules: StageRules<RocketState, RocketAction> = {
  id: 'rocket',
  init: (seed, level, opts) => initRocket(seed, level, opts),
  step: stepRocket,
  isDone: (s) => s.phase === 'done',
  summary: (s) => roundSummary(s.core),
};

export const ROCKET_PHASES_INITIAL: RocketPhase = 'play';
export const ROCKET_PHASES: PhaseTable<RocketPhase> = {
  play: {
    input: true,
    timed: false,
    to: ['land', 'hover'],
    note: 'pick the card that brings the rocket down onto the pad',
  },
  land: {
    input: false,
    timed: true,
    to: ['play', 'done'],
    note: 'right: the rocket counts down the scale and lands',
  },
  hover: {
    input: false,
    timed: true,
    to: ['play'],
    note: 'wrong: it stops in mid-air, shows where it is, floats back up',
  },
  done: { input: false, timed: false, to: [], note: 'round over' },
};
