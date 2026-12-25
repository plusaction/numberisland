/**
 * 🐝 꿀벌 꽃길 — pure rules (D74): making a number from parts. A hive shows the number the bees want; five or
 * six flowers around carry numbers. The child taps the flowers whose numbers add up to the hive's number —
 * two flowers (8 + 5, 23 + 6, 38 + 24) or, on step ①, sometimes three (4 + 3 + 6). Wherever the numbers allow
 * it a second set works too (8 + 5 or 7 + 6): the child chooses, both are right (V3.1 3.1). Each tap sends the bee to that flower (its number drops into the
 * sentence); tap it again to let go. When the set is full the bee flies the nectar home: right — the honey
 * jar fills; wrong — the flowers shake, the sentence shows what those flowers really make and the child
 * tries again (P2, no timer).
 */

import type { TermSetting } from '../../domain/curriculum/curriculum';
import { tagMistake } from '../../domain/edu/distractors';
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
import { isOtherWay, noteWay, secondWay, sumFitsTerm } from '../_shared/ways';

export const BEE_SKILLS: readonly SkillId[] = ['ADD_NOCARRY', 'ADD_CARRY', 'COMPOSE_10', 'THREE_TERM'];

export interface Flower {
  id: number;
  value: number;
}

export interface BeePuzzle {
  target: number;
  /** How many flowers make the number (2 or 3). */
  need: number;
  flowers: Flower[];
}

export type BeePhase = 'play' | 'fly' | 'buzz' | 'done';

export interface BeeState {
  core: RoundCore;
  puzzle: BeePuzzle | null;
  phase: BeePhase;
  phaseLeft: number;
  /** Flowers visited so far, in order. */
  picked: number[];
  lastWrong: { value: number; made: number; slip?: MisconceptionTag } | null;
}

export type BeeAction = { t: 'tap'; id: number } | { t: 'undo' } | { t: 'hint' } | { t: 'retry' };

/** Right: the bee flies the nectar home and the jar fills (2.2 s). */
export const FLY_TICKS = 130;
/** Wrong: the flowers shake and let the bee go (1.8 s). */
export const BUZZ_TICKS = 110;

export const sumOf = (p: BeePuzzle, ids: readonly number[]) =>
  ids.reduce((t, id) => t + (p.flowers.find((f) => f.id === id)?.value ?? 0), 0);

const valuesOf = (p: BeePuzzle, ids: readonly number[]) =>
  ids.map((id) => p.flowers.find((f) => f.id === id)?.value ?? 0);

/** Every set of `need` flowers that makes the target (ids in ascending order). */
export function solveBee(p: BeePuzzle): number[][] {
  const out: number[][] = [];
  const ids = p.flowers.map((f) => f.id);
  const walk = (from: number, chosen: number[]) => {
    if (chosen.length === p.need) {
      if (sumOf(p, chosen) === p.target) out.push([...chosen]);
      return;
    }
    for (let i = from; i < ids.length; i++) walk(i + 1, [...chosen, ids[i] as number]);
  };
  walk(0, []);
  return out;
}

export function preferBee(q: Question): boolean {
  if (q.form !== 'EXPR' || q.operands.length < 2 || q.operands.length > 3) return false;
  return q.ops.every((o) => o === '+') && q.operands.every((v) => v >= 1) && q.result <= 99;
}

/**
 * Flowers for a sum: its parts plus decoys of the same sizes (a one-digit part gets one-digit decoys, a
 * two-digit part two-digit ones). The second way comes first; a decoy never adds one more.
 */
export function flowersFromQuestion(q: Question, rng: Rng, term: TermSetting = '2-2'): BeePuzzle {
  const parts = [...q.operands];
  const need = parts.length;
  const target = q.result;
  const count = need === 3 ? 6 : 5;
  const sets = (vals: readonly number[]) =>
    solveBee({ target, need, flowers: vals.map((value, id) => ({ id, value })) });
  const ways = (vals: readonly number[]) => sets(vals).length;
  const values = [...parts];
  const second = [...parts, ...(secondWay(q, rng, 99, term) ?? []).map((w) => w.value)];
  // the new numbers may meet the asked ones in a third set: that one keeps the term's rule too
  const fits = (set: readonly number[]) =>
    sumFitsTerm(
      set.map((id) => second[id] as number),
      term,
    );
  if (sets(second).slice(1).every(fits)) values.push(...second.slice(parts.length));
  const wanted = ways(values);
  for (let tries = 0; values.length < count && tries < 200; tries++) {
    const like = parts[rng.int(0, parts.length - 1)] as number;
    const v = like >= 10 ? rng.int(Math.max(10, like - 15), Math.min(99, like + 15)) : rng.int(1, 9);
    if (values.includes(v)) continue;
    if (ways([...values, v]) === wanted) values.push(v);
  }
  const shuffled = rng.shuffle(values);
  return { target, need, flowers: shuffled.map((value, id) => ({ id, value })) };
}

