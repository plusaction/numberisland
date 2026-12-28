/** The village friends' favours (v4.0): fixed order, one after the other, nothing to miss, nothing lost. */
import { describe, expect, it } from 'vitest';
import { DEX } from '../../src/domain/dex/dex';
import {
  FAVORS,
  FAVORS_PER_ISLAND,
  favorAsks,
  favorJustReady,
  favorNow,
  thankFavor,
} from '../../src/domain/favors';
import { mergeProfiles } from '../../src/domain/merge';
import { defaultProfile, type Profile } from '../../src/domain/profile';
import { ISLAND_IDS, ISLAND_STAGES, type StageId } from '../../src/domain/stage/types';
import { ko } from '../../src/i18n/ko';
import { parseProfile } from '../../src/infra/storage/schema';

const now = '2026-12-27T00:00:00.000Z';
const fresh = () => defaultProfile('a', '바다', now);
const play = (p: Profile, s: StageId, n = 1): Profile => ({
  ...p,
  stageStats: { ...p.stageStats, [s]: { ...p.stageStats[s], plays: p.stageStats[s].plays + n } },
});

describe('[G7] 마을 친구의 부탁', () => {
  it('five on each island, each for a game of that island, asked by that game’s guest; 20 different things', () => {
    const ids = new Set<string>();
    for (const i of ISLAND_IDS) {
      expect(FAVORS[i]).toHaveLength(FAVORS_PER_ISLAND);
      const askers = new Set<string>();
      for (const f of FAVORS[i]) {
        ids.add(f.id);
        askers.add(`${f.stage}.${f.guest}`);
        expect(ISLAND_STAGES[i]).toContain(f.stage);
        expect(DEX.some((e) => e.id === `${f.stage}.${f.guest}`)).toBe(true);
        expect(ko.favors.things[f.id]).toBeTruthy();
        expect(ko.favors.wants[f.id].length).toBeLessThanOrEqual(14);
      }
      expect(askers.size).toBe(FAVORS_PER_ISLAND);
    }
    expect(ids.size).toBe(20);
  });

  it('a favour is done by playing its game, in order, and then stays done', () => {
    for (const i of ISLAND_IDS) {
      let p = fresh();
      for (let k = 0; k < FAVORS_PER_ISLAND; k++) {
        const at = favorNow(p, i);
        expect(at?.k).toBe(k);
        const { stage } = FAVORS[i][k] as { stage: StageId };
        expect(favorAsks(p, i, stage)).toBe(true);
        // thanks before the rounds are played change nothing
        expect(thankFavor(p, i)).toBe(p);
        for (let r = 0; r < (at?.rounds ?? 0); r++) {
          expect(favorNow(p, i)?.ready).toBe(false);
          p = play(p, stage);
          expect(favorJustReady(p, stage)).toBe(r === (at?.rounds ?? 0) - 1);
        }
        expect(favorAsks(p, i, stage)).toBe(false);
        p = thankFavor(p, i);
        expect(p.favors[i].done).toBe(k + 1);
      }
      expect(favorNow(p, i)).toBeNull();
      expect(thankFavor(p, i)).toBe(p);
    }
  });

  it('rounds played before a favour was asked do not count for it (it is a favour, not a backlog)', () => {
    let p = play(play(fresh(), 'pizza', 7), 'fishing');
    p = thankFavor(p, 1);
    expect(favorNow(p, 1)).toMatchObject({ played: 0, ready: false, favor: { stage: 'pizza' } });
  });

  it('an old save starts with the first favour, from the rounds it already has', () => {
    const old = structuredClone(play(fresh(), 'fishing', 12)) as unknown as Record<string, unknown>;
    delete old.favors;
    old.version = 17;
    const { profile } = parseProfile(old, now);
    expect(favorNow(profile, 1)).toMatchObject({ k: 0, played: 0, ready: false });
    expect(favorNow(play(profile, 'fishing'), 1)?.ready).toBe(true);
    expect(profile.stageStats.fishing.plays).toBe(12);
  });

  it('two tabs: the one that got further is kept, on each island by itself', () => {
    const base = fresh();
    const one = thankFavor(play(base, 'fishing'), 1);
    const two = thankFavor(play(base, 'train'), 2);
    const both = mergeProfiles(base, one, two);
    expect(both.favors[1].done).toBe(1);
    expect(both.favors[2].done).toBe(1);
    const more = thankFavor(play(one, 'pizza'), 1);
    expect(mergeProfiles(base, one, more).favors[1].done).toBe(2);
    expect(mergeProfiles(base, more, one).favors[1].done).toBe(2);
  });
});
