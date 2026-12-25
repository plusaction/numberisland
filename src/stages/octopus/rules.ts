/**
 * 🐙 문어 계산대 — pure rules (V3 5.2): three numbers in one sum. Three baskets stand on the counter
 * (8 + 5 + 2). The child picks which two go together first, says what they make, then adds the last one.
 *   • only +: any two may go first — a pair that makes a round number (8 + 2) is the clever start and is praised,
 *     but every order works (two real ways to the same answer, G3),
 *   • with a take-away the sum goes from the left: the third basket will not come yet (a friendly "앞에서부터!",
 *     never a miss).
 * A wrong number: the octopus puffs ink and the same little sum waits again (P2, no timer). The pair can be put
 * back at any time.
 */

import { BALANCE } from '../../domain/balance';
import { tagMistake } from '../../domain/edu/distractors';
import { pairQuestion, roundPair, type ThreeKind, threeTermQuestion } from '../../domain/edu/three';
import type { MisconceptionTag, Op, Question, SkillId } from '../../domain/edu/types';
import type { PhaseTable } from '../../domain/fsm';
import type { Rng } from '../../domain/rng/rng';
import type { InputFrame, StageRules } from '../../domain/stage/types';
import { answerOptions } from '../_shared/options';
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

export const OCTOPUS_SKILLS: readonly SkillId[] = ['THREE_TERM'];

/** Answer plates: PLATE_ID + place in the row. */
export const PLATE_ID = 20;
export const PLATES = 3;
/** The two baskets slide together (~1 s). */
export const JOIN_TICKS = 60;
/** Right: the goods are wrapped and the octopus waves (~2.4 s). */
export const SOLD_TICKS = 145;
/** Wrong: a puff of ink, then the same sum again (~1.8 s). */
export const INK_TICKS = 110;

/** What each puzzle of a round is about: four round pairs, two plain sums, two with a take-away. */
export const PLAN: readonly ThreeKind[] = ['ten', 'plain', 'ten', 'minus', 'ten', 'plain', 'minus', 'ten'];

export interface OctopusPuzzle {
  operands: [number, number, number];
  ops: [Op, Op];
  answer: number;
}

/** The two-number sum on the counter right now, and its plates. */
export interface LittleSum {
  q: Question;
  plates: number[];
}

export type OctopusPhase = 'pick' | 'part' | 'join' | 'last' | 'sold' | 'ink' | 'done';

export interface OctopusState {
  core: RoundCore;
  puzzle: OctopusPuzzle | null;
  phase: OctopusPhase;
  phaseLeft: number;
  /** Baskets chosen to go first, in the order they were touched. */
  picked: number[];
  /** What the first two made (from `join` on). */
  made: number | null;
  sum: LittleSum | null;
  /** Plates of this little sum already tried and wrong. */
  tried: number[];
  /** Times the third basket was touched too early (a take-away goes from the left). */
  early: number;
  /** Puzzles started with the pair that makes a round number, finished right. */
  tens: number;
  lastWrong: { value: number; tag?: MisconceptionTag; back: 'part' | 'last' } | null;
}

export type OctopusAction =
  | { t: 'basket'; id: number }
  | { t: 'plate'; id: number }
  | { t: 'undo' }
  | { t: 'hint' }
  | { t: 'retry' };

export const fromTheLeft = (p: OctopusPuzzle) => p.ops.includes('-');

/** The baskets that may go first. */
export const openBaskets = (p: OctopusPuzzle): number[] => (fromTheLeft(p) ? [0, 1] : [0, 1, 2]);

/** The cleverest pair to start with: one that makes a round number, else the first two. */
export function bestPair(p: OctopusPuzzle): [number, number] {
  if (!fromTheLeft(p))
    for (const [i, j] of [
      [0, 1],
      [1, 2],
      [0, 2],
    ] as const)
      if (roundPair(p.operands[i], p.operands[j])) return [i, j];
  return [0, 1];
}

/** The two sums of a way through: first the pair, then what is left. */
export function sumsFor(p: OctopusPuzzle, pair: readonly [number, number]) {
  const [i, j] = pair[0] < pair[1] ? pair : [pair[1], pair[0]];
  const rest = [0, 1, 2].find((k) => k !== i && k !== j) as number;
  const x = p.operands[i] as number;
  const y = p.operands[j] as number;
  const op: Op = i === 0 && j === 1 ? p.ops[0] : '+';
  const made = op === '+' ? x + y : x - y;
  const lastOp: Op = rest === 2 ? p.ops[1] : '+';
  const z = p.operands[rest] as number;
  return { first: { x, op, y, made }, last: { x: made, op: lastOp, y: z, made: p.answer }, rest };
}