function newPuzzle(s: BeeState): BeeState {
  let core = nextStageQuestion(s.core, BEE_SKILLS, preferBee);
  const q = core.asked?.question;
  if (!q) return { ...s, core };
  const r = withRng(core, (rng) => flowersFromQuestion(q, rng, core.term));
  core = r.core;
  return { ...s, core, puzzle: r.value, phase: 'play', phaseLeft: 0, picked: [], lastWrong: null };
}

export function initBee(
  seed: number | string,
  level: Parameters<typeof initRound>[2],
  opts: RoundOptions = {},
): BeeState {
  return newPuzzle({
    core: initRound('bee', seed, level, opts),
    puzzle: null,
    phase: 'play',
    phaseLeft: 0,
    picked: [],
    lastWrong: null,
  });
}

export function stepBee(state: BeeState, input: InputFrame<BeeAction>): BeeState {
  if (state.phase === 'done') return state;
  let s: BeeState = { ...state, core: { ...state.core, tick: state.core.tick + 1 } };
  for (const a of input.actions) {
    if (s.phase !== 'play' || !s.puzzle) break;
    const p = s.puzzle;
    if (a.t === 'hint') s = { ...s, core: takeHint(s.core) };
    if (a.t === 'retry' && s.core.puzzleHints >= 4) {
      const core = sameKindQuestion(s.core, preferBee);
      const q = core.asked?.question;
      if (q) {
        const r = withRng(core, (rng) => flowersFromQuestion(q, rng, core.term));
        s = { ...s, core: r.core, puzzle: r.value, picked: [], lastWrong: null };
      }
    }
    if (a.t === 'undo' && s.picked.length > 0) s = { ...s, picked: s.picked.slice(0, -1) };
    if (a.t === 'tap' && p.flowers.some((f) => f.id === a.id)) {
      // tapping a visited flower lets it go again
      if (s.picked.includes(a.id)) {
        s = { ...s, picked: s.picked.filter((id) => id !== a.id) };
        continue;
      }
      const picked = [...s.picked, a.id];
      if (picked.length < p.need) {
        s = { ...s, picked };
        continue;
      }
      const made = sumOf(p, picked);
      if (made === p.target) {
        s = {
          ...s,
          core: finaleBonus(
            recordAttempt(noteWay(s.core, isOtherWay(s.core, valuesOf(p, picked))), true, made),
          ),
          phase: 'fly',
          phaseLeft: FLY_TICKS,
          picked,
        };
      } else {
        // V2 R3: name the slip (1 off, 10 off, digits swapped…) for the cue line and the grown-up report
        const slip = tagMistake(made, p.target, s.core.asked?.question);
        s = {
          ...s,
          core: recordAttempt(s.core, false, made, slip),
          phase: 'buzz',
          phaseLeft: BUZZ_TICKS,
          picked,
          lastWrong: { value: made, made, ...(slip ? { slip } : {}) },
        };
      }
    }
  }
  if (s.phase === 'fly' || s.phase === 'buzz') {
    const left = s.phaseLeft - 1;
    if (left > 0) return { ...s, phaseLeft: left };
    if (s.phase === 'buzz') return { ...s, phase: 'play', phaseLeft: 0, picked: [] };
    const core = advancePuzzle(s.core);
    if (core.done) return { ...s, core, phase: 'done' };
    return newPuzzle({ ...s, core });
  }
  return s;
}

export const beeRules: StageRules<BeeState, BeeAction> = {
  id: 'bee',
  init: (seed, level, opts) => initBee(seed, level, opts),
  step: stepBee,
  isDone: (s) => s.phase === 'done',
  summary: (s) => roundSummary(s.core),
};

export const BEE_PHASES_INITIAL: BeePhase = 'play';
export const BEE_PHASES: PhaseTable<BeePhase> = {
  play: {
    input: true,
    timed: false,
    to: ['fly', 'buzz'],
    note: 'tap the flowers whose numbers make the hive number (tap again to let one go)',
  },
  fly: { input: false, timed: true, to: ['play', 'done'], note: 'right: the bee flies the nectar home' },
  buzz: {
    input: false,
    timed: true,
    to: ['play'],
    note: 'wrong: the flowers shake, the sentence shows what they make',
  },
  done: { input: false, timed: false, to: [], note: 'round over' },
};
