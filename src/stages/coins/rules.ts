/**
 * 💰 동전 시장 — pure rules (V2 7.4, + / − with coins). A market stall: a sum to pay, or money taken out.
 * "🍭 245원 + 🍪 130원 = ?" → put coins on the tray (1000 · 100 · 10 · 1) until it holds the total, then
 * "냈어요!". For "164 − 59" the tray starts as the purse (164) and 59 is taken out; for "245 + ? = 400" the
 * tray is what is still missing. (Not a real change sum: the numbers come from the island's number step.)
 * Ten coins of one kind are swapped by the shopkeeper for one coin of the next (받아올림), and taking a coin
 * that is not there breaks a bigger one into ten (받아내림) — the tray always shows the number in coins.
 * A wrong tray: the shopkeeper counts it out loud ("어? 365원이네!") and hands it back — nothing is lost (P2).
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

export const COINS_SKILLS: readonly SkillId[] = [
  'ADD_NOCARRY',
  'ADD_CARRY',
  'SUB_NOBORROW',
  'SUB_BORROW',
  'MISSING_TERM',
];

/** Key ids: COIN_ID + index into `coinKeys(p)` (put one in / take one out per coin). */
export const COIN_ID = 500;
export const PAY_ID = 599;
export const TOP_VALUE = 9999;
/** Right tray: the shopkeeper wraps the sweets, coins ring into the till (~2.5 s). */
export const PAID_TICKS = 150;
/** Wrong tray: counted out loud, handed back (~2 s). */
export const OOPS_TICKS = 120;

export interface CoinPuzzle {
  a: number;
  b: number;
  op: '+' | '-';
  /** What the tray must hold. */
  target: number;
  /** "a ± b = ?" (pay the total / give the change) or "a + ? = c" (what is missing). */
  kind: 'total' | 'change' | 'missing';
  /** Coins on offer, biggest first (100·10·1 or 1000·100·10·1). */
  coins: number[];
}

export interface CoinKey {
  id: number;
  coin: number;
  /** +1: put one on the tray; −1: take one off. */
  dir: 1 | -1;
}

export type CoinsPhase = 'play' | 'paid' | 'oops' | 'done';

export interface CoinsState {
  core: RoundCore;
  puzzle: CoinPuzzle | null;
  /** Coins on the tray per kind, same order as `puzzle.coins` (always 0..9 each: swaps keep it so). */
  tray: number[];
  /** Coin swaps this puzzle (ten small → one big, or one big → ten small), for the scene's little show. */
  swaps: number;
  /** Trays paid with a swap (the child saw ten become one): for the result badge. */
  traded: number;
  phase: CoinsPhase;
  phaseLeft: number;
  lastWrong: { value: number; made: number; slip?: MisconceptionTag } | null;
}

export type CoinsAction = { t: 'coin'; id: number } | { t: 'pay' } | { t: 'hint' } | { t: 'retry' };

/** Only the coins the numbers need: 5 − 1 is paid with tens and ones, 245 + 130 with hundreds too. */
export const coinsFor = (max: number): number[] =>
  max >= 1000 ? [1000, 100, 10, 1] : max >= 100 ? [100, 10, 1] : [10, 1];

/** Put-in keys biggest first, then take-out keys biggest first. */
export function coinKeys(p: Pick<CoinPuzzle, 'coins'>): CoinKey[] {
  return [
    ...p.coins.map((coin) => ({ coin, dir: 1 as const })),
    ...p.coins.map((coin) => ({ coin, dir: -1 as const })),
  ].map((k, i) => ({ ...k, id: COIN_ID + i }));
}

export const trayValue = (p: Pick<CoinPuzzle, 'coins'>, tray: readonly number[]) =>
  p.coins.reduce((sum, c, i) => sum + c * (tray[i] ?? 0), 0);

/** The tray for a value, in the fewest coins (each kind 0..9, the biggest coin takes the rest). */
export function trayOf(p: Pick<CoinPuzzle, 'coins'>, value: number): number[] {
  let left = Math.max(0, Math.min(TOP_VALUE, value));
  return p.coins.map((c, i) => {
    const n = i === 0 ? Math.floor(left / c) : Math.floor(left / c) % 10;
    left -= n * c;
    return n;
  });
}

/** Coins as a market needs: a two-number + / − inside 0..9999, the tray at most 9 of each kind. */
export function preferCoins(q: Question): boolean {
  if (q.operands.length !== 2) return false;
  if (q.form !== 'EXPR' && q.form !== 'MISSING') return false;
  if (q.form === 'MISSING' && q.missingIndex !== 1 && q.missingIndex !== -1) return false;
  if (q.ops[0] !== '+' && q.ops[0] !== '-') return false;
  const [a = 0, b = 0] = q.operands;
  return a > 0 && b > 0 && q.answer > 0 && q.answer <= TOP_VALUE && q.result <= TOP_VALUE;
}

export function puzzleFromQuestion(q: Question): CoinPuzzle {
  const [a = 0, b = 1] = q.operands;
  const op = q.ops[0] === '-' ? '-' : '+';
  const missing = q.form === 'MISSING' && q.missingIndex === 1;
  const kind = missing ? 'missing' : op === '-' ? 'change' : 'total';
  return { a, b, op, target: q.answer, kind, coins: coinsFor(Math.max(a, b, q.result, q.answer)) };
}

/**
 * What is on the tray when the puzzle starts: the first price already paid in coins for a total ("245 and
 * then 130 more" — adding the second number makes ten coins swap, the carry seen), the purse for a take-away
 * (taking 59 out of 164 breaks a big coin, the borrow seen), and an empty tray for "what is missing".
 */
export const startTray = (p: CoinPuzzle): number[] =>
  p.kind === 'missing' ? p.coins.map(() => 0) : trayOf(p, p.a);