/** The question source: the round's plan, gentle until the child is on a roll (and after two misses). */
const planned =
  (core: RoundCore, kind?: ThreeKind) =>
  (rng: Rng, avoid: readonly string[]): Question | null => {
    const want = kind ?? (PLAN[core.index % PLAN.length] as ThreeKind);
    const gentle = core.missRun >= BALANCE.adapt.gentleAfterMisses || core.streak < 2;
    const step = core.step || 1;
    const ask = (k: ThreeKind) => threeTermQuestion({ kind: k, step, term: core.term, rng, avoid, gentle });
    return ask(want) ?? ask('plain') ?? ask('ten');
  };

const kindOf = (q: Question): ThreeKind => {
  if (q.ops.includes('-')) return 'minus';
  const [a = 0, b = 0, c = 0] = q.operands;
  return roundPair(a, b) || roundPair(b, c) || roundPair(a, c) ? 'ten' : 'plain';
};

function littleSum(s: OctopusState, x: number, op: Op, y: number): OctopusState {
  const r = withRng(s.core, (rng): LittleSum => {
    const q = pairQuestion(x, op, y, rng);
    return { q, plates: answerOptions(q, q.answer, rng, PLATES) };
  });
  return { ...s, core: r.core, sum: r.value, tried: [] };
}

function deal(s: OctopusState, core: RoundCore): OctopusState {
  const q = core.asked?.question;
  if (!q) return { ...s, core };
  return {
    ...s,
    core,
    puzzle: {
      operands: q.operands as [number, number, number],
      ops: q.ops as [Op, Op],
      answer: q.answer,
    },
    phase: 'pick',
    phaseLeft: 0,
    picked: [],
    made: null,
    sum: null,
    tried: [],
    early: 0,
    lastWrong: null,
  };
}

export function initOctopus(
  seed: number | string,
  level: Parameters<typeof initRound>[2],
  opts: RoundOptions = {},
): OctopusState {
  const core = initRound('octopus', seed, level, opts);
  const s: OctopusState = {
    core,
    puzzle: null,
    phase: 'pick',
    phaseLeft: 0,
    picked: [],
    made: null,
    sum: null,
    tried: [],
    early: 0,
    tens: 0,
    lastWrong: null,
  };
  return deal(s, nextStageQuestion(core, OCTOPUS_SKILLS, undefined, planned(core)));
}

function touchBasket(s: OctopusState, p: OctopusPuzzle, id: number): OctopusState {
  if (id < 0 || id > 2) return s;
  if (!openBaskets(p).includes(id)) return { ...s, early: s.early + 1 };
  if (s.picked.includes(id)) return { ...s, picked: s.picked.filter((x) => x !== id) };
  const picked = [...s.picked, id];
  if (picked.length < 2) return { ...s, picked };
  const { first } = sumsFor(p, [picked[0] as number, picked[1] as number]);
  return littleSum({ ...s, picked, phase: 'part' }, first.x, first.op, first.y);
}

function pickPlate(s: OctopusState, p: OctopusPuzzle, id: number): OctopusState {
  const sum = s.sum;
  const value = sum?.plates[id - PLATE_ID];
  if (!sum || value === undefined || s.tried.includes(value)) return s;
  const back = s.phase === 'last' ? 'last' : 'part';
  if (value !== sum.q.answer) {
    const tag = tagMistake(value, sum.q.answer, sum.q);
    return {
      ...s,
      // the notebook shows whole answers: a slip on the way there is kept without a number
      core: recordAttempt(s.core, false, back === 'last' ? value : null, tag),
      phase: 'ink',
      phaseLeft: INK_TICKS,
      tried: [...s.tried, value],
      lastWrong: { value, back, ...(tag ? { tag } : {}) },
    };
  }
  if (back === 'part') return { ...s, phase: 'join', phaseLeft: JOIN_TICKS, made: value, lastWrong: null };
  const [i = 0, j = 1] = s.picked;
  const clever = !fromTheLeft(p) && roundPair(p.operands[i] as number, p.operands[j] as number);
  return {
    ...s,
    core: finaleBonus(recordAttempt(s.core, true, value)),
    tens: s.tens + (clever ? 1 : 0),
    phase: 'sold',
    phaseLeft: SOLD_TICKS,
    lastWrong: null,
  };
}

