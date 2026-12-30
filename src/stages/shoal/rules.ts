/**
 * 🐠 물고기 떼 길 — pure rules (V3 5.2): a story, its sentence, its answer. A shoal comes, leaves or meets
 * another one and the story is read aloud (three short lines). Three coral gates carry sentences: the child
 * opens the one that tells the story. Then the gates carry numbers: the right one is the way home.
 * A wrong gate: the shoal swims in, gets lost and comes back (P2, no timer); that gate stays shut.
 */

import { BALANCE } from '../../domain/balance';
import { CARRY_AFTER_STREAK, STEP_SOURCES } from '../../domain/edu/steps';
import {
  type Sentence,
  type StoryKind,
  sentencesFor,
  sentenceValue,
  storyOp,
  storyQuestion,
  withTurned,
} from '../../domain/edu/story';
import type { MisconceptionTag, Question, SkillId } from '../../domain/edu/types';
import { aimsAt } from '../../domain/edu/weakness';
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
  sourcesForTerm,
  takeHint,
  weakTurn,
  withRng,
} from '../_shared/round';
import { threeChoices } from '../_shared/three-choices';
import { noteWay } from '../_shared/ways';

export const SHOAL_SKILLS: readonly SkillId[] = ['WORD'];

/** The right sentence: the shoals do what the story tells (~1.5 s). */
export const TOLD_TICKS = 90;
/** Home through the right gate (~2.6 s). */
export const HOME_TICKS = 155;
/** Lost and back again (~2.2 s). */
export const LOST_TICKS = 130;

/** The stories of a round: every kind twice. The two turns for the child's own slip (3rd, 6th) are one + and one −. */
export const PLAN: readonly StoryKind[] = [
  'join',
  'leave',
  'whole',
  'more',
  'join',
  'leave',
  'whole',
  'more',
];

export interface ShoalPuzzle {
  kind: StoryKind;
  a: number;
  b: number;
  answer: number;
  sentences: Sentence[];
  /** The numbers on the gates once the sentence is found. */
  answers: { value: number; tag?: MisconceptionTag }[];
}

export type ShoalPhase = 'pick' | 'told' | 'last' | 'home' | 'lost' | 'done';

export interface ShoalState {
  core: RoundCore;
  puzzle: ShoalPuzzle | null;
  phase: ShoalPhase;
  phaseLeft: number;
  /** The sentence is found: the gates carry numbers now. */
  found: boolean;
  /** …and it was the turned-round one (5 + 8): the goal line keeps the child's own. */
  turned: boolean;
  /** Gates (0..2) that led nowhere in this half; they stay shut. */
  tried: number[];
  /** The gate the shoal swims through right now. */
  gate: number | null;
  /** Stories finished without a miss. */
  stories: number;
  lastWrong: { value: number; tag?: MisconceptionTag } | null;
}

export type ShoalAction = { t: 'gate'; id: number } | { t: 'hint' } | { t: 'retry' };

export const isRight = (p: ShoalPuzzle, found: boolean, id: number): boolean => {
  if (found) return p.answers[id]?.value === p.answer;
  const s = p.sentences[id];
  return !!s && s.op === storyOp(p.kind) && ((s.a === p.a && s.b === p.b) || isTurned(p, s));
};

/** The same numbers the other way round: 5 + 8 for a story of 8 and 5. */
export const isTurned = (p: ShoalPuzzle, s: Sentence | undefined): boolean =>
  !!s && s.op === '+' && storyOp(p.kind) === '+' && p.a !== p.b && s.a === p.b && s.b === p.a;

const planned =
  (core: RoundCore, kind?: StoryKind) =>
  (rng: Rng, avoid: readonly string[]): Question | null => {
    const want = kind ?? kindAt(core.index);
    const step = core.step || 1;
    // the slip of these days: the same story, with a sum it could come up in (v4.0)
    const weak = weakTurn(core);
    if (weak && weak.op === storyOp(want))
      for (let i = 0; i < 24; i++) {
        const src = step >= 4 ? sourcesForTerm(STEP_SOURCES[step], core.term) : STEP_SOURCES[step];
        const over = weak.tag === 'CARRY_FORGOTTEN' || weak.tag === 'BORROW_REVERSED';
        const q = storyQuestion(want, over ? src.carry : src.easy, step, rng, avoid);
        if (q && aimsAt(q, weak)) return q;
      }
    const src = step >= 4 ? sourcesForTerm(STEP_SOURCES[step], core.term) : STEP_SOURCES[step];
    const carry =
      core.missRun < BALANCE.adapt.gentleAfterMisses && core.streak >= CARRY_AFTER_STREAK && rng.chance(0.6);
    const [one, two] = carry ? [src.carry, src.easy] : [src.easy, src.carry];
    return storyQuestion(want, one, step, rng, avoid) ?? storyQuestion(want, two, step, rng, avoid);
  };

export const kindAt = (index: number): StoryKind => PLAN[index % PLAN.length] as StoryKind;

function deal(s: ShoalState, core0: RoundCore): ShoalState {
  const q = core0.asked?.question;
  if (!q) return { ...s, core: core0 };
  const r = withRng(core0, (rng) => {
    const three = sentencesFor(q, rng);
    return rng.chance(BALANCE.secondWayChance) ? withTurned(q, three) : three;
  });
  const [a = 0, b = 0] = q.operands;
  return {
    ...s,
    core: r.core,
    puzzle: {
      kind: kindAt(core0.index),
      a,
      b,
      answer: q.answer,
      sentences: r.value,
      answers: threeChoices(q).map((c) => ({ value: c.value, ...(c.tag ? { tag: c.tag } : {}) })),
    },
    phase: 'pick',
    phaseLeft: 0,
    found: false,
    turned: false,
    tried: [],
    gate: null,
    lastWrong: null,
  };
}

