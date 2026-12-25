/**
 * 🍎 과일 가게 10상자 — pure rules (D64): place value, carrying and borrowing with crates of ten.
 *  + : both orders' apples come onto the counter (crates stay crates, loose apples go to the tray). Ten or
 *      more loose apples? The child packs ten into a new crate ("딸깍!") — that is the carry.
 *  − : the shop has a apples; the customer wants b. Not enough loose apples for the ones? The child opens a
 *      crate (ten loose apples spill out) — that is the borrow. Then the customer takes b.
 * Finally the child picks the price tag with how many apples there are now (crates × 10 + loose). A wrong
 * tag gets a puzzled "음?" and the child picks again — nothing is lost (P2).
 */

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

export const FRUIT_SKILLS: readonly SkillId[] = ['ADD_NOCARRY', 'ADD_CARRY', 'SUB_NOBORROW', 'SUB_BORROW'];

export interface Tag {
  id: number;
  value: number;
}

export interface FruitPuzzle {
  a: number;
  b: number;
  op: '+' | '-';
  tags: Tag[];
}

export type FruitPhase = 'arrive' | 'pack' | 'packing' | 'give' | 'play' | 'sold' | 'oops' | 'done';

export interface FruitState {
  core: RoundCore;
  puzzle: FruitPuzzle | null;
  /** Full crates of ten and loose apples on the counter right now. */
  crates: number;
  loose: number;
  phase: FruitPhase;
  phaseLeft: number;
  picked: number | null;
  lastWrong: { value: number; tag?: MisconceptionTag } | null;
}

/** `pack` may carry the key's id (`PACK_ID`) so the tutorial hand knows where to point. */
export type FruitAction =
  | { t: 'pack'; id?: number }
  | { t: 'pick'; id: number }
  | { t: 'hint' }
  | { t: 'retry' };

/** The id of the "pack / open a crate" key in the scene (tags are 0..3). */
export const PACK_ID = 100;
/** The order's apples roll onto the counter (~0.8 s). */
export const ARRIVE_TICKS = 50;
export const PACK_TICKS = 70;
export const GIVE_TICKS = 80;
export const SOLD_TICKS = 140;
export const OOPS_TICKS = 110;

export const result = (p: Pick<FruitPuzzle, 'a' | 'b' | 'op'>) => (p.op === '+' ? p.a + p.b : p.a - p.b);
/** The counter after the order came in (+) or before the customer takes (−). */
export function startCounter(p: FruitPuzzle): { crates: number; loose: number } {
  if (p.op === '+')
    return { crates: Math.floor(p.a / 10) + Math.floor(p.b / 10), loose: (p.a % 10) + (p.b % 10) };
  return { crates: Math.floor(p.a / 10), loose: p.a % 10 };
}
/** Does this puzzle need a crate packed (+, ten or more loose) or opened (−, too few loose)? */
export function needsCrate(p: FruitPuzzle, crates: number, loose: number): boolean {
  if (p.op === '+') return loose >= 10;
  return loose < p.b % 10 && crates > 0;
}

export function solveFruit(p: FruitPuzzle): number[] {
  return p.tags.filter((t) => t.value === result(p)).map((t) => t.id);
}

/** A two-number + / − with real apples on both sides and an answer of at least one. */
export function preferFruit(q: Question): boolean {
  if (q.form !== 'EXPR' || q.operands.length !== 2) return false;
  const [a = 0, b = 0] = q.operands;
  return a > 0 && b > 0 && q.result >= 1 && q.result <= 99 && (q.ops[0] === '+' || q.ops[0] === '-');
}

/** Price tags: the answer, the "forgot the carried ten" / "did not borrow" slips, and near misses. */
export function puzzleFromQuestion(q: Question, rng: Rng): FruitPuzzle {
  const [a = 1, b = 1] = q.operands;
  const op = q.ops[0] === '-' ? '-' : '+';
  const r = op === '+' ? a + b : a - b;
  const count = bandOf(q.level) === 'A' ? 3 : 4;
  const values = [r];
  const fits = (v: number) => Number.isInteger(v) && v >= 1 && v <= 99 && !values.includes(v);
  // place-value slips first: forgot the packed crate / took the small ones from the big ones
  const slips: number[] = [];
  if (op === '+' && (a % 10) + (b % 10) >= 10) slips.push(r - 10);
  if (op === '-' && a % 10 < b % 10) slips.push(r + 10, Math.floor(r / 10) * 10 + (b % 10) - (a % 10));
  for (const c of q.choices) slips.push(c.value);
  for (const v of [...slips, ...rng.shuffle([r + 1, r - 1, r + 10, r - 10, r + 2])])
    if (values.length < count && fits(v)) values.push(v);
  for (let i = 0; values.length < count && i < 200; i++) {
    const v = rng.int(1, Math.max(10, r + 12));
    if (fits(v)) values.push(v);
  }
  const tags = rng.shuffle(values).map((value, id) => ({ id, value }));
  return { a, b, op, tags };
}

/** Start a puzzle's counter: the order's apples arrive first. */
function setUp(s: FruitState, p: FruitPuzzle): FruitState {
  const { crates, loose } = startCounter(p);
  return {
    ...s,
    puzzle: p,
    crates,
    loose,
    phase: 'arrive',
    phaseLeft: ARRIVE_TICKS,
    picked: null,
    lastWrong: null,
  };
}

/** After the apples arrived (or a crate was packed): what the child does next. */
function afterArrive(s: FruitState, p: FruitPuzzle): FruitState {
  if (needsCrate(p, s.crates, s.loose)) return { ...s, phase: 'pack', phaseLeft: 0 };
  if (p.op === '-') return { ...s, phase: 'give', phaseLeft: GIVE_TICKS };
  return { ...s, phase: 'play', phaseLeft: 0 };
}

