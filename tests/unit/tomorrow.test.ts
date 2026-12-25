import { describe, expect, it } from 'vitest';
import { dexNeeds, dexNewlyOpen, eggOf } from '../../src/domain/dex/dex';
import { MAP_COUNT } from '../../src/domain/maps';
import { defaultProfile, type Profile } from '../../src/domain/profile';
import { applyRoundResult } from '../../src/domain/progression/progression';
import { ISLAND_STAGES, PLAYABLE, type RoundResult } from '../../src/domain/stage/types';
import { giftDue, openGift, planGift } from '../../src/domain/tomorrow';
import { goalText } from '../../src/ui/goalText';
import { simulate } from '../../tools/sim-economy';

const NOW = '2026-12-20T03:00:00.000Z';
const fresh = (): Profile => defaultProfile('p', '나', NOW);
const round = (over: Partial<RoundResult> = {}): RoundResult =>
  ({
    stage: 'fishing',
    cleared: true,
    puzzles: 8,
    correct: 6,
    wrong: 2,
    hintsUsed: 1,
    stars: 2,
    coins: 12,
    answers: [],
    highlights: [],
    ...over,
  }) as RoundResult;

describe("[A5] 내일 예고 — tomorrow's map is a promise, not a deadline", () => {
  it('the first round promises a locked map of a game the child knows; later rounds keep the promise', () => {
    const a = applyRoundResult(fresh(), round(), NOW, PLAYABLE, -540);
    expect(a.newGift).toEqual({ day: '2026-12-20', stage: 'fishing', map: a.profile.maps.fishing });
    expect(a.profile.gift).toEqual(a.newGift);
    const b = applyRoundResult(a.profile, round({ stage: 'pizza' }), NOW, PLAYABLE, -540);
    expect(b.newGift).toBeUndefined();
    expect(b.profile.gift).toEqual(a.newGift);
  });

  it('opens exactly what was announced: not the same day, but tomorrow, or a year later just the same', () => {
    const p = applyRoundResult(fresh(), round(), NOW, PLAYABLE, -540).profile;
    const g = p.gift;
    if (!g) throw new Error('no promise');
    expect(giftDue(p, '2026-12-20')).toBeNull();
    expect(openGift(p, '2026-12-20')).toBe(p);
    // a clock set back opens nothing and loses nothing
    expect(openGift(p, '2026-12-01')).toBe(p);
    for (const day of ['2026-12-21', '2027-01-01', '2027-12-21']) {
      const q = openGift(p, day);
      expect(q.maps[g.stage]).toBe(g.map + 1);
      expect(q.gift).toBeNull();
      // once only
      expect(openGift(q, '2028-01-01')).toBe(q);
    }
  });

  it('a map the child opened alone meanwhile never closes and never counts twice: another one is promised', () => {
    const p = { ...fresh(), gift: { day: '2026-12-19', stage: 'fishing' as const, map: 1 } };
    p.maps = { ...p.maps, fishing: 3 };
    p.stageStats = { ...p.stageStats, fishing: { stars: 3, plays: 4, bestCorrect: 8 } };
    expect(openGift(p, '2026-12-25')).toBe(p);
    expect(planGift(p, '2026-12-25', PLAYABLE)).toEqual({ day: '2026-12-25', stage: 'fishing', map: 3 });
  });

  it('the date alone picks it, over open islands only, and with every map open there is nothing to announce', () => {
    const p = fresh();
    const picks = new Set<string>();
    for (let d = 1; d <= 28; d++) {
      const day = `2027-01-${String(d).padStart(2, '0')}`;
      const g = planGift(p, day, PLAYABLE);
      expect(planGift(p, day, PLAYABLE)).toEqual(g);
      expect(ISLAND_STAGES[1]).toContain(g?.stage);
      if (g) picks.add(g.stage);
    }
    expect(picks.size).toBeGreaterThan(3);
    for (const s of PLAYABLE) p.maps[s] = MAP_COUNT;
    expect(planGift(p, '2027-01-01', PLAYABLE)).toBeNull();
  });
});

describe('[A5] 알 부화 — by finished rounds only', () => {
  it('counts down round by round and hatches exactly the guest that the dex opens', () => {
    const at = (plays: number) => {
      const p = defaultProfile('p', 'kid', '2026-12-21T09:00:00.000Z');
      p.stageStats.frog.plays = plays;
      return p;
    };
    const last = dexNeeds('frog').at(-1) ?? 0;
    for (let plays = 0; plays < last + 3; plays++) {
      const egg = eggOf(at(plays), 'frog');
      expect(dexNewlyOpen(at(plays), at(plays + 1)).length).toBe(egg?.left === 1 ? 1 : 0);
      if (egg) {
        expect(egg.left).toBeGreaterThan(0);
        // the last round before it hatches shows the most cracks
        expect(egg.cracks).toBe(Math.max(0, 3 - egg.left));
      } else expect(plays).toBeGreaterThanOrEqual(last);
    }
  });
});

describe('[A5] 다음 목표 — every round of a simulated week ends with one', () => {
  it.each([0.7, 0.85])(
    '7 days at %f: a goal line after every round, a present for every next day',
    (acc) => {
      const days = new Set<number>();
      let rounds = 0;
      simulate(7, acc, 'goals', (o, day) => {
        rounds++;
        expect(goalText(o.next).trim().length).toBeGreaterThan(0);
        expect(o.next.kind).not.toBe('allDone');
        expect(o.profile.gift).not.toBeNull();
        days.add(day);
      });
      expect(days.size).toBe(7);
      expect(rounds).toBeGreaterThan(14);
    },
    60_000,
  );
});
