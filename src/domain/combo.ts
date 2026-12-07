/**
 * Combos (D65): right answers in a row light up at fixed steps (3 · 5 · 8). Pure and deterministic — the same
 * play always gives the same combos, nothing is random, and a miss only starts the count over (P2: nothing
 * earned is taken back).
 */
import { BALANCE } from './balance';

/** How many combo steps this streak has reached (0 = none yet). */
export function comboLevel(streak: number): number {
  return BALANCE.combo.steps.filter((s) => streak >= s).length;
}

/** The step reached exactly by going from `prev` to `now` right answers in a row, or 0. */
export function comboHit(prev: number, now: number): number {
  return now > prev && comboLevel(now) > comboLevel(prev) ? comboLevel(now) : 0;
}

/** Longest run of right answers in a round (for the result screen). */
export function bestStreak(answers: readonly { correct: boolean }[]): number {
  let best = 0;
  let run = 0;
  for (const a of answers) {
    run = a.correct ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

/** Frog stage: the frog is golden while the streak is at least this long. */
export function goldenFrog(streak: number): boolean {
  return streak >= BALANCE.frog.goldenStreak;
}
