/**
 * 🦘 캥거루 뛰어 세기 — pure rules (V2 7.4, skip counting on an open number line). The kangaroo stands on
 * the first number; hop keys jump by 1 · 10 · 100 · 1000 forward or back, each hop drawn as an arc on the
 * line. "347 + 25 = ?" → hop +1 three times to 350 (a round number!), +10 twice, +1 twice → 372, then "여기!".
 * For "347 + ? = 372" the flag stands on 372 and the answer is how far the kangaroo hopped.
 * Every landing on a round number (a multiple of 10) on the way gets a little star and counts for the third
 * map's mission — the "make a ten first" strategy, never required. Stopping on a wrong spot: the kangaroo
 * looks at the number under its feet ("어? 362네!") and keeps standing there; nothing is lost (P2).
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

export const KANGAROO_SKILLS: readonly SkillId[] = [
  'ADD_NOCARRY',
  'ADD_CARRY',
  'SUB_NOBORROW',
  'SUB_BORROW',
  'MISSING_TERM',
];

/** Hop key ids: HOP_ID + index into `hopKeys(p)`. */
export const HOP_ID = 700;
/** The end of the line (four-digit numbers). */
export const LINE_END = 9999;
/** Right spot: the kangaroo cheers, the baby waves (~2.5 s). */
export const LAND_TICKS = 150;
/** Wrong spot: the kangaroo reads the number under its feet (~2 s). */
export const OOPS_TICKS = 120;
/** At most this many hops are drawn as arcs on one puzzle (older arcs fade out). */
export const MAX_TRAIL = 24;

export interface HopPuzzle {
  start: number;
  op: '+' | '-';
  /** How far to hop (the second number). */
  amount: number;
  target: number;
  /** "a ± b = ?" (answer = where the kangaroo lands) or "a ± ? = c" (answer = how far, the flag is shown). */
  asksSpot: boolean;
  /** Hop sizes on the keys, biggest first (10·1, 100·10·1 or 1000·100·10·1). */
  sizes: number[];
}

export interface HopKey {
  id: number;
  /** +100, −10 … */
  step: number;
}

export type KangarooPhase = 'play' | 'land' | 'oops' | 'done';

export interface KangarooState {
  core: RoundCore;
  puzzle: HopPuzzle | null;
  spot: number;
  /** The spots the kangaroo has landed on this puzzle, oldest first (start included), for the arcs. */
  trail: number[];
  /** Landings on a round number (a multiple of 10, not where it started) this round — never goes down. */
  rounds: number;
  phase: KangarooPhase;
  phaseLeft: number;
  lastWrong: { value: number; made: number; slip?: MisconceptionTag } | null;
}

export type KangarooAction = { t: 'hop'; id: number } | { t: 'stop' } | { t: 'hint' } | { t: 'retry' };

/** Forward keys biggest first, then back keys biggest first. */
export function hopKeys(p: Pick<HopPuzzle, 'sizes'>): HopKey[] {
  return [...p.sizes, ...p.sizes.map((v) => -v)].map((step, i) => ({ id: HOP_ID + i, step }));
}

export function sizesFor(max: number): number[] {
  if (max >= 1000) return [1000, 100, 10, 1];
  if (max >= 100) return [100, 10, 1];
  return [10, 1];
}

/** A round number to the kangaroo: a multiple of 10 (and not 0, the very start of the line). */
export const isRound = (n: number) => n !== 0 && n % 10 === 0;

/**
 * The hops from `spot` to the target, "make a ten first": when a small hop size can reach the next round
 * number of the size above without passing the target, hop there first (347 → 350), else the biggest hop that
 * fits. Never more hops than the plain biggest-first plan needs plus nine.
 */
export function hopPlan(p: HopPuzzle, spot: number): KangarooAction[] {
  const ks = hopKeys(p);
  const out: KangarooAction[] = [];
  const asc = [...p.sizes].reverse().slice(0, -1);
  let pos = spot;
  for (let guard = 0; guard < 200 && pos !== p.target; guard++) {
    const diff = p.target - pos;
    const dir = Math.sign(diff);
    let moved = false;
    for (const size of asc) {
      const unit = size * 10;
      if (pos % unit === 0) continue;
      const next = dir > 0 ? Math.ceil(pos / unit) * unit : Math.floor(pos / unit) * unit;
      const gap = Math.abs(next - pos);
      if (gap > Math.abs(diff) || gap % size !== 0 || gap / size > 9) continue;
      const key = ks.find((k) => k.step === dir * size);
      if (!key) continue;
      for (let i = 0; i < gap / size; i++) out.push({ t: 'hop', id: key.id });
      pos = next;
      moved = true;
      break;
    }
    if (moved) continue;
    const size = p.sizes.find((v) => v <= Math.abs(diff)) ?? 1;
    const key = ks.find((k) => k.step === dir * size);
    if (!key) break;
    out.push({ t: 'hop', id: key.id });
    pos += dir * size;
  }
  out.push({ t: 'stop' });
  return out;
}

/** The kangaroo hops a two-number + / − with a short enough way (≤ 24 hops) inside 0..9999. */
export function preferKangaroo(q: Question): boolean {
  if (q.operands.length !== 2) return false;
  if (q.form !== 'EXPR' && q.form !== 'MISSING') return false;
  if (q.form === 'MISSING' && q.missingIndex !== 1 && q.missingIndex !== -1) return false;
  if (q.ops[0] !== '+' && q.ops[0] !== '-') return false;
  const [a = 0, b = 0] = q.operands;
  if (!(a > 0 && b > 0 && q.result >= 0 && q.result <= LINE_END)) return false;
  const p = puzzleFromQuestion(q);
  return hopPlan(p, p.start).length - 1 <= MAX_TRAIL;
}

