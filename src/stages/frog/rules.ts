/**
 * 🐸 개구리 징검다리 — pure rules (D64). A frog sits on a numbered lily pad of a number line; a target pad
 * glows. The child picks one jump card (3, 5 … — just the number, D67) and the frog hops that many pads,
 * counting as it goes.
 * The sentence is always "start ± ? = target": the card is the missing part. A wrong card sends the frog to
 * another pad ("어? 10이네!"), it swims back and the child tries again — nothing is lost (P2).
 *
 * Two ways (v4.0): in many puzzles two smaller cards make the same jump, by way of ten where they can
 * (8 → 10 → 13 with 2 and 3). The frog waits on the pad between and the sentence grows: 8 + 2 + ? = 13.
 */

import { BALANCE } from '../../domain/balance';
import { levelSpec } from '../../domain/curriculum/curriculum';
import { tagMistake } from '../../domain/edu/distractors';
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
import { halfWay, noteWay, pairsUp, splitJump } from '../_shared/ways';

export const FROG_SKILLS: readonly SkillId[] = [
  'ADD_NOCARRY',
  'ADD_CARRY',
  'SUB_NOBORROW',
  'SUB_BORROW',
  'MISSING_TERM',
  'COMPOSE_10',
];

export interface JumpCard {
  id: number;
  /** How many pads the frog hops (always > 0; the direction is the puzzle's sign). */
  value: number;
  /** Colour slot 0..4 (the card also carries its own number, so colour is never the only cue). */
  color: number;
}

/**
 * What a jump card shows: only the number of pads (D67). Every card of a puzzle goes the same way and the
 * sentence above ("76 − ? = 64") already carries the + or −; a sign on the card as well confused children.
 */
export function frogCardText(value: number): string {
  return String(value);
}

export interface FrogPuzzle {
  start: number;
  target: number;
  op: '+' | '-';
  cards: JumpCard[];
  /** The asked question wanted the landing pad (a + b = ?) rather than the jump (a + ? = c). */
  asksLanding: boolean;
}

export type FrogPhase = 'play' | 'hop' | 'part' | 'oops' | 'done';

export interface FrogState {
  core: RoundCore;
  puzzle: FrogPuzzle | null;
  phase: FrogPhase;
  phaseLeft: number;
  /** The pad the frog sits on: the start, or the pad between after half a way. */
  at: number;
  /** Cards of the half already jumped (they are gone from the deck). */
  used: number[];
  /** The card the frog jumped with this time (shown in the sentence while it hops). */
  jumped: number | null;
  lastWrong: { value: number; made: number; slip?: MisconceptionTag } | null;
}

export type FrogAction = { t: 'jump'; id: number } | { t: 'hint' } | { t: 'retry' };

/** Right jump: hops + splash + praise (~2.7 s). */
export const HOP_TICKS = 160;
/** Half a way: hops to the pad between and stays there (~1.8 s). */
export const PART_TICKS = 110;
/** Wrong jump: hops to the other pad, a silly "어?", swims back (~2.7 s). */
export const OOPS_TICKS = 160;

export const landing = (p: Pick<FrogPuzzle, 'start' | 'op'>, jump: number) =>
  p.op === '+' ? p.start + jump : p.start - jump;

/** The card that lands on the target from where the frog sits. */
export function solveFrog(p: FrogPuzzle, at = p.start): number[] {
  return p.cards.filter((c) => landing({ ...p, start: at }, c.value) === p.target).map((c) => c.id);
}

/** The other way: two cards that make the jump together, in the order they were made for (ten first). */
export function solveFrogTwo(p: FrogPuzzle): number[] {
  const left = Math.abs(p.target - p.start);
  const halves = p.cards.filter((c) => halfWay(p.cards, [], left, c));
  const round = halves.find((c) => landing(p, c.value) % 10 === 0) ?? halves[0];
  const rest = round && halves.find((c) => c.id !== round.id && c.value === left - round.value);
  return round && rest ? [round.id, rest.id] : [];
}

/** Cards the frog can jump with now: not used up, and a pad lies there. */
export const playable = (s: Pick<FrogState, 'puzzle' | 'at' | 'used'>): JumpCard[] => {
  const p = s.puzzle;
  if (!p) return [];
  if (s.used.length === 0) return p.cards;
  const pads = padValues(p);
  return p.cards.filter(
    (c) => !s.used.includes(c.id) && pads.includes(landing({ ...p, start: s.at }, c.value)),
  );
};

