/**
 * 🫧 비눗방울 공방 — pure rules (D72): comparing two sides. Two soap bubbles float up, each carrying a number
 * or a little sum (9 + 4 | 12). The child taps the bubble that holds MORE — or, when both hold the same, the
 * "twin" bubble in the middle. No > < = signs to decode: bigger is a tap on the bigger thing, same is the
 * twin. The right tap pops the bigger bubble into rainbow drops; a wrong one makes both bubbles show their
 * real values and wobble — then the child tries again, nothing is lost (P2). No timer (expectation ethics).
 */

import { isCarrySkill } from '../../domain/edu/steps';
import { carries } from '../../domain/edu/three';
import type { Question, SkillId } from '../../domain/edu/types';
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

export const BUBBLE_SKILLS: readonly SkillId[] = ['ADD_NOCARRY', 'ADD_CARRY', 'SUB_NOBORROW', 'SUB_BORROW'];

/** One side: a plain number (op null) or a two-number sum / difference. */
export interface Side {
  a: number;
  op: '+' | '-' | null;
  b: number;
}

export interface BubblePuzzle {
  /** Left bubble, right bubble. */
  sides: [Side, Side];
}

/** Tap ids: the left bubble, the right bubble, the twin bubble in the middle. */
export const LEFT = 0;
export const RIGHT = 1;
export const TWIN = 2;

export type BubblePhase = 'play' | 'pop' | 'wobble' | 'done';

export interface BubbleState {
  core: RoundCore;
  puzzle: BubblePuzzle | null;
  phase: BubblePhase;
  phaseLeft: number;
  /** The bubble tapped last (while it pops or wobbles). */
  picked: number | null;
  /** Twin puzzles answered right this round (a map mission). */
  twins: number;
  lastWrong: { value: number; made: number } | null;
}

export type BubbleAction = { t: 'pick'; id: number } | { t: 'hint' } | { t: 'retry' };

/** Pop: the bigger bubble bursts into rainbow drops (~2 s). */
export const POP_TICKS = 120;
/** Wobble: both bubbles show their values and wobble (~2.2 s). */
export const WOBBLE_TICKS = 130;
/** Every third puzzle (the 2nd, 5th, 8th …) is a twin: same value both sides — a fixed rule, never random. */
export const TWIN_EVERY = 3;

export const sideValue = (s: Side) => (s.op === '+' ? s.a + s.b : s.op === '-' ? s.a - s.b : s.a);
export const sideText = (s: Side) => (s.op === null ? `${s.a}` : `${s.a} ${s.op === '+' ? '+' : '−'} ${s.b}`);

/** The tap that is right for this puzzle. */
export function answerOf(p: BubblePuzzle): number {
  const l = sideValue(p.sides[0]);
  const r = sideValue(p.sides[1]);
  return l === r ? TWIN : l > r ? LEFT : RIGHT;
}

export function solveBubble(p: BubblePuzzle): number[] {
  return [answerOf(p)];
}

/** A plain two-number + / − (the left-hand sum of one bubble). */
export function preferBubble(q: Question): boolean {
  if (q.form !== 'EXPR' || q.operands.length !== 2) return false;
  const [a = 0, b = 0] = q.operands;
  return a > 0 && b > 0 && q.result >= 1 && q.result <= 99 && (q.ops[0] === '+' || q.ops[0] === '-');
}

/**
 * The other bubble. Small sums (≤ 18, step ①) face a plain number near the total; bigger ones face another
 * sum of the same shape whose total is near (23 + 5 | 30 − 3): the child compares by working both out, or
 * by reasoning ("23 + 5 and 30 − 3: 28 against 27"). `twin` makes the totals equal.
 */
export function otherSide(q: Question, twin: boolean, rng: Rng): Side {
  const [a = 1, b = 1] = q.operands;
  const total = q.result;
  const deltas = rng.shuffle([1, -1, 2, -2, 3, -3]);
  // a small sum faces a small number (step ① never shows more than 18)
  const top = total <= 18 ? 18 : 99;
  const want = twin ? total : (deltas.map((d) => total + d).find((v) => v >= 0 && v <= top) ?? total - 1);
  if (total <= 18 && a < 10 && b < 10) return { a: want, op: null, b: 0 };
  // another sum with the same digits-shape: keep the bigger number's tens, move the rest
  const big = Math.max(a, b);
  for (let i = 0; i < 60; i++) {
    const useMinus = rng.chance(0.5);
    const c = Math.max(1, big + rng.int(-6, 6));
    const d = useMinus ? c - want : want - c;
    const shapeOk =
      d >= 1 &&
      d <= Math.max(9, Math.min(a, b) + 9) &&
      (Math.min(a, b) < 10 ? d < 10 : d >= 10) &&
      (big < 10 || c >= 10);
    // a question without carrying faces one without carrying too (52 − 1 against 53 − 5 slipped a borrow in)
    const gentle = isCarrySkill(q.skill) || !carries(c, useMinus ? '-' : '+', d);
    if (shapeOk && gentle && c <= 99 && !(c === a && d === b) && !(c === b && d === a)) {
      return { a: c, op: useMinus ? '-' : '+', b: d };
    }
  }
  return { a: want, op: null, b: 0 };
}