export function stepOctopus(state: OctopusState, input: InputFrame<OctopusAction>): OctopusState {
  if (state.phase === 'done') return state;
  let s: OctopusState = { ...state, core: { ...state.core, tick: state.core.tick + 1 } };
  for (const a of input.actions) {
    const p = s.puzzle;
    if (!p || !OCTOPUS_PHASES[s.phase].input) break;
    if (a.t === 'hint') s = { ...s, core: takeHint(s.core) };
    else if (a.t === 'retry' && s.core.puzzleHints >= 4) {
      const old = s.core.asked?.question;
      const make = planned(s.core, old ? kindOf(old) : undefined);
      s = deal(s, sameKindQuestion(s.core, undefined, false, make));
    } else if (a.t === 'undo' && (s.phase === 'part' || s.picked.length > 0) && s.phase !== 'last')
      s = { ...s, phase: 'pick', picked: [], sum: null, tried: [] };
    else if (a.t === 'basket' && s.phase === 'pick') s = touchBasket(s, p, a.id);
    else if (a.t === 'plate' && s.phase !== 'pick') s = pickPlate(s, p, a.id);
  }
  if (!OCTOPUS_PHASES[s.phase].timed) return s;
  const left = s.phaseLeft - 1;
  if (left > 0) return { ...s, phaseLeft: left };
  const p = s.puzzle;
  if (s.phase === 'ink') return { ...s, phase: s.lastWrong?.back ?? 'part', phaseLeft: 0, lastWrong: null };
  if (s.phase === 'join' && p) {
    const { last } = sumsFor(p, [s.picked[0] ?? 0, s.picked[1] ?? 1]);
    return littleSum({ ...s, phase: 'last', phaseLeft: 0 }, last.x, last.op, last.y);
  }
  const core = advancePuzzle(s.core);
  if (core.done) return { ...s, core, phase: 'done' };
  return deal(s, nextStageQuestion(core, OCTOPUS_SKILLS, undefined, planned(core)));
}

/** What to press next, starting with `pair` (default: the clever one). */
export function octopusPlan(s: OctopusState, pair?: readonly [number, number]): OctopusAction[] {
  const p = s.puzzle;
  if (!p) return [];
  if (s.phase === 'pick') {
    const want = pair ?? bestPair(p);
    // a basket touched that is not part of the plan goes back first
    const stray = s.picked.filter((id) => !want.includes(id));
    return [...stray, ...want.filter((id) => !s.picked.includes(id))].map((id) => ({ t: 'basket', id }));
  }
  const at = s.sum ? s.sum.plates.indexOf(s.sum.q.answer) : -1;
  return at >= 0 && (s.phase === 'part' || s.phase === 'last') ? [{ t: 'plate', id: PLATE_ID + at }] : [];
}

/** Solver (G1): every order of the pair that reaches the answer. */
export function solveOctopus(p: OctopusPuzzle): [number, number][] {
  const open = openBaskets(p);
  const out: [number, number][] = [];
  for (const i of open)
    for (const j of open) {
      if (j <= i) continue;
      const { first, last } = sumsFor(p, [i, j]);
      const end = last.op === '+' ? first.made + last.y : first.made - last.y;
      if (first.made >= 0 && end === p.answer) out.push([i, j]);
    }
  return out;
}

export const octopusRules: StageRules<OctopusState, OctopusAction> = {
  id: 'octopus',
  init: (seed, level, opts) => initOctopus(seed, level, opts),
  step: stepOctopus,
  isDone: (s) => s.phase === 'done',
  summary: (s) => ({ ...roundSummary(s.core), stats: { tens: s.tens } }),
};

export const OCTOPUS_PHASES_INITIAL: OctopusPhase = 'pick';
export const OCTOPUS_PHASES: PhaseTable<OctopusPhase> = {
  pick: { input: true, timed: false, to: ['part'], note: 'choose the two baskets that go together first' },
  part: { input: true, timed: false, to: ['pick', 'join', 'ink'], note: 'what do the two make?' },
  join: { input: false, timed: true, to: ['last'], note: 'right: the two baskets slide together' },
  last: { input: true, timed: false, to: ['sold', 'ink', 'pick'], note: 'and with the last basket?' },
  sold: { input: false, timed: true, to: ['pick', 'done'], note: 'right: wrapped, the octopus waves' },
  ink: { input: false, timed: true, to: ['part', 'last'], note: 'wrong: a puff of ink, the same sum again' },
  done: { input: false, timed: false, to: [], note: 'round over' },
};