export function initShoal(
  seed: number | string,
  level: Parameters<typeof initRound>[2],
  opts: RoundOptions = {},
): ShoalState {
  const core = initRound('shoal', seed, level, opts);
  const s: ShoalState = {
    core,
    puzzle: null,
    phase: 'pick',
    phaseLeft: 0,
    found: false,
    turned: false,
    tried: [],
    gate: null,
    stories: 0,
    lastWrong: null,
  };
  return deal(s, nextStageQuestion(core, SHOAL_SKILLS, undefined, planned(core)));
}

function open(s: ShoalState, p: ShoalPuzzle, id: number): ShoalState {
  if (isRight(p, s.found, id)) {
    if (!s.found)
      return {
        ...s,
        phase: 'told',
        phaseLeft: TOLD_TICKS,
        gate: id,
        turned: isTurned(p, p.sentences[id]),
        lastWrong: null,
      };
    const clean = s.core.puzzleWrong === 0;
    return {
      ...s,
      phase: 'home',
      phaseLeft: HOME_TICKS,
      gate: id,
      stories: s.stories + (clean ? 1 : 0),
      core: finaleBonus(noteWay(recordAttempt(s.core, true, p.answer), s.turned)),
    };
  }
  const picked = s.found ? p.answers[id] : undefined;
  const said = p.sentences[id] as Sentence;
  const value = picked ? picked.value : sentenceValue(said);
  const tag = picked ? picked.tag : said.op !== storyOp(p.kind) ? 'OP_CONFUSED' : undefined;
  return {
    ...s,
    // a wrong sentence is no wrong number: the notebook keeps the slip, not a value
    core: recordAttempt(s.core, false, picked ? value : null, tag),
    phase: 'lost',
    phaseLeft: LOST_TICKS,
    gate: id,
    tried: [...s.tried, id],
    lastWrong: { value, ...(tag ? { tag } : {}) },
  };
}

export function stepShoal(state: ShoalState, input: InputFrame<ShoalAction>): ShoalState {
  if (state.phase === 'done') return state;
  let s: ShoalState = { ...state, core: { ...state.core, tick: state.core.tick + 1 } };
  for (const a of input.actions) {
    const p = s.puzzle;
    if (!p || !SHOAL_PHASES[s.phase].input) break;
    if (a.t === 'hint') s = { ...s, core: takeHint(s.core) };
    else if (a.t === 'retry' && s.core.puzzleHints >= 4)
      s = deal(s, sameKindQuestion(s.core, undefined, false, planned(s.core, p.kind)));
    else if (a.t === 'gate' && a.id >= 0 && a.id < gatesOf(s).length && !s.tried.includes(a.id))
      s = open(s, p, a.id);
  }
  if (!SHOAL_PHASES[s.phase].timed) return s;
  const left = s.phaseLeft - 1;
  if (left > 0) return { ...s, phaseLeft: left };
  if (s.phase === 'told') return { ...s, phase: 'last', phaseLeft: 0, found: true, tried: [], gate: null };
  if (s.phase === 'lost')
    return { ...s, phase: s.found ? 'last' : 'pick', phaseLeft: 0, gate: null, lastWrong: null };
  const core = advancePuzzle(s.core);
  if (core.done) return { ...s, core, phase: 'done' };
  return deal(s, nextStageQuestion(core, SHOAL_SKILLS, undefined, planned(core)));
}

/** What the gates carry now. */
export const gatesOf = (s: ShoalState): readonly unknown[] =>
  s.puzzle ? (s.found ? s.puzzle.answers : s.puzzle.sentences) : [];

/** Solver (G1): the gates that are right now; the story's own order comes before the turned-round one. */
export function solveShoal(s: ShoalState): number[] {
  const p = s.puzzle;
  if (!p) return [];
  const right = gatesOf(s).flatMap((_, i) => (isRight(p, s.found, i) ? [i] : []));
  const late = (i: number) => Number(!s.found && isTurned(p, p.sentences[i]));
  return right.sort((x, y) => late(x) - late(y));
}

export const shoalRules: StageRules<ShoalState, ShoalAction> = {
  id: 'shoal',
  init: (seed, level, opts) => initShoal(seed, level, opts),
  step: stepShoal,
  isDone: (s) => s.phase === 'done',
  summary: (s) => ({ ...roundSummary(s.core), stats: { stories: s.stories } }),
};

export const SHOAL_PHASES_INITIAL: ShoalPhase = 'pick';
export const SHOAL_PHASES: PhaseTable<ShoalPhase> = {
  pick: {
    input: true,
    timed: false,
    to: ['told', 'lost'],
    note: 'the story is read; which sentence tells it?',
  },
  told: { input: false, timed: true, to: ['last'], note: 'the right sentence: the shoals act it out' },
  last: {
    input: true,
    timed: false,
    to: ['home', 'lost'],
    note: 'the gates carry numbers: which is the answer?',
  },
  home: { input: false, timed: true, to: ['pick', 'done'], note: 'home through the right gate' },
  lost: { input: false, timed: true, to: ['pick', 'last'], note: 'a wrong gate: lost and back again' },
  done: { input: false, timed: false, to: [], note: 'round over' },
};
