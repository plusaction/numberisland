/**
 * 🤿 잠수함 깊이 — pure rules (V3 5.2): estimate first, then exact. "85 + 47 = ?" is the depth of a friend.
 * Three lamps carry round depths (100 · 130 · 160): the child picks the one the answer is close to and the
 * submarine dives there. Then −10 −1 +1 +10 bring it to the exact depth, and the light shows who lives there.
 *   • an estimate is never a miss: from a far lamp there are only more keys to press (계산 전에 어림해 보기),
 *   • the light on a wrong depth finds a silly fish that says hello; the submarine stays where it is (P2).
 * Step ④ asks for two-digit sums past 100 (91 + 41), then the ones that carry twice and their inverses
 * (85 + 47, 132 − 47).
 */

import { tagMistake } from '../../domain/edu/distractors';
import { CARRY_AFTER_STREAK, type NumberStep } from '../../domain/edu/steps';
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

export const SUBMARINE_SKILLS: readonly SkillId[] = [
  'ADD_NOCARRY',
  'ADD_CARRY',
  'SUB_NOBORROW',
  'SUB_BORROW',
];
const TWICE: readonly SkillId[] = ['ADD_CARRY', 'SUB_BORROW'];

/** Lamps are 0..2; the four keys KEY_ID + 0..3; the light has its own id. */
export const KEY_ID = 300;
export const LIGHT_ID = 399;
export const KEYS: readonly number[] = [-10, -1, 1, 10];

/** Down to the lamp (~1.3 s). */
export const DIVE_TICKS = 80;
/** The light finds the friend (~2.6 s). */
export const FOUND_TICKS = 155;
/** The light finds somebody else (~2.1 s). */
export const SILLY_TICKS = 125;

export interface SubPuzzle {
  a: number;
  op: '+' | '-';
  b: number;
  answer: number;
  /** The bottom of the sea in this puzzle. */
  floor: number;
  /** What the lamps are rounded to (5 for one-digit sums, else 10). */
  unit: number;
  lamps: number[];
}

export type SubPhase = 'pick' | 'dive' | 'play' | 'found' | 'silly' | 'done';

export interface SubState {
  core: RoundCore;
  puzzle: SubPuzzle | null;
  phase: SubPhase;
  phaseLeft: number;
  depth: number;
  /** The lamp the child chose. */
  lamp: number | null;
  /** Presses that would leave the sea (above 0 or below the bottom): the boat only bumps. */
  bumps: number;
  /** How often the first estimate was the close one. */
  close: number;
  lastWrong: { value: number; tag?: MisconceptionTag } | null;
}

export type SubAction =
  | { t: 'lamp'; id: number }
  | { t: 'press'; id: number }
  | { t: 'hint' }
  | { t: 'retry' };

export const floorFor = (step: NumberStep | 0): number => (step === 4 ? 200 : step === 1 ? 20 : 100);

/** Is this lamp the round number next to the answer? (Exactly one of the three is.) */
export const isClose = (p: SubPuzzle, lamp: number): boolean => Math.abs(lamp - p.answer) <= p.unit / 2;

/** Three round depths in order: the one the answer is close to and two that are clearly somewhere else. */
export function lampsFor(answer: number, unit: number, floor: number, rng: Rng): number[] {
  const near = Math.round(answer / unit) * unit;
  const far = [2, 3, 4, -2, -3, -4].map((k) => near + k * unit).filter((v) => v >= 0 && v <= floor);
  const below = rng.shuffle(far.filter((v) => v < near));
  const above = rng.shuffle(far.filter((v) => v > near));
  // where the close one stands (first, middle, last) is drawn first, so no place is the safe guess
  const two =
    rng
      .shuffle([above.slice(0, 2), [...below.slice(0, 1), ...above.slice(0, 1)], below.slice(0, 2)])
      .find((x) => x.length === 2) ?? far.slice(0, 2);
  return [near, ...two].sort((x, y) => x - y);
}