export function puzzleFromQuestion(q: Question): HopPuzzle {
  const [a = 0, b = 1] = q.operands;
  const op = q.ops[0] === '-' ? '-' : '+';
  const target = op === '+' ? a + b : a - b;
  return {
    start: a,
    op,
    amount: b,
    target,
    asksSpot: !(q.form === 'MISSING' && q.missingIndex === 1),
    sizes: sizesFor(Math.max(a, b, target)),
  };
}

function newPuzzle(s: KangarooState, core: RoundCore): KangarooState {
  const q = core.asked?.question;
  if (!q) return { ...s, core };
  const puzzle = puzzleFromQuestion(q);
  return {
    ...s,
    core,
    puzzle,
    spot: puzzle.start,
    trail: [puzzle.start],
    phase: 'play',
    phaseLeft: 0,
    lastWrong: null,
  };
}

export function initKangaroo(
  seed: number | string,
  level: Parameters<typeof initRound>[2],
  opts: RoundOptions = {},
): KangarooState {
  const s: KangarooState = {
    core: initRound('kangaroo', seed, level, opts),
    puzzle: null,
    spot: 0,
    trail: [],
    rounds: 0,
    phase: 'play',
    phaseLeft: 0,
    lastWrong: null,
  };
  return newPuzzle(s, nextStageQuestion(s.core, KANGAROO_SKILLS, preferKangaroo));
}

/** Solver: the first right way from the start (G1). */
export function solveKangaroo(p: HopPuzzle): KangarooAction[] {
  return hopPlan(p, p.start);
}

function stop(s: KangarooState): KangarooState {
  const p = s.puzzle;
  if (!p) return s;
  const given = p.asksSpot ? s.spot : Math.abs(s.spot - p.start);
  if (s.spot === p.target) {
    return {
      ...s,
      core: finaleBonus(recordAttempt(s.core, true, given)),
      phase: 'land',
      phaseLeft: LAND_TICKS,
    };
  }
  const slip = tagMistake(s.spot, p.target, s.core.asked?.question);
  return {
    ...s,
    core: recordAttempt(s.core, false, given, slip),
    phase: 'oops',
    phaseLeft: OOPS_TICKS,
    lastWrong: { value: given, made: s.spot, ...(slip ? { slip } : {}) },
  };
}

export function stepKangaroo(state: KangarooState, input: InputFrame<KangarooAction>): KangarooState {
  if (state.phase === 'done') return state;
  let s: KangarooState = { ...state, core: { ...state.core, tick: state.core.tick + 1 } };
  for (const a of input.actions) {
    const p = s.puzzle;
    if (s.phase !== 'play' || !p) continue;
    if (a.t === 'hint') s = { ...s, core: takeHint(s.core) };
    if (a.t === 'retry' && s.core.puzzleHints >= 4)
      s = newPuzzle(s, sameKindQuestion(s.core, preferKangaroo));
    if (a.t === 'stop') s = stop(s);
    if (a.t !== 'hop') continue;
    const key = hopKeys(p).find((k) => k.id === a.id);
    if (!key) continue;
    const to = s.spot + key.step;
    // the line runs 0..9999: a hop off either end does nothing
    if (to < 0 || to > LINE_END) continue;
    const trail = [...s.trail, to];
    s = {
      ...s,
      spot: to,
      trail: trail.length > MAX_TRAIL + 1 ? trail.slice(-MAX_TRAIL - 1) : trail,
      rounds: s.rounds + (isRound(to) ? 1 : 0),
    };
  }
  if (s.phase === 'land' || s.phase === 'oops') {
    const left = s.phaseLeft - 1;
    if (left > 0) return { ...s, phaseLeft: left };
    if (s.phase === 'oops') return { ...s, phase: 'play', phaseLeft: 0 };
    const core = advancePuzzle(s.core);
    if (core.done) return { ...s, core, phase: 'done' };
    return newPuzzle(s, nextStageQuestion(core, KANGAROO_SKILLS, preferKangaroo));
  }
  return s;
}

export const kangarooRules: StageRules<KangarooState, KangarooAction> = {
  id: 'kangaroo',
  init: (seed, level, opts) => initKangaroo(seed, level, opts),
  step: stepKangaroo,
  isDone: (s) => s.phase === 'done',
  summary: (s) => ({ ...roundSummary(s.core), stats: { rounds: s.rounds } }),
};

/** The phases as a table (docs + tests hold the step function to it; see `domain/fsm.ts`). */
export const KANGAROO_PHASES_INITIAL: KangarooPhase = 'play';
export const KANGAROO_PHASES: PhaseTable<KangarooPhase> = {
  play: { input: true, timed: false, to: ['land', 'oops'], note: 'hop along the line, then "여기!"' },
  land: { input: false, timed: true, to: ['play', 'done'], note: 'right spot: cheer, the baby waves' },
  oops: { input: false, timed: true, to: ['play'], note: 'wrong spot: reads the number, stays there' },
  done: { input: false, timed: false, to: [], note: 'round over' },
};