/** Dense line (every number gets a pad) up to this many pads; longer lines keep tens + the pads in play. */
const DENSE_MAX = 17;

/** The pads to show for a puzzle: every number near the play, or (long lines) tens and the pads in play. */
export function padValues(p: FrogPuzzle): number[] {
  const spots = [p.start, p.target, ...p.cards.map((c) => landing(p, c.value))];
  // …and where a look-alike would take the frog from the pad between
  const two = solveFrogTwo(p).map((id) => p.cards.find((c) => c.id === id)?.value ?? 0);
  if (two.length)
    for (const c of p.cards)
      if (!two.includes(c.value) && c.value !== Math.abs(p.target - p.start))
        for (const v of two) {
          const at = landing({ ...p, start: landing(p, v) }, c.value);
          if (at >= 0 && at <= 99) spots.push(at);
        }
  const lo = Math.max(0, Math.min(...spots) - 1);
  const hi = Math.max(...spots) + 1;
  if (hi - lo + 1 <= DENSE_MAX) return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  const set = new Set(spots);
  for (let t = Math.ceil(lo / 10) * 10; t <= hi; t += 10) set.add(t);
  return [...set].sort((a, b) => a - b);
}

/** Frog needs a real hop and a pad to land on: a two-number + / − with the start known. */
export function preferFrog(q: Question): boolean {
  if (q.operands.length !== 2) return false;
  if (q.form !== 'EXPR' && q.form !== 'MISSING') return false;
  if (q.form === 'MISSING' && q.missingIndex !== 1 && q.missingIndex !== -1) return false;
  const [a = 0, b = 0] = q.operands;
  return a > 0 && b > 0 && q.result >= 0 && q.result <= 99 && (q.ops[0] === '+' || q.ops[0] === '-');
}

/** Puzzle from a question: start = first number, jump = second, target = the result. */
export function puzzleFromQuestion(q: Question, rng: Rng): FrogPuzzle {
  const [a = 0, b = 1] = q.operands;
  const op = q.ops[0] === '-' ? '-' : '+';
  const target = op === '+' ? a + b : a - b;
  const two = rng.chance(BALANCE.secondWayChance) ? splitJump(a, b, op, rng) : null;
  // two look-alikes beside the two ways, at most five cards: six ran off a phone's screen
  const count = two ? 5 : bandOf(q.level) === 'A' ? 3 : 4;
  const max = Math.max(levelSpec(q.level).max, target, a);
  const values = two ? [b, ...two] : [b];
  const fits = (v: number) => {
    const at = op === '+' ? a + v : a - v;
    return (
      Number.isInteger(v) && v > 0 && at >= 0 && at <= max && !values.includes(v) && !pairsUp(values, b, v)
    );
  };
  // near misses first: one off (counted the start pad), two off, ten off (place slip)
  const cands = rng.shuffle([b + 1, b - 1, b + 2, b - 2, b + 10, b - 10]);
  // …and one beside the smaller half, so the second jump is a choice too
  const y = two ? Math.min(...two) : 0;
  const late = rng.shuffle([y + 1, y - 1, y + 2]).find((v) => two && fits(v));
  if (late) values.push(late);
  for (const v of cands) if (values.length < count && fits(v)) values.push(v);
  for (let i = 0; values.length < count && i < 200; i++) {
    const v = rng.int(1, Math.max(3, b + 5));
    if (fits(v)) values.push(v);
  }
  const cards = rng.shuffle(values).map((value, id) => ({ id, value, color: id % 5 }));
  const asksLanding = !(q.form === 'MISSING' && q.missingIndex === 1);
  return { start: a, target, op, cards, asksLanding };
}

function newPuzzle(s: FrogState): FrogState {
  let core = nextStageQuestion(s.core, FROG_SKILLS, preferFrog);
  const q = core.asked?.question;
  if (!q) return { ...s, core };
  const r = withRng(core, (rng) => puzzleFromQuestion(q, rng));
  core = r.core;
  return {
    ...s,
    core,
    puzzle: r.value,
    phase: 'play',
    phaseLeft: 0,
    at: r.value.start,
    used: [],
    jumped: null,
    lastWrong: null,
  };
}

export function initFrog(
  seed: number | string,
  level: Parameters<typeof initRound>[2],
  opts: RoundOptions = {},
): FrogState {
  return newPuzzle({
    core: initRound('frog', seed, level, opts),
    puzzle: null,
    phase: 'play',
    phaseLeft: 0,
    at: 0,
    used: [],
    jumped: null,
    lastWrong: null,
  });
}

