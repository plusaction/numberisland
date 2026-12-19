/**
 * 🏰 블록 성 쌓기 — pure rules (D75): seeing a number as tens and ones. The castle's flag shows the number the
 * tower must reach; the tower already holds the first number of the sum as ten-bars and single blocks
 * (a + ? = c), or the start of a difference (a − ? = c). The child puts ten-bars and single blocks on, or
 * takes them off, then presses "완성!". Ten singles click together into a bar (and a bar breaks into ten
 * when a single is taken from an empty row) — carrying and borrowing as something the hands do. Right: the
 * flag rises with fireworks. Wrong: the top blocks wobble, the sentence says what the tower really is and
 * the child keeps building from there — nothing is taken away (P2, no timer).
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

export const CASTLE_SKILLS: readonly SkillId[] = ['ADD_NOCARRY', 'ADD_CARRY', 'SUB_NOBORROW', 'SUB_BORROW'];

/** Tap targets: the ten-bar crate, the single-block crate, and the two rows of the tower (take one off). */
export const ADD_TEN = 0;
export const ADD_ONE = 1;
export const TAKE_TEN = 2;
export const TAKE_ONE = 3;

export interface CastlePuzzle {
  /** The number the tower starts from. */
  start: number;
  op: '+' | '-';
  target: number;
}

export type CastlePhase = 'play' | 'raise' | 'tumble' | 'done';

export interface CastleState {
  core: RoundCore;
  puzzle: CastlePuzzle | null;
  phase: CastlePhase;
  phaseLeft: number;
  tens: number;
  ones: number;
  /** The last block move: 'bundle' when ten singles clicked into a bar, 'break' when a bar broke into ten. */
  lastMove: { id: number; kind: 'plain' | 'bundle' | 'break' | 'none'; n: number } | null;
  lastWrong: { value: number; made: number; slip?: MisconceptionTag } | null;
}

export type CastleAction = { t: 'block'; id: number } | { t: 'check' } | { t: 'hint' } | { t: 'retry' };

/** Right: the flag rises, fireworks (2.3 s). */
export const RAISE_TICKS = 140;
/** Wrong: the top blocks wobble (1.5 s). */
export const TUMBLE_TICKS = 90;

export const towerValue = (s: Pick<CastleState, 'tens' | 'ones'>) => s.tens * 10 + s.ones;

export function preferCastle(q: Question): boolean {
  if (q.form !== 'EXPR' || q.operands.length !== 2) return false;
  const [a = 0, b = 0] = q.operands;
  return a >= 0 && b > 0 && q.result >= 1 && q.result <= 99 && (q.ops[0] === '+' || q.ops[0] === '-');
}

export function castleFromQuestion(q: Question): CastlePuzzle {
  const [a = 0] = q.operands;
  return { start: a, op: q.ops[0] === '-' ? '-' : '+', target: q.result };
}

/** One block move on a tower (pure): carrying/borrowing happens here. */
export function moveBlock(
  tens: number,
  ones: number,
  id: number,
): { tens: number; ones: number; kind: 'plain' | 'bundle' | 'break' | 'none' } {
  if (id === ADD_TEN)
    return tens < 9 ? { tens: tens + 1, ones, kind: 'plain' } : { tens, ones, kind: 'none' };
  if (id === TAKE_TEN)
    return tens > 0 ? { tens: tens - 1, ones, kind: 'plain' } : { tens, ones, kind: 'none' };
  if (id === ADD_ONE) {
    if (ones < 9) return { tens, ones: ones + 1, kind: 'plain' };
    return tens < 9 ? { tens: tens + 1, ones: 0, kind: 'bundle' } : { tens, ones, kind: 'none' };
  }
  if (id === TAKE_ONE) {
    if (ones > 0) return { tens, ones: ones - 1, kind: 'plain' };
    return tens > 0 ? { tens: tens - 1, ones: 9, kind: 'break' } : { tens, ones, kind: 'none' };
  }
  return { tens, ones, kind: 'none' };
}

/** The shortest block moves from the tower as it stands to the target, then "완성!". */
export function solveCastle(s: Pick<CastleState, 'tens' | 'ones' | 'puzzle'>): CastleAction[] {
  const p = s.puzzle;
  if (!p) return [];
  const tt = Math.floor(p.target / 10);
  const to = p.target % 10;
  const out: CastleAction[] = [];
  for (let k = s.tens; k < tt; k++) out.push({ t: 'block', id: ADD_TEN });
  for (let k = s.tens; k > tt; k--) out.push({ t: 'block', id: TAKE_TEN });
  for (let k = s.ones; k < to; k++) out.push({ t: 'block', id: ADD_ONE });
  for (let k = s.ones; k > to; k--) out.push({ t: 'block', id: TAKE_ONE });
  out.push({ t: 'check' });
  return out;
}

