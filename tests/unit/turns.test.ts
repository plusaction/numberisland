import { describe, expect, it } from 'vitest';
import { emptyDuo, logPuzzle, seatOf, tally } from '../../src/domain/stage/turns';

describe('[V2 8] 둘이 번갈아 하기', () => {
  it('1P takes the 1st, 3rd… puzzles and 2P the 2nd, 4th…', () => {
    expect([0, 1, 2, 3].map(seatOf)).toEqual([1, 2, 1, 2]);
  });
  it('tallies each seat once per puzzle (solved, first-try)', () => {
    let log = emptyDuo();
    log = logPuzzle(log, 0, 0);
    log = logPuzzle(log, 1, 2);
    log = logPuzzle(log, 1, 0); // repeated index: ignored
    log = logPuzzle(log, 2, 1);
    log = logPuzzle(log, 3, 0);
    expect(tally(log)).toEqual({ 1: { solved: 2, clean: 1 }, 2: { solved: 2, clean: 1 } });
  });
});
