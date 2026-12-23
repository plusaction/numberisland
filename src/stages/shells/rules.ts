/**
 * 🐚 조개 가족 — pure rules (V3 5.2): one fact, one family. The shell shows a fact (8 + 5 = 13) and an empty
 * sentence (□ − □ = □). The child puts the pearls 13, 8, 5 into it, first pearl first — 13 − 5 = 8 — and then
 * makes the other one, 13 − 8 = 5. Every other fact is a take-away and the family is two additions.
 * On a roll a look-alike pearl lies among them, so the sentence has to be true, not just full.
 *   • a sentence that is not true: the shell spits the pearls back ("퉤"), try again (P2, no timer),
 *   • the same sentence twice is true, so it is never a miss: "이미 만든 식이야!" and the pearls roll back.
 * A pearl can be taken back at any time.
 */

import { BALANCE } from '../../domain/balance';
import { termRank } from '../../domain/curriculum/curriculum';
import { tagMistake } from '../../domain/edu/distractors';
import { type FamilyKind, familyQuestion } from '../../domain/edu/family';
import { CARRY_AFTER_STREAK } from '../../domain/edu/steps';
import type { MisconceptionTag, Op, Question, SkillId } from '../../domain/edu/types';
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

export const SHELLS_SKILLS: readonly SkillId[] = ['RELATION'];

export const SLOTS = 3;
/** The first sentence goes up on the shell (~1.3 s). */
export const FIRST_TICKS = 80;
/** The family is whole: the shell claps (~2.6 s). */
export const FAMILY_TICKS = 155;
/** Not true: "퉤", the pearls fly back (~1.8 s). */
export const SPIT_TICKS = 110;
/** The same sentence again: the pearls roll back (~1.2 s). */
export const TWICE_TICKS = 70;

/** What the child makes in each puzzle of a round. */
export const PLAN: readonly FamilyKind[] = ['sub', 'sub', 'add', 'sub', 'sub', 'add', 'sub', 'add'];

export interface ShellsPuzzle {
  /** The fact shown: a ± b = c, exactly as written. */
  fact: { a: number; op: Op; b: number; c: number };
  /** The sign of the sentences to make. */
  op: Op;
  pearls: number[];
}

export type ShellsPhase = 'play' | 'first' | 'family' | 'spit' | 'twice' | 'done';

export interface ShellsState {
  core: RoundCore;
  puzzle: ShellsPuzzle | null;
  phase: ShellsPhase;
  phaseLeft: number;
  /** Pearl ids in the sentence, left to right. */
  placed: number[];
  /** The true sentences made so far (numbers, left to right). */
  made: [number, number, number][];
  /** Families finished without a single miss. */
  families: number;
  lastWrong: { value: number; tag?: MisconceptionTag } | null;
}

export type ShellsAction = { t: 'pearl'; id: number } | { t: 'undo' } | { t: 'hint' } | { t: 'retry' };

const holds = ([x, y, z]: readonly number[], op: Op) =>
  x !== undefined && y !== undefined && z !== undefined && (op === '+' ? x + y === z : x - y === z);

/** The two sentences of the family, in the order the fact suggests them. */
export function familyOf(p: ShellsPuzzle): [number, number, number][] {
  const { a, b, c } = p.fact;
  if (p.op === '-')
    return [
      [c, b, a],
      [c, a, b],
    ];
  // a − b = c → c + b = a and b + c = a
  return [
    [c, b, a],
    [b, c, a],
  ];
}

/** The pearls: the fact's three numbers and, on a roll, one that nearly fits. */
export function pearlsFor(q: Question, extra: boolean, rng: Rng): number[] {
  const [a = 0, b = 0] = q.given?.operands ?? [];
  const c = q.given?.answer ?? 0;
  const nums = [a, b, c];
  if (extra) {
    const top = Math.max(...nums);
    const near = rng
      .shuffle([a + 1, b + 1, a - 1, b - 1, c + 1, c - 1, ...(top >= 20 ? [a + 10, b + 10, c - 10] : [])])
      .filter((v) => v >= 1 && v <= (top <= 9 ? 9 : Math.min(99, top + 10)) && !nums.includes(v));
    // the look-alike may never make a third true sentence with two of the others
    const ok = near.find((v) =>
      nums.every((x) => nums.every((y) => x === y || (x + y !== v && x + v !== y && y + v !== x))),
    );
    if (ok !== undefined) nums.push(ok);
  }
  return rng.shuffle(nums);
}

