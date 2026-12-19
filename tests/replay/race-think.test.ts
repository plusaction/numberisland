import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/domain/balance';
import { raceModule } from '../../src/stages/race/index';
import { type RaceState, solveRace, stepRace } from '../../src/stages/race/rules';

/** Play a race answering every question right after `wait` ticks of thinking. */
function race(seed: number, wait: number, step: 1 | 2 | 3): RaceState {
  let s = raceModule.rules.init(`think-${seed}`, 'A1', { step }) as RaceState;
  let tick = 0;
  let waited = 0;
  while (s.phase !== 'done' && tick < 200_000) {
    let acts: ReturnType<typeof solveRace> = [];
    if (s.phase === 'play') {
      if (waited >= wait) {
        acts = solveRace(s);
        waited = 0;
      } else waited++;
    }
    s = stepRace(s, { tick: ++tick, actions: acts });
  }
  expect(s.phase).toBe('done');
  return s;
}

describe('[D79] 레이스: 오래 생각해도 순위가 밀리지 않음 (V2 R1)', () => {
  const free = BALANCE.race.thinkFreeSeconds * 60;
  for (const step of [1, 3] as const) {
    it(`step ${step}: thinking 6 s or 20 s per question ends in the same place`, () => {
      let same = 0;
      const seeds = 12;
      for (let seed = 0; seed < seeds; seed++) {
        const quick = race(seed, free + 120, step);
        const slow = race(seed, 20 * 60, step);
        expect(slow.place).not.toBeNull();
        if (slow.place === quick.place) same++;
        // never worse by more than a place, whatever the thinking time
        expect((slow.place ?? 3) - (quick.place ?? 3)).toBeLessThanOrEqual(1);
      }
      expect(same).toBeGreaterThanOrEqual(seeds - 1);
    });
  }

  it('a careful child who always answers right can still win (not always last)', () => {
    const places = Array.from({ length: 12 }, (_, seed) => race(seed, 20 * 60, 3).place ?? 3);
    expect(places.some((p) => p === 1)).toBe(true);
  });
});