function newPuzzle(s: CoinsState, core: RoundCore): CoinsState {
  const q = core.asked?.question;
  if (!q) return { ...s, core };
  const puzzle = puzzleFromQuestion(q);
  return {
    ...s,
    core,
    puzzle,
    tray: startTray(puzzle),
    swaps: 0,
    phase: 'play',
    phaseLeft: 0,
    lastWrong: null,
  };
}

export function initCoins(
  seed: number | string,
  level: Parameters<typeof initRound>[2],
  opts: RoundOptions = {},
): CoinsState {
  const s: CoinsState = {
    core: initRound('coins', seed, level, opts),
    puzzle: null,
    tray: [],
    swaps: 0,
    traded: 0,
    phase: 'play',
    phaseLeft: 0,
    lastWrong: null,
  };
  return newPuzzle(s, nextStageQuestion(s.core, COINS_SKILLS, preferCoins));
}

/**
 * One coin in or out, with the swaps: a tenth coin of a kind becomes one of the next kind up; taking a coin
 * that is not there breaks one of the next kind up into ten. Nothing below 0 or above 9999.
 */
export function moveCoin(
  p: CoinPuzzle,
  tray: readonly number[],
  key: CoinKey,
): { tray: number[]; swaps: number } {
  const value = trayValue(p, tray) + key.coin * key.dir;
  if (value < 0 || value > TOP_VALUE) return { tray: [...tray], swaps: 0 };
  const next = trayOf(p, value);
  // a swap happened when any kind changed other than the one pressed
  const i = p.coins.indexOf(key.coin);
  const swaps = next.some((n, k) => k !== i && n !== tray[k]) ? 1 : 0;
  return { tray: next, swaps };
}

/** The keys that build the target from the current tray (fewest presses: put in / take out by kind), then pay. */
export function payPlan(p: CoinPuzzle, tray: readonly number[]): CoinsAction[] {
  const keysList = coinKeys(p);
  const out: CoinsAction[] = [];
  let diff = p.target - trayValue(p, tray);
  for (const c of p.coins) {
    const n = Math.trunc(Math.abs(diff) / c);
    const key = keysList.find((k) => k.coin === c && k.dir === (diff > 0 ? 1 : -1));
    if (key) for (let i = 0; i < n; i++) out.push({ t: 'coin', id: key.id });
    diff -= Math.sign(diff) * n * c;
  }
  out.push({ t: 'pay' });
  return out;
}

/** Solver from the starting tray (G1). */
export const solveCoins = (p: CoinPuzzle): CoinsAction[] => payPlan(p, startTray(p));

function pay(s: CoinsState): CoinsState {
  const p = s.puzzle;
  if (!p) return s;
  const v = trayValue(p, s.tray);
  if (v === p.target) {
    return {
      ...s,
      core: finaleBonus(recordAttempt(s.core, true, v)),
      traded: s.traded + (s.swaps > 0 ? 1 : 0),
      phase: 'paid',
      phaseLeft: PAID_TICKS,
    };
  }
  const slip = tagMistake(v, p.target, s.core.asked?.question);
  return {
    ...s,
    core: recordAttempt(s.core, false, v, slip),
    phase: 'oops',
    phaseLeft: OOPS_TICKS,
    lastWrong: { value: v, made: v, ...(slip ? { slip } : {}) },
  };
}

export function stepCoins(state: CoinsState, input: InputFrame<CoinsAction>): CoinsState {
  if (state.phase === 'done') return state;
  let s: CoinsState = { ...state, core: { ...state.core, tick: state.core.tick + 1 } };
  for (const a of input.actions) {
    const p = s.puzzle;
    if (s.phase !== 'play' || !p) continue;
    if (a.t === 'hint') s = { ...s, core: takeHint(s.core) };
    if (a.t === 'retry' && s.core.puzzleHints >= 4) s = newPuzzle(s, sameKindQuestion(s.core, preferCoins));
    if (a.t === 'pay') s = pay(s);
    if (a.t === 'coin') {
      const key = coinKeys(p).find((k) => k.id === a.id);
      if (!key) continue;
      const m = moveCoin(p, s.tray, key);
      s = { ...s, tray: m.tray, swaps: s.swaps + m.swaps };
    }
  }
  if (s.phase === 'paid' || s.phase === 'oops') {
    const left = s.phaseLeft - 1;
    if (left > 0) return { ...s, phaseLeft: left };
    if (s.phase === 'oops') return { ...s, phase: 'play', phaseLeft: 0 };
    const core = advancePuzzle(s.core);
    if (core.done) return { ...s, core, phase: 'done' };
    return newPuzzle(s, nextStageQuestion(core, COINS_SKILLS, preferCoins));
  }
  return s;
}

export const coinsRules: StageRules<CoinsState, CoinsAction> = {
  id: 'coins',
  init: (seed, level, opts) => initCoins(seed, level, opts),
  step: stepCoins,
  isDone: (s) => s.phase === 'done',
  summary: (s) => {
    const r = roundSummary(s.core);
    return {
      ...r,
      highlights: s.traded > 0 ? [...r.highlights, 'coinSwap'] : r.highlights,
      stats: { traded: s.traded },
    };
  },
};

export const COINS_PHASES_INITIAL: CoinsPhase = 'play';
export const COINS_PHASES: PhaseTable<CoinsPhase> = {
  play: { input: true, timed: false, to: ['paid', 'oops'], note: 'coins on the tray, then pay' },
  paid: { input: false, timed: true, to: ['play', 'done'], note: 'right tray: wrapped and rung up' },
  oops: { input: false, timed: true, to: ['play'], note: 'wrong tray: counted out, handed back' },
  done: { input: false, timed: false, to: [], note: 'round over' },
};