const planned =
  (core: RoundCore, kind?: FamilyKind) =>
  (rng: Rng, avoid: readonly string[]): Question | null => {
    const want = kind ?? (PLAN[core.index % PLAN.length] as FamilyKind);
    // a relation (2-1) and carrying (2-1) at once is too much for the grade-1 terms at ③
    const late = core.step === 3 && core.term !== undefined && termRank(core.term) < termRank('2-1');
    const carry =
      !late &&
      core.missRun < BALANCE.adapt.gentleAfterMisses &&
      core.streak >= CARRY_AFTER_STREAK &&
      rng.chance(0.6);
    const step = core.step || 1;
    return (
      familyQuestion(want, step, carry, rng, avoid) ??
      familyQuestion(want, step, !carry, rng, avoid) ??
      familyQuestion('sub', step, false, rng, avoid)
    );
  };

function deal(s: ShellsState, core0: RoundCore): ShellsState {
  const q = core0.asked?.question;
  const given = q?.given;
  if (!q || !given) return { ...s, core: core0 };
  const r = withRng(core0, (rng) => pearlsFor(q, core0.streak >= CARRY_AFTER_STREAK, rng));
  const [a = 0, b = 0] = given.operands;
  const op = given.ops[0] ?? '+';
  return {
    ...s,
    core: r.core,
    puzzle: { fact: { a, op, b, c: given.answer }, op: op === '+' ? '-' : '+', pearls: r.value },
    phase: 'play',
    phaseLeft: 0,
    placed: [],
    made: [],
    lastWrong: null,
  };
}

export function initShells(
  seed: number | string,
  level: Parameters<typeof initRound>[2],
  opts: RoundOptions = {},
): ShellsState {
  const core = initRound('shells', seed, level, opts);
  const s: ShellsState = {
    core,
    puzzle: null,
    phase: 'play',
    phaseLeft: 0,
    placed: [],
    made: [],
    families: 0,
    lastWrong: null,
  };
  return deal(s, nextStageQuestion(core, SHELLS_SKILLS, undefined, planned(core)));
}

/** Name the slip: the parts and the whole swapped, or a number that is nearly right. */
function slipOf(p: ShellsPuzzle, said: readonly number[]): MisconceptionTag | undefined {
  const [x = 0, y = 0, z = 0] = said;
  const whole = Math.max(p.fact.a, p.fact.c);
  // 5 − 13 = 8 swaps a part with the whole: no slip of columns, so it gets no (wrong) name
  if (p.op === '-' && x < y) return undefined;
  if (p.op === '+' && (x === whole || y === whole)) return 'OP_CONFUSED';
  return tagMistake(z, p.op === '+' ? x + y : x - y);
}

function check(s: ShellsState, p: ShellsPuzzle): ShellsState {
  const said = s.placed.map((id) => p.pearls[id] as number) as [number, number, number];
  if (!holds(said, p.op)) {
    const tag = slipOf(p, said);
    return {
      ...s,
      // the sentence has no single answer to write in the notebook: kept without a number
      core: recordAttempt(s.core, false, null, tag),
      phase: 'spit',
      phaseLeft: SPIT_TICKS,
      lastWrong: { value: said[2], ...(tag ? { tag } : {}) },
    };
  }
  if (s.made.some((m) => m.join() === said.join())) return { ...s, phase: 'twice', phaseLeft: TWICE_TICKS };
  const made = [...s.made, said];
  if (made.length < 2) return { ...s, made, phase: 'first', phaseLeft: FIRST_TICKS };
  const clean = s.core.puzzleWrong === 0;
  return {
    ...s,
    made,
    families: s.families + (clean ? 1 : 0),
    core: finaleBonus(recordAttempt(s.core, true, s.core.asked?.question.answer ?? null)),
    phase: 'family',
    phaseLeft: FAMILY_TICKS,
  };
}