function newPuzzle(s: FruitState): FruitState {
  let core = nextStageQuestion(s.core, FRUIT_SKILLS, preferFruit);
  const q = core.asked?.question;
  if (!q) return { ...s, core };
  const r = withRng(core, (rng) => puzzleFromQuestion(q, rng));
  core = r.core;
  return setUp({ ...s, core }, r.value);
}

export function initFruit(
  seed: number | string,
  level: Parameters<typeof initRound>[2],
  opts: RoundOptions = {},
): FruitState {
  return newPuzzle({
    core: initRound('fruit', seed, level, opts),
    puzzle: null,
    crates: 0,
    loose: 0,
    phase: 'arrive',
    phaseLeft: 0,
    picked: null,
    lastWrong: null,
  });
}

export function stepFruit(state: FruitState, input: InputFrame<FruitAction>): FruitState {
  if (state.phase === 'done') return state;
  let s: FruitState = { ...state, core: { ...state.core, tick: state.core.tick + 1 } };
  for (const a of input.actions) {
    const waiting = s.phase === 'pack' || s.phase === 'play';
    // the 💡 works from the moment the order is on the board, even while the apples are still arriving
    if (a.t === 'hint') s = { ...s, core: takeHint(s.core) };
    if (a.t === 'retry' && waiting && s.core.puzzleHints >= 4) {
      const core = sameKindQuestion(s.core, preferFruit);
      const q = core.asked?.question;
      if (q) {
        const r = withRng(core, (rng) => puzzleFromQuestion(q, rng));
        s = setUp({ ...s, core: r.core }, r.value);
      }
    }
    if (a.t === 'pack' && s.phase === 'pack') s = { ...s, phase: 'packing', phaseLeft: PACK_TICKS };
    if (a.t === 'pick' && s.phase === 'play' && s.puzzle) {
      const tag = s.puzzle.tags.find((t) => t.id === a.id);
      if (!tag) continue;
      if (tag.value === result(s.puzzle)) {
        s = {
          ...s,
          core: finaleBonus(recordAttempt(s.core, true, tag.value)),
          phase: 'sold',
          phaseLeft: SOLD_TICKS,
          picked: tag.id,
        };
      } else {
        const misc = s.core.asked?.question.misconceptionMap[tag.value];
        s = {
          ...s,
          core: recordAttempt(s.core, false, tag.value, misc),
          phase: 'oops',
          phaseLeft: OOPS_TICKS,
          picked: tag.id,
          lastWrong: misc ? { value: tag.value, tag: misc } : { value: tag.value },
        };
      }
    }
  }
  if (
    s.phase === 'arrive' ||
    s.phase === 'packing' ||
    s.phase === 'give' ||
    s.phase === 'sold' ||
    s.phase === 'oops'
  ) {
    const left = s.phaseLeft - 1;
    if (left > 0) return { ...s, phaseLeft: left };
    const p = s.puzzle;
    if (!p) return s;
    if (s.phase === 'arrive') return afterArrive(s, p);
    if (s.phase === 'packing') {
      if (p.op === '+') {
        const crates = s.crates + 1;
        const loose = s.loose - 10;
        return { ...s, crates, loose, phase: needsCrate(p, crates, loose) ? 'pack' : 'play', phaseLeft: 0 };
      }
      return { ...s, crates: s.crates - 1, loose: s.loose + 10, phase: 'give', phaseLeft: GIVE_TICKS };
    }
    if (s.phase === 'give') {
      return {
        ...s,
        crates: s.crates - Math.floor(p.b / 10),
        loose: s.loose - (p.b % 10),
        phase: 'play',
        phaseLeft: 0,
      };
    }
    if (s.phase === 'oops') return { ...s, phase: 'play', phaseLeft: 0, picked: null };
    const core = advancePuzzle(s.core);
    if (core.done) return { ...s, core, phase: 'done' };
    return newPuzzle({ ...s, core });
  }
  return s;
}

export const fruitRules: StageRules<FruitState, FruitAction> = {
  id: 'fruit',
  init: (seed, level, opts) => initFruit(seed, level, opts),
  step: stepFruit,
  isDone: (s) => s.phase === 'done',
  summary: (s) => roundSummary(s.core),
};

export const FRUIT_PHASES_INITIAL: FruitPhase = 'arrive';
export const FRUIT_PHASES: PhaseTable<FruitPhase> = {
  arrive: {
    input: false,
    timed: true,
    to: ['pack', 'give', 'play'],
    note: 'the order comes in: crates and loose apples onto the counter',
  },
  pack: {
    input: true,
    timed: false,
    to: ['packing', 'arrive'],
    note: 'pack ten loose apples into a crate (+) / open a crate (−)',
  },
  packing: {
    input: false,
    timed: true,
    to: ['pack', 'play', 'give'],
    note: 'ten apples hop into / out of a crate',
  },
  give: { input: false, timed: true, to: ['play'], note: 'the customer takes the apples they asked for' },
  play: {
    input: true,
    timed: false,
    to: ['sold', 'oops', 'arrive'],
    note: 'pick the price tag with how many apples there are',
  },
  sold: { input: false, timed: true, to: ['arrive', 'done'], note: 'right tag: ding, happy customer' },
  oops: { input: false, timed: true, to: ['play'], note: 'wrong tag: a puzzled "음?", pick again' },
  done: { input: false, timed: false, to: [], note: 'round over' },
};
