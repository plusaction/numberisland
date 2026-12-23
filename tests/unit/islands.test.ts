import { describe, expect, it } from 'vitest';
import { createGameStore } from '../../src/application/stores/game';
import { boatRoutes, island2Progress, islandOpen } from '../../src/domain/islands';
import { defaultProfile } from '../../src/domain/profile';
import { ISLAND_IDS, ISLAND_STAGES, type IslandId, islandOf, STAGE_IDS } from '../../src/domain/stage/types';

const now = '2026-01-01T00:00:00.000Z';

describe('[D64] 두 번째 섬', () => {
  it('every stage lives on exactly one island', () => {
    const all = ISLAND_IDS.flatMap((i) => ISLAND_STAGES[i]);
    expect(new Set(all).size).toBe(all.length);
    expect([...all].sort()).toEqual([...STAGE_IDS].sort());
    for (const i of ISLAND_IDS) for (const s of ISLAND_STAGES[i]) expect(islandOf(s)).toBe(i);
  });

  it('opens only after each first-island game is played once, and never closes again', () => {
    const p = defaultProfile('t', '해', now);
    expect(islandOpen(p, 1)).toBe(true);
    expect(islandOpen(p, 2)).toBe(false);
    expect(island2Progress(p)).toMatchObject({ done: 0, need: 8 });
    const first = ISLAND_STAGES[1];
    first.forEach((s, i) => {
      p.stageStats[s].plays = 1;
      const pr = island2Progress(p);
      expect(pr.done).toBe(i + 1);
      expect(islandOpen(p, 2)).toBe(i === first.length - 1);
    });
    // playing more, or playing island-2 games, never closes it (P2)
    p.stageStats.fishing.plays = 9;
    p.stageStats.frog.plays = 3;
    expect(islandOpen(p, 2)).toBe(true);
    expect(island2Progress(p).left).toEqual([]);
  });

  it('[D66] the grown-up switch opens it at once, and switching off restores the rule', () => {
    const p = defaultProfile('t', '해', now);
    expect(p.settings.allIslands).toBe(false);
    p.settings.allIslands = true;
    expect(islandOpen(p, 2)).toBe(true);
    p.settings.allIslands = false;
    expect(islandOpen(p, 2)).toBe(false);
  });

  it('[V3 5.1] the islands open one after another; the boat goes to every open one and shows the next', () => {
    const p = defaultProfile('t', '해', now);
    for (const i of [2, 3, 4] as const) {
      expect(islandOpen(p, i)).toBe(false);
      expect(boatRoutes(p, 1).map((r) => r.to)).toEqual(ISLAND_IDS.filter((k) => k > 1 && k <= i));
      expect(boatRoutes(p, 1).at(-1)).toEqual({ to: i, open: false });
      for (const s of ISLAND_STAGES[(i - 1) as IslandId]) p.stageStats[s].plays = 1;
      expect(islandOpen(p, i)).toBe(true);
    }
    expect(boatRoutes(p, 4)).toEqual([1, 2, 3].map((to) => ({ to, open: true })));
  });

  it('[V3 5.1] the hub opens again on the island it last showed, whichever it is', () => {
    for (const i of ISLAND_IDS) {
      const store = createGameStore();
      store.getState().setProfile({ ...defaultProfile('t', '해', now), lastIsland: i });
      expect(islandOf(store.getState().selected)).toBe(i);
    }
  });

  it('island-2 plays do not count toward opening it', () => {
    const p = defaultProfile('t', '해', now);
    for (const s of ISLAND_STAGES[2]) p.stageStats[s].plays = 5;
    expect(island2Progress(p).done).toBe(0);
  });
});