export function stepShells(state: ShellsState, input: InputFrame<ShellsAction>): ShellsState {
  if (state.phase === 'done') return state;
  let s: ShellsState = { ...state, core: { ...state.core, tick: state.core.tick + 1 } };
  for (const a of input.actions) {
    const p = s.puzzle;
    if (!p || s.phase !== 'play') break;
    if (a.t === 'hint') s = { ...s, core: takeHint(s.core) };
    else if (a.t === 'retry' && s.core.puzzleHints >= 4) {
      const make = planned(s.core, p.op === '-' ? 'sub' : 'add');
      s = deal(s, sameKindQuestion(s.core, undefined, false, make));
    } else if (a.t === 'undo') s = { ...s, placed: s.placed.slice(0, -1) };
    else if (a.t === 'pearl' && p.pearls[a.id] !== undefined) {
      // a pearl already in the sentence comes back out (and what stands after it moves up)
      if (s.placed.includes(a.id)) s = { ...s, placed: s.placed.filter((x) => x !== a.id) };
      else s = { ...s, placed: [...s.placed, a.id] };
      if (s.placed.length === SLOTS) s = check(s, p);
    }
  }
  if (!SHELLS_PHASES[s.phase].timed) return s;
  const left = s.phaseLeft - 1;
  if (left > 0) return { ...s, phaseLeft: left };
  if (s.phase !== 'family') return { ...s, phase: 'play', phaseLeft: 0, placed: [], lastWrong: null };
  const core = advancePuzzle(s.core);
  if (core.done) return { ...s, core, phase: 'done' };
  return deal(s, nextStageQuestion(core, SHELLS_SKILLS, undefined, planned(core)));
}

/** What to press next: the pearls of a sentence not made yet (stray pearls come out first). */
export function shellsPlan(s: ShellsState): ShellsAction[] {
  const p = s.puzzle;
  if (!p || s.phase !== 'play') return [];
  const left = familyOf(p).filter((f) => !s.made.some((m) => m.join() === f.join()));
  const start = s.placed.map((id) => p.pearls[id]);
  // go on with the sentence already begun, if one of the family starts like that
  const want = left.find((f) => start.every((v, i) => v === f[i]));
  if (!want) return s.placed.map(() => ({ t: 'undo' }));
  return want.slice(start.length).map((v) => ({ t: 'pearl', id: p.pearls.indexOf(v) }));
}

/** Solver (G1): every ordered choice of three pearls that makes a true sentence. */
export function solveShells(p: ShellsPuzzle): number[][] {
  const out: number[][] = [];
  const ids = p.pearls.map((_, i) => i);
  for (const i of ids)
    for (const j of ids)
      for (const k of ids)
        if (
          i !== j &&
          j !== k &&
          i !== k &&
          holds(
            [i, j, k].map((x) => p.pearls[x] as number),
            p.op,
          )
        )
          out.push([i, j, k]);
  return out;
}

export const shellsRules: StageRules<ShellsState, ShellsAction> = {
  id: 'shells',
  init: (seed, level, opts) => initShells(seed, level, opts),
  step: stepShells,
  isDone: (s) => s.phase === 'done',
  summary: (s) => ({ ...roundSummary(s.core), stats: { families: s.families } }),
};

export const SHELLS_PHASES_INITIAL: ShellsPhase = 'play';
export const SHELLS_PHASES: PhaseTable<ShellsPhase> = {
  play: {
    input: true,
    timed: false,
    to: ['first', 'family', 'spit', 'twice'],
    note: 'pearls into the sentence, first pearl first; the third one checks it',
  },
  first: { input: false, timed: true, to: ['play'], note: 'one true sentence: it goes up on the shell' },
  family: { input: false, timed: true, to: ['play', 'done'], note: 'both sentences: the family is whole' },
  spit: { input: false, timed: true, to: ['play'], note: 'not true: the shell spits the pearls back' },
  twice: { input: false, timed: true, to: ['play'], note: 'the same sentence again: never a miss' },
  done: { input: false, timed: false, to: [], note: 'round over' },
};
