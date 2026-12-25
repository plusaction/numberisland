import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/domain/balance';
import {
  festivalDue,
  festivalsReached,
  holdFestival,
  nextFestival,
  orbsOf,
  SEASONS,
  seasonWorn,
  wearSeason,
} from '../../src/domain/festival';
import { defaultProfile, type Profile } from '../../src/domain/profile';
import { applyRoundResult, rankFor } from '../../src/domain/progression/progression';
import { ISLAND_STAGES, type IslandId, PLAYABLE, type RoundResult } from '../../src/domain/stage/types';
import { ko } from '../../src/i18n/ko';
import { simulate } from '../../tools/sim-economy';

const NOW = '2026-07-20T03:00:00.000Z';
const ISLANDS: IslandId[] = [1, 2, 3, 4];
/** A child with `stars[i]` stars in the island's i-th game. */
function withStars(island: IslandId, stars: number[]): Profile {
  const p = defaultProfile('p', '나', NOW);
  ISLAND_STAGES[island].forEach((s, i) => {
    p.stageStats[s] = { ...p.stageStats[s], plays: 1, stars: (stars[i] ?? 0) as 0 | 1 | 2 | 3 };
  });
  return p;
}
const round = (over: Partial<RoundResult> = {}): RoundResult =>
  ({
    stage: 'fishing',
    cleared: true,
    puzzles: 8,
    correct: 8,
    wrong: 0,
    hintsUsed: 0,
    stars: 3,
    coins: 12,
    answers: [],
    highlights: [],
    ...over,
  }) as RoundResult;

describe('[P6] 장기 목표 구조 — ranks, then one orb chapter per island with three season festivals each', () => {
  it('has at least eight ranks, strictly rising, all of them named', () => {
    expect(BALANCE.ranks.length).toBeGreaterThanOrEqual(8);
    BALANCE.ranks.forEach((n, i) => {
      if (i) expect(n).toBeGreaterThan(BALANCE.ranks[i - 1] as number);
      expect(ko.ranks[rankFor(n)]).toBeTruthy();
    });
    expect(ko.ranks).toHaveLength(BALANCE.ranks.length);
  });

  it('three seasons are in the game from the start, on every island, each named and within reach', () => {
    expect(SEASONS).toHaveLength(3);
    for (const s of SEASONS) expect(ko.festival.names[s]).toBeTruthy();
    for (const i of ISLANDS) {
      const marks = BALANCE.orbs.festivalAt[i];
      const all = ISLAND_STAGES[i].length;
      expect(marks).toHaveLength(SEASONS.length);
      // two stars everywhere reach the second festival; the last one never asks for every star
      expect(marks[1] as number).toBeLessThanOrEqual(all * 2);
      expect(marks[2] as number).toBeLessThan(all * 3);
    }
  });

  it('orbs are the stars of that island only, and the next festival says how many are missing', () => {
    const p = withStars(2, [3, 2, 1]);
    expect(orbsOf(p, 2)).toBe(6);
    expect(orbsOf(p, 1)).toBe(0);
    expect(nextFestival(p, 2)).toEqual({ season: 'spring', orbs: 6, at: 8 });
    expect(nextFestival(withStars(2, Array(8).fill(3)), 2)).toBeNull();
    expect(festivalDue(p, 2)).toBeNull();
    expect(holdFestival(p, 2)).toBe(p);
  });

  it('festivals open in order, one at a time, even when many stars came at once', () => {
    let p = withStars(1, Array(8).fill(3));
    const seen: string[] = [];
    for (let i = 0; i < 5; i++) {
      const due = festivalDue(p, 1);
      if (due) seen.push(due);
      p = holdFestival(p, 1);
      if (due) expect(seasonWorn(p, 1)).toBe(due);
    }
    expect(seen).toEqual([...SEASONS]);
    expect(p.festivals[1]).toEqual({ held: 3, worn: 3 });
    // the other islands' chapters are their own
    expect(p.festivals[2]).toEqual({ held: 0, worn: 0 });
  });

  it('an outfit goes on and off as often as the child likes; one not opened yet does nothing', () => {
    const p = holdFestival(withStars(1, Array(8).fill(1)), 1);
    expect(wearSeason(p, 1, 'winter')).toBe(p);
    const off = wearSeason(p, 1, 'spring');
    expect(seasonWorn(off, 1)).toBeNull();
    expect(off.festivals[1].held).toBe(1);
    expect(seasonWorn(wearSeason(off, 1, 'spring'), 1)).toBe('spring');
  });

  it('no date in it: any day of any year gives the same festival, and a worse round takes nothing away', () => {
    const base = withStars(1, [1, 1, 1, 1, 1, 1, 1, 0]);
    const race = ISLAND_STAGES[1][7] as RoundResult['stage'];
    for (const day of ['2026-01-05', '2026-07-20', '2031-12-31']) {
      const o = applyRoundResult(
        base,
        round({ stage: race, stars: 1 }),
        `${day}T03:00:00.000Z`,
        PLAYABLE,
        -540,
      );
      expect(o.newOrbs).toBe(1);
      expect(o.newFestival).toBe('spring');
      const held = holdFestival(o.profile, 1);
      const bad = applyRoundResult(
        held,
        round({ stage: race, stars: 0, cleared: false }),
        NOW,
        PLAYABLE,
        -540,
      );
      expect(bad.newOrbs).toBe(0);
      expect(bad.newFestival).toBeUndefined();
      expect(bad.profile.festivals).toEqual(held.festivals);
      expect(orbsOf(bad.profile, 1)).toBe(8);
    }
  });

  it('a simulated month holds the festivals of the first chapter, one after another, never going back', () => {
    let last = 0;
    let first = 0;
    simulate(30, 0.85, 'festival', (o, day) => {
      const n = festivalsReached(o.profile, 1);
      expect(n).toBeGreaterThanOrEqual(last);
      if (n > 0 && first === 0) first = day + 1;
      last = n;
    });
    // the first one comes within the first days, so the chapter is felt early on
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThanOrEqual(7);
    expect(last).toBeGreaterThanOrEqual(2);
  }, 60_000);
});