/** Two-digit sums past 100 that carry in both places, and their inverses. */
const carriesTwice = (q: Question): boolean => {
  const [a = 0, b = 0] = q.operands;
  if (q.ops[0] === '+') return a < 100 && b < 100 && (a % 10) + (b % 10) >= 10 && q.result >= 100;
  // not through an empty tens place (103 − 68)
  return a % 10 < b % 10 && a >= 110 && q.result < 100;
};

/** 91 + 41 = 132: two-digit numbers, only the tens carry. */
const passesHundred = (q: Question): boolean => {
  const [a = 0, b = 0] = q.operands;
  return q.ops[0] === '+' && a < 100 && b < 100 && (a % 10) + (b % 10) < 10 && q.result >= 100;
};

const wanted = (core: RoundCore) => {
  const deep = core.step === 4;
  // ④ starts with sums that pass 100 without a second carry (91 + 41); two carries once the child is on a
  // roll. Take-aways from past 100 are the inverse of those sums and come only then.
  const twice = deep && core.streak >= CARRY_AFTER_STREAK;
  const top = floorFor(core.step || 1);
  return {
    skills: deep ? TWICE : SUBMARINE_SKILLS,
    fits: (q: Question) =>
      q.operands.length === 2 &&
      Math.max(...q.operands, q.result) < top &&
      (!deep || (twice ? carriesTwice(q) : passesHundred(q))),
  };
};

function deal(s: SubState, core0: RoundCore): SubState {
  const q = core0.asked?.question;
  if (!q) return { ...s, core: core0 };
  const step = core0.step || 1;
  const floor = floorFor(step);
  const unit = step === 1 ? 5 : 10;
  const r = withRng(core0, (rng) => lampsFor(q.answer, unit, floor, rng));
  const [a = 0, b = 0] = q.operands;
  return {
    ...s,
    core: r.core,
    puzzle: { a, op: q.ops[0] === '-' ? '-' : '+', b, answer: q.answer, floor, unit, lamps: r.value },
    phase: 'pick',
    phaseLeft: 0,
    depth: 0,
    lamp: null,
    lastWrong: null,
  };
}

const ask = (s: SubState, core: RoundCore): SubState => {
  const w = wanted(core);
  return deal(s, nextStageQuestion(core, w.skills, w.fits));
};

export function initSubmarine(
  seed: number | string,
  level: Parameters<typeof initRound>[2],
  opts: RoundOptions = {},
): SubState {
  const core = initRound('submarine', seed, level, opts);
  const s: SubState = {
    core,
    puzzle: null,
    phase: 'pick',
    phaseLeft: 0,
    depth: 0,
    lamp: null,
    bumps: 0,
    close: 0,
    lastWrong: null,
  };
  return ask(s, core);
}

function shine(s: SubState, p: SubPuzzle): SubState {
  if (s.depth === p.answer)
    return {
      ...s,
      phase: 'found',
      phaseLeft: FOUND_TICKS,
      core: finaleBonus(recordAttempt(s.core, true, s.depth)),
    };
  const q = s.core.asked?.question;
  const tag = q?.choices.find((c) => c.value === s.depth)?.tag ?? tagMistake(s.depth, p.answer, q);
  return {
    ...s,
    core: recordAttempt(s.core, false, s.depth, tag),
    phase: 'silly',
    phaseLeft: SILLY_TICKS,
    lastWrong: { value: s.depth, ...(tag ? { tag } : {}) },
  };
}