export function puzzleFromQuestion(q: Question, index: number, rng: Rng): BubblePuzzle {
  const [a = 1, b = 1] = q.operands;
  const mine: Side = { a, op: q.ops[0] === '-' ? '-' : '+', b };
  const twin = index % TWIN_EVERY === 1;
  const other = otherSide(q, twin, rng);
  const sides: [Side, Side] = rng.chance(0.5) ? [mine, other] : [other, mine];
  return { sides };
}

function newPuzzle(s: BubbleState): BubbleState {
  let core = nextStageQuestion(s.core, BUBBLE_SKILLS, preferBubble);
  const q = core.asked?.question;
  if (!q) return { ...s, core };
  const r = withRng(core, (rng) => puzzleFromQuestion(q, core.index, rng));
  core = r.core;
  return { ...s, core, puzzle: r.value, phase: 'play', phaseLeft: 0, picked: null, lastWrong: null };
}

export function initBubble(
  seed: number | string,
  level: Parameters<typeof initRound>[2],
  opts: RoundOptions = {},
): BubbleState {
  return newPuzzle({
    core: initRound('bubble', seed, level, opts),
    puzzle: null,
    phase: 'play',
    phaseLeft: 0,
    picked: null,
    twins: 0,
    lastWrong: null,
  });
}

export function stepBubble(state: BubbleState, input: InputFrame<BubbleAction>): BubbleState {
  if (state.phase === 'done') return state;
  let s: BubbleState = { ...state, core: { ...state.core, tick: state.core.tick + 1 } };
  for (const a of input.actions) {
    if (a.t === 'hint') s = { ...s, core: takeHint(s.core) }; // 💡 answers in every phase, not only 'play'
    if (a.t === 'retry' && s.phase === 'play' && s.core.puzzleHints >= 4) {
      const core = sameKindQuestion(s.core, preferBubble);
      const q = core.asked?.question;
      if (q) {
        const r = withRng(core, (rng) => puzzleFromQuestion(q, core.index, rng));
        s = { ...s, core: r.core, puzzle: r.value, picked: null, lastWrong: null };
      }
    }
    if (a.t === 'pick' && s.phase === 'play' && s.puzzle && a.id >= LEFT && a.id <= TWIN) {
      const p = s.puzzle;
      const right = answerOf(p);
      const q = s.core.asked?.question;
      // the answer logged is the asked sum's total when right; otherwise the value the child went for
      const chosen = a.id === TWIN ? sideValue(p.sides[0]) : sideValue(p.sides[a.id === LEFT ? 0 : 1]);
      if (a.id === right) {
        s = {
          ...s,
          core: finaleBonus(recordAttempt(s.core, true, q?.result ?? chosen)),
          phase: 'pop',
          phaseLeft: POP_TICKS,
          picked: a.id,
          twins: s.twins + (right === TWIN ? 1 : 0),
        };
      } else {
        const other = a.id === TWIN ? sideValue(p.sides[1]) : chosen;
        s = {
          ...s,
          core: recordAttempt(s.core, false, other),
          phase: 'wobble',
          phaseLeft: WOBBLE_TICKS,
          picked: a.id,
          lastWrong: { value: chosen, made: other },
        };
      }
    }
  }
  if (s.phase === 'pop' || s.phase === 'wobble') {
    const left = s.phaseLeft - 1;
    if (left > 0) return { ...s, phaseLeft: left };
    if (s.phase === 'wobble') return { ...s, phase: 'play', phaseLeft: 0, picked: null };
    const core = advancePuzzle(s.core);
    if (core.done) return { ...s, core, phase: 'done' };
    return newPuzzle({ ...s, core });
  }
  return s;
}

export const bubbleRules: StageRules<BubbleState, BubbleAction> = {
  id: 'bubble',
  init: (seed, level, opts) => initBubble(seed, level, opts),
  step: stepBubble,
  isDone: (s) => s.phase === 'done',
  summary: (s) => ({ ...roundSummary(s.core), stats: { twins: s.twins } }),
};

export const BUBBLE_PHASES_INITIAL: BubblePhase = 'play';
export const BUBBLE_PHASES: PhaseTable<BubblePhase> = {
  play: {
    input: true,
    timed: false,
    to: ['pop', 'wobble'],
    note: 'tap the bubble that holds more, or the twin bubble when both are the same',
  },
  pop: {
    input: false,
    timed: true,
    to: ['play', 'done'],
    note: 'right: the bigger bubble pops into rainbow drops',
  },
  wobble: {
    input: false,
    timed: true,
    to: ['play'],
    note: 'wrong: both bubbles show their values and wobble',
  },
  done: { input: false, timed: false, to: [], note: 'round over' },
};
