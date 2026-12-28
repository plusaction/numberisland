/**
 * 🚀 로켓 착륙 — pure rules (D76): counting back. The rocket hangs at a height (15) over a tower whose
 * landing pad sits at another height (7). Three cards (numbers only) say how far to come down; the child
 * picks the one that lands the rocket exactly on the pad (15 − ? = 7). The rocket then sinks down the
 * height scale mark by mark — counting back out loud with little "통" sounds — and settles on the pad.
 * A wrong card stops it in mid-air above or below the pad; it shows where it is (15 − 6 = 9), floats back
 * up and the child tries again. No timer, no countdown — it is a landing, not a launch (expectation ethics).
 */

import { BALANCE } from '../../domain/balance';
import { placeOf } from '../../domain/edu/arith';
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
import { halfWay, noteWay, pairsUp, splitJump } from '../_shared/ways';

/**
 * Two ways (v4.0): in many puzzles two smaller stops make the same drop, by way of ten where they can
 * (15 → 10 → 7 with 5 and 3). The rocket waits at the height between and the sentence grows: 15 − 5 − ? = 7.
 */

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

export type RocketPhase = 'play' | 'land' | 'part' | 'hover' | 'done';

export interface RocketState {
  core: RoundCore;
  puzzle: RocketPuzzle | null;
  phase: RocketPhase;
  phaseLeft: number;
  /** The height the rocket is at: the start, or the one between after half a way. */
  at: number;
  /** Stops of the half already flown. */
  used: number[];
  /** The card being flown (during land / hover). */
  picked: number | null;
  lastWrong: { value: number; made: number; slip?: MisconceptionTag } | null;
}

export type RocketAction = { t: 'card'; id: number } | { t: 'hint' } | { t: 'retry' };

/** Right: the rocket counts down the scale and lands (2.7 s). */
export const LAND_TICKS = 160;
/** Half a way: down to the height between, and it waits there (1.7 s). */
export const PART_TICKS = 100;
/** Wrong: it stops in mid-air, shows where it is, floats back up (2.2 s). */
export const HOVER_TICKS = 130;

export const answerOf = (p: RocketPuzzle) => p.from - p.pad;
export const solveRocket = (p: RocketPuzzle, at = p.from) =>
  p.cards.filter((c) => c.value === at - p.pad).map((c) => c.id);

/** The other way: two stops that make the drop together, the one that lands on a round number first. */
export function solveRocketTwo(p: RocketPuzzle): number[] {
  const halves = p.cards.filter((c) => halfWay(p.cards, [], answerOf(p), c));
  const round = halves.find((c) => (p.from - c.value) % 10 === 0) ?? halves[0];
  const rest = round && halves.find((c) => c.id !== round.id && c.value === answerOf(p) - round.value);
  return round && rest ? [round.id, rest.id] : [];
}

/** Stops the lever has now: not used up, and never below the ground. */
export const playable = (s: Pick<RocketState, 'puzzle' | 'at' | 'used'>): RocketCard[] =>
  s.puzzle?.cards.filter((c) => !s.used.includes(c.id) && c.value <= s.at) ?? [];

export function preferRocket(q: Question): boolean {
  if (q.form !== 'EXPR' || q.operands.length !== 2 || q.ops[0] !== '-') return false;
  const [a = 0, b = 0] = q.operands;
  // at least 4 high: three different cards that never take the rocket below the ground
  return a >= 4 && b >= 1 && q.result >= 0;
}

