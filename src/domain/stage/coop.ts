/**
 * 🤝 둘이 동시에 (V3 2.2): two children play the same stage at once, side by side, each in their own lane
 * at their own level (G6: each child keeps their own level). Each lane is the stage's own pure rules, stepped only by its
 * player's actions, so every judgement, solver and replay of the stage still holds. The team goal is shared
 * and nobody races: the round ends only when BOTH lanes are through, a lane that finishes first just waits
 * (and cheers), and nothing compares the two (D84, R1, P2).
 */
import type { LevelId } from '../edu/types';
import type { Seat } from './turns';
import type { InputFrame, RoundResult, StageRules } from './types';

export const SEATS: readonly Seat[] = [1, 2];

export interface CoopState<S> {
  /** Lane 1 (left, P1) and lane 2 (right, P2). */
  lanes: [S, S];
  tick: number;
}

/** One player's action, tagged with whose it is. */
export interface CoopAction<A> {
  seat: Seat;
  a: A;
}

/** Each lane's own puzzles come from its own seed (the two children never get the same numbers). */
export const laneSeed = (seed: number | string, seat: Seat) => `${seed}:p${seat}`;

export interface CoopRules<S, A, O = { puzzles?: number }> {
  /** Each lane has its own level and options (its own number step: G6, each child at their own level). */
  init(seed: number | string, levels: readonly [LevelId, LevelId], opts?: readonly [O?, O?]): CoopState<S>;
  step(state: CoopState<S>, input: InputFrame<CoopAction<A>>): CoopState<S>;
  /** Both lanes through. */
  isDone(state: CoopState<S>): boolean;
  /** Whether one lane is through (it waits for the other). */
  laneDone(state: CoopState<S>, seat: Seat): boolean;
  /** Each child's own round result (their own answers, stars and coins — never a comparison). */
  summaries(state: CoopState<S>): [RoundResult, RoundResult];
}

export const laneOf = <S>(state: CoopState<S>, seat: Seat): S => state.lanes[seat - 1] as S;

export function coopRules<S, A, O extends { puzzles?: number }>(
  rules: Omit<StageRules<S, A>, 'init'> & {
    init(seed: number | string, level: LevelId, opts?: O): S;
  },
): CoopRules<S, A, O> {
  return {
    init(seed, levels, opts) {
      return {
        lanes: [
          rules.init(laneSeed(seed, 1), levels[0], opts?.[0]),
          rules.init(laneSeed(seed, 2), levels[1], opts?.[1]),
        ],
        tick: 0,
      };
    },
    step(state, input) {
      if (this.isDone(state)) return state;
      // every lane ticks every frame (its pops and wobbles keep moving); a finished lane just stays finished
      const lanes = state.lanes.map((lane, i) => {
        if (rules.isDone(lane)) return lane;
        const seat = (i + 1) as Seat;
        const actions = input.actions.filter((x) => x.seat === seat).map((x) => x.a);
        return rules.step(lane, { tick: input.tick, actions });
      }) as [S, S];
      return { lanes, tick: state.tick + 1 };
    },
    isDone: (state) => state.lanes.every((l) => rules.isDone(l)),
    laneDone: (state, seat) => rules.isDone(laneOf(state, seat)),
    summaries: (state) => [rules.summary(state.lanes[0]), rules.summary(state.lanes[1])],
  };
}

/** The shared jar: right answers of both children together, out of what the round needs from both. */
export function teamProgress(results: readonly [RoundResult, RoundResult]): { filled: number; of: number } {
  return {
    filled: results[0].correct + results[1].correct,
    of: results[0].puzzles + results[1].puzzles,
  };
}

/**
 * Each child's own line for the result card: puzzles solved, and how many of them on the first try. Two separate tallies — nothing adds them up into a winner.
 */
export function coopTally(
  results: readonly [RoundResult, RoundResult],
): Record<Seat, { solved: number; clean: number }> {
  // the round keeps one answer record per puzzle: its first try (right, or the first miss)
  const one = (r: RoundResult) => ({
    solved: r.correct,
    clean: Math.min(r.answers.filter((x) => x.correct).length, r.correct),
  });
  return { 1: one(results[0]), 2: one(results[1]) };
}