function withPuzzle(s: CastleState, core: RoundCore): CastleState {
  const q = core.asked?.question;
  if (!q) return { ...s, core };
  const puzzle = castleFromQuestion(q);
  return {
    ...s,
    core,
    puzzle,
    phase: 'play',
    phaseLeft: 0,
    tens: Math.floor(puzzle.start / 10),
    ones: puzzle.start % 10,
    lastMove: null,
    lastWrong: null,
  };
}

const newPuzzle = (s: CastleState) => withPuzzle(s, nextStageQuestion(s.core, CASTLE_SKILLS, preferCastle));

export function initCastle(
  seed: number | string,
  level: Parameters<typeof initRound>[2],
  opts: RoundOptions = {},
): CastleState {
  return newPuzzle({
    core: initRound('castle', seed, level, opts),
    puzzle: null,
    phase: 'play',
    phaseLeft: 0,
    tens: 0,
    ones: 0,
    lastMove: null,
    lastWrong: null,
  });
}

export function stepCastle(state: CastleState, input: InputFrame<CastleAction>): CastleState {
  if (state.phase === 'done') return state;
  let s: CastleState = { ...state, core: { ...state.core, tick: state.core.tick + 1 } };
  for (const a of input.actions) {
    if (s.phase !== 'play' || !s.puzzle) break;
    const p = s.puzzle;
    if (a.t === 'hint') s = { ...s, core: takeHint(s.core) };
    if (a.t === 'retry' && s.core.puzzleHints >= 4) s = withPuzzle(s, sameKindQuestion(s.core, preferCastle));
    if (a.t === 'block') {
      const m = moveBlock(s.tens, s.ones, a.id);
      s = {
        ...s,
        tens: m.tens,
        ones: m.ones,
        lastMove: { id: a.id, kind: m.kind, n: (s.lastMove?.n ?? 0) + 1 },
      };
    }
    if (a.t === 'check') {
      const v = towerValue(s);
      if (v === p.target) {
        s = {
          ...s,
          core: finaleBonus(recordAttempt(s.core, true, Math.abs(v - p.start))),
          phase: 'raise',
          phaseLeft: RAISE_TICKS,
        };
      } else {
        // V2 R3: name the slip (1 off, 10 off, digits swapped…) for the cue line and the grown-up report
        const slip = tagMistake(v, p.target, s.core.asked?.question);
        s = {
          ...s,
          core: recordAttempt(s.core, false, Math.abs(v - p.start), slip),
          phase: 'tumble',
          phaseLeft: TUMBLE_TICKS,
          lastWrong: { value: v, made: v, ...(slip ? { slip } : {}) },
        };
      }
    }
  }
  if (s.phase === 'raise' || s.phase === 'tumble') {
    const left = s.phaseLeft - 1;
    if (left > 0) return { ...s, phaseLeft: left };
    if (s.phase === 'tumble') return { ...s, phase: 'play', phaseLeft: 0 };
    const core = advancePuzzle(s.core);
    if (core.done) return { ...s, core, phase: 'done' };
    return newPuzzle({ ...s, core });
  }
  return s;
}

export const castleRules: StageRules<CastleState, CastleAction> = {
  id: 'castle',
  init: (seed, level, opts) => initCastle(seed, level, opts),
  step: stepCastle,
  isDone: (s) => s.phase === 'done',
  summary: (s) => roundSummary(s.core),
};

export const CASTLE_PHASES_INITIAL: CastlePhase = 'play';
export const CASTLE_PHASES: PhaseTable<CastlePhase> = {
  play: {
    input: true,
    timed: false,
    to: ['raise', 'tumble'],
    note: 'put ten-bars and single blocks on (or take them off), then press 완성!',
  },
  raise: { input: false, timed: true, to: ['play', 'done'], note: 'right: the flag rises with fireworks' },
  tumble: {
    input: false,
    timed: true,
    to: ['play'],
    note: 'wrong: the top blocks wobble, the sentence says what the tower is; building goes on from there',
  },
  done: { input: false, timed: false, to: [], note: 'round over' },
};
