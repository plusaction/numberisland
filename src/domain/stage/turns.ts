/**
 * 👫 번갈아 하기 (V2 Phase 8): two children share one screen and take the puzzles in turn — 1P the 1st, 3rd,
 * 5th…, 2P the 2nd, 4th… Each keeps a tally (puzzles solved, solved on the first try); both are praised and
 * nothing is compared away (P2). Pure helpers; the screen keeps the log while a round runs.
 */
export type Seat = 1 | 2;

/** Whose turn a puzzle is (by its index in the round). */
export const seatOf = (index: number): Seat => (index % 2 === 0 ? 1 : 2);

export interface SeatTally {
  solved: number;
  /** Solved with no miss before the right answer. */
  clean: number;
}

export interface DuoLog {
  /** One entry per finished puzzle, in order. */
  done: { index: number; misses: number }[];
}

export const emptyDuo = (): DuoLog => ({ done: [] });

/** Record a finished puzzle once (a repeated index changes nothing). */
export function logPuzzle(log: DuoLog, index: number, misses: number): DuoLog {
  if (log.done.some((d) => d.index === index)) return log;
  return { done: [...log.done, { index, misses: Math.max(0, misses) }] };
}

export function tally(log: DuoLog): Record<Seat, SeatTally> {
  const out: Record<Seat, SeatTally> = { 1: { solved: 0, clean: 0 }, 2: { solved: 0, clean: 0 } };
  for (const d of log.done) {
    const t = out[seatOf(d.index)];
    t.solved++;
    if (d.misses === 0) t.clean++;
  }
  return out;
}