/** Cards: the right drop plus look-alikes — one off, ten off, and the pad's own number (a common mix-up). */
export function rocketFromQuestion(q: Question, rng: Rng): RocketPuzzle {
  const [a = 0, b = 0] = q.operands;
  const two = rng.chance(BALANCE.secondWayChance) ? splitJump(a, b, '-', rng) : null;
  const good = two ? [b, ...two] : [b];
  const ok = (v: number) => v >= 1 && v <= a && !good.includes(v) && !pairsUp(good, b, v);
  // hundreds stand beside hundreds: 800 − 600 with an 11 on the lever gives itself away
  const u = a % placeOf(b) === 0 || a >= 100 ? placeOf(b) : 1;
  const near = rng.shuffle([b + u, b - u, b + 10 * u, b - 10 * u, q.result, b + 2 * u, b - 2 * u]).filter(ok);
  // two look-alikes; beside a second way only one (the lever has four stops), one that still fits after a half
  const most = two ? 1 : 2;
  const y = two ? Math.min(...two) : 0;
  const late = two ? rng.shuffle([y + u, y - u, y + 2 * u]).filter((v) => v <= a - Math.max(...two)) : near;
  const decoys: number[] = [];
  for (const v of [
    ...late,
    ...near,
    ...Array.from({ length: 9 }, (_, i) => (i + 1) * u),
    ...Array.from({ length: Math.min(a, 30) }, (_, i) => i + 1),
  ])
    if (decoys.length < most && ok(v) && !decoys.includes(v) && !decoys.includes(b - v)) decoys.push(v);
  const values = rng.shuffle([...good, ...decoys]);
  return { from: a, pad: q.result, cards: values.map((value, id) => ({ id, value })) };
}

function newPuzzle(s: RocketState): RocketState {
  let core = nextStageQuestion(s.core, ROCKET_SKILLS, preferRocket);
  const q = core.asked?.question;
  if (!q) return { ...s, core };
  const r = withRng(core, (rng) => rocketFromQuestion(q, rng));
  core = r.core;
  return {
    ...s,
    core,
    puzzle: r.value,
    phase: 'play',
    phaseLeft: 0,
    at: r.value.from,
    used: [],
    picked: null,
    lastWrong: null,
  };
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
    at: 0,
    used: [],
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
        s = {
          ...s,
          core: r.core,
          puzzle: r.value,
          at: r.value.from,
          used: [],
          picked: null,
          lastWrong: null,
        };
      }
    }
    if (a.t === 'card') {
      const c = playable(s).find((x) => x.id === a.id);
      if (!c) continue;
      const gone = p.from - s.at;
      if (s.at - c.value === p.pad) {
        s = {
          ...s,
          core: finaleBonus(noteWay(recordAttempt(s.core, true, gone + c.value), s.used.length > 0)),
          phase: 'land',
          phaseLeft: LAND_TICKS,
          picked: c.id,
        };
      } else if (halfWay(p.cards, s.used, s.at - p.pad, c)) {
        s = { ...s, phase: 'part', phaseLeft: PART_TICKS, picked: c.id, lastWrong: null };
      } else {
        const at = s.at - c.value;
        // V2 R3: name the slip (1 off, 10 off, digits swapped…) for the cue line and the grown-up report
        // a short stop where two together also land is half a thought, not a slip with a name
        const half = c.value < s.at - p.pad && solveRocketTwo(p).length > 0;
        const slip = half ? undefined : tagMistake(gone + c.value, answerOf(p), s.core.asked?.question);
        s = {
          ...s,
          core: recordAttempt(s.core, false, gone + c.value, slip),
          phase: 'hover',
          phaseLeft: HOVER_TICKS,
          picked: c.id,
          lastWrong: { value: c.value, made: at, ...(slip ? { slip } : {}) },
        };
      }
    }
  }
  if (s.phase === 'land' || s.phase === 'part' || s.phase === 'hover') {
    const left = s.phaseLeft - 1;
    if (left > 0) return { ...s, phaseLeft: left };
    if (s.phase === 'part') {
      const c = s.puzzle?.cards.find((x) => x.id === s.picked);
      return {
        ...s,
        phase: 'play',
        phaseLeft: 0,
        at: s.at - (c?.value ?? 0),
        used: c ? [...s.used, c.id] : s.used,
        picked: null,
      };
    }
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
    to: ['land', 'part', 'hover'],
    note: 'pick the card that brings the rocket down onto the pad',
  },
  land: {
    input: false,
    timed: true,
    to: ['play', 'done'],
    note: 'right: the rocket counts down the scale and lands',
  },
  part: {
    input: false,
    timed: true,
    to: ['play'],
    note: 'half a way: the rocket waits at the height between, another stop closes it',
  },
  hover: {
    input: false,
    timed: true,
    to: ['play'],
    note: 'wrong: it stops in mid-air, shows where it is, floats back up',
  },
  done: { input: false, timed: false, to: [], note: 'round over' },
};