export function stepSubmarine(state: SubState, input: InputFrame<SubAction>): SubState {
  if (state.phase === 'done') return state;
  let s: SubState = { ...state, core: { ...state.core, tick: state.core.tick + 1 } };
  for (const a of input.actions) {
    const p = s.puzzle;
    if (!p || !SUBMARINE_PHASES[s.phase].input) break;
    if (a.t === 'hint') s = { ...s, core: takeHint(s.core) };
    else if (a.t === 'retry' && s.core.puzzleHints >= 4) {
      const w = wanted(s.core);
      s = deal(s, sameKindQuestion(s.core, w.fits));
    } else if (a.t === 'lamp' && s.phase === 'pick') {
      const depth = p.lamps[a.id];
      if (depth === undefined) continue;
      const close = s.close + (isClose(p, depth) ? 1 : 0);
      s = { ...s, phase: 'dive', phaseLeft: DIVE_TICKS, lamp: a.id, depth, close };
    } else if (a.t === 'press' && s.phase === 'play') {
      if (a.id === LIGHT_ID) s = shine(s, p);
      else {
        const to = s.depth + (KEYS[a.id - KEY_ID] ?? 0);
        s = to >= 0 && to <= p.floor ? { ...s, depth: to } : { ...s, bumps: s.bumps + 1 };
      }
    }
  }
  if (!SUBMARINE_PHASES[s.phase].timed) return s;
  const left = s.phaseLeft - 1;
  if (left > 0) return { ...s, phaseLeft: left };
  if (s.phase !== 'found') return { ...s, phase: 'play', phaseLeft: 0, lastWrong: null };
  const core = advancePuzzle(s.core);
  if (core.done) return { ...s, core, phase: 'done' };
  return ask(s, core);
}

/** The keys from here to the answer, then the light. */
export function subPlan(s: SubState): SubAction[] {
  const p = s.puzzle;
  if (!p) return [];
  if (s.phase === 'pick') return [{ t: 'lamp', id: p.lamps.findIndex((l) => isClose(p, l)) }];
  if (s.phase !== 'play') return [];
  const out: SubAction[] = [];
  let at = s.depth;
  while (at !== p.answer) {
    const gap = p.answer - at;
    const ten = at + Math.sign(gap) * 10;
    const step = Math.sign(gap) * (Math.abs(gap) > 5 && ten >= 0 && ten <= p.floor ? 10 : 1);
    out.push({ t: 'press', id: KEY_ID + KEYS.indexOf(step) });
    at += step;
  }
  out.push({ t: 'press', id: LIGHT_ID });
  return out;
}

/** Solver (G1): the depth worked out place by place, without the question's stored answer. */
export function solveDepth(p: Pick<SubPuzzle, 'a' | 'op' | 'b'>): number {
  let [ones, rest] = [p.a % 10, p.a - (p.a % 10)];
  const [o, r] = [p.b % 10, p.b - (p.b % 10)];
  if (p.op === '+') {
    ones += o;
    rest += r;
    if (ones >= 10) [ones, rest] = [ones - 10, rest + 10];
  } else {
    if (ones < o) [ones, rest] = [ones + 10, rest - 10];
    ones -= o;
    rest -= r;
  }
  return rest + ones;
}

export const submarineRules: StageRules<SubState, SubAction> = {
  id: 'submarine',
  init: (seed, level, opts) => initSubmarine(seed, level, opts),
  step: stepSubmarine,
  isDone: (s) => s.phase === 'done',
  summary: (s) => ({ ...roundSummary(s.core), stats: { close: s.close } }),
};

export const SUBMARINE_PHASES_INITIAL: SubPhase = 'pick';
export const SUBMARINE_PHASES: PhaseTable<SubPhase> = {
  pick: {
    input: true,
    timed: false,
    to: ['dive'],
    note: 'which lamp is the answer close to? (never a miss)',
  },
  dive: { input: false, timed: true, to: ['play'], note: 'down to the lamp' },
  play: {
    input: true,
    timed: false,
    to: ['found', 'silly'],
    note: '−10 −1 +1 +10 to the exact depth, then light',
  },
  found: { input: false, timed: true, to: ['pick', 'done'], note: 'the friend of that depth' },
  silly: { input: false, timed: true, to: ['play'], note: 'somebody else says hello; the submarine stays' },
  done: { input: false, timed: false, to: [], note: 'round over' },
};