export function stepFrog(state: FrogState, input: InputFrame<FrogAction>): FrogState {
  if (state.phase === 'done') return state;
  let s: FrogState = { ...state, core: { ...state.core, tick: state.core.tick + 1 } };
  for (const a of input.actions) {
    if (a.t === 'hint') s = { ...s, core: takeHint(s.core) }; // 💡 answers in every phase, not only 'play'
    if (a.t === 'retry' && s.phase === 'play' && s.core.puzzleHints >= 4) {
      const core = sameKindQuestion(s.core, preferFrog);
      const q = core.asked?.question;
      if (q) {
        const r = withRng(core, (rng) => puzzleFromQuestion(q, rng));
        s = {
          ...s,
          core: r.core,
          puzzle: r.value,
          at: r.value.start,
          used: [],
          jumped: null,
          lastWrong: null,
        };
      }
    }
    if (a.t === 'jump' && s.phase === 'play' && s.puzzle) {
      const p = s.puzzle;
      const card = playable(s).find((c) => c.id === a.id);
      if (!card) continue;
      const at = landing({ ...p, start: s.at }, card.value);
      // the child's answer: the landing pad for "a + b = ?", the jump for "a + ? = c"
      const given = p.asksLanding ? at : Math.abs(at - p.start);
      if (at === p.target) {
        s = {
          ...s,
          core: finaleBonus(noteWay(recordAttempt(s.core, true, given), s.used.length > 0)),
          phase: 'hop',
          phaseLeft: HOP_TICKS,
          jumped: card.id,
        };
      } else if (halfWay(p.cards, s.used, Math.abs(p.target - s.at), card)) {
        s = { ...s, phase: 'part', phaseLeft: PART_TICKS, jumped: card.id, lastWrong: null };
      } else {
        // V2 R3: name the slip (1 off, 10 off, digits swapped…) for the cue line and the grown-up report
        // a short jump where two together also land is half a thought, not a slip with a name
        const half = card.value < Math.abs(p.target - s.at) && solveFrogTwo(p).length > 0;
        const slip = half ? undefined : tagMistake(at, p.target, s.core.asked?.question);
        s = {
          ...s,
          core: recordAttempt(s.core, false, given, slip),
          phase: 'oops',
          phaseLeft: OOPS_TICKS,
          jumped: card.id,
          lastWrong: { value: card.value, made: at, ...(slip ? { slip } : {}) },
        };
      }
    }
  }
  if (s.phase === 'hop' || s.phase === 'part' || s.phase === 'oops') {
    const left = s.phaseLeft - 1;
    if (left > 0) return { ...s, phaseLeft: left };
    if (s.phase === 'part') {
      const c = s.puzzle?.cards.find((x) => x.id === s.jumped);
      const at = s.puzzle && c ? landing({ ...s.puzzle, start: s.at }, c.value) : s.at;
      return { ...s, phase: 'play', phaseLeft: 0, at, used: c ? [...s.used, c.id] : s.used, jumped: null };
    }
    if (s.phase === 'oops') return { ...s, phase: 'play', phaseLeft: 0, jumped: null };
    const core = advancePuzzle(s.core);
    if (core.done) return { ...s, core, phase: 'done' };
    return newPuzzle({ ...s, core });
  }
  return s;
}

export const frogRules: StageRules<FrogState, FrogAction> = {
  id: 'frog',
  init: (seed, level, opts) => initFrog(seed, level, opts),
  step: stepFrog,
  isDone: (s) => s.phase === 'done',
  summary: (s) => roundSummary(s.core),
};

export const FROG_PHASES_INITIAL: FrogPhase = 'play';
export const FROG_PHASES: PhaseTable<FrogPhase> = {
  play: {
    input: true,
    timed: false,
    to: ['hop', 'part', 'oops'],
    note: 'pick the jump card that lands on the target pad',
  },
  hop: { input: false, timed: true, to: ['play', 'done'], note: 'right card: the frog hops there, counting' },
  part: {
    input: false,
    timed: true,
    to: ['play'],
    note: 'half a way: the frog waits on the pad between, another card closes it',
  },
  oops: { input: false, timed: true, to: ['play'], note: 'wrong card: lands on another pad, swims back' },
  done: { input: false, timed: false, to: [], note: 'round over' },
};
