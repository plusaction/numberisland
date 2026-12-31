import { describe, expect, it } from 'vitest';
import { BADGE_KINDS, badgeId, badgesEarned, newBadges, stageBadges } from '../../src/domain/badges';
import { BALANCE } from '../../src/domain/balance';
import {
  DECOR,
  DECOR_PER_ISLAND,
  dailyCourse,
  dailyDone,
  dayKey,
  decorOn,
  decorOpen,
  feedFriend,
  friendSize,
  friendStage,
  friendWear,
  newestDecor,
  nextDecor,
  nextWear,
  snacksLeft,
  treatAt,
} from '../../src/domain/meta';
import { defaultProfile } from '../../src/domain/profile';
import { applyRoundResult } from '../../src/domain/progression/progression';
import { islandOf, PLAYABLE, type RoundResult, STAGE_IDS } from '../../src/domain/stage/types';
import { ko } from '../../src/i18n/ko';

const round = (over: Partial<RoundResult>): RoundResult =>
  ({
    stage: 'fishing',
    cleared: true,
    puzzles: 8,
    correct: 8,
    wrong: 0,
    hintsUsed: 0,
    stars: 3,
    coins: 16,
    answers: [],
    highlights: [],
    ...over,
  }) as RoundResult;

describe('[M1] 도전 배지', () => {
  it('three per stage; earned from the round, kept for good, never for an unfinished round', () => {
    expect(badgesEarned(round({ cleared: false }))).toEqual([]);
    expect(badgesEarned(round({}))).toEqual(['fishing.noHint', 'fishing.perfect']);
    expect(badgesEarned(round({ highlights: ['goldenFish'] }))).toContain('fishing.special');
    expect(badgesEarned(round({ hintsUsed: 2, wrong: 1, stars: 1 }))).toEqual([]);
    expect(badgesEarned(round({ stage: 'bomb' }))).toContain('bomb.special'); // no highlight: three stars
    expect(newBadges(['fishing.noHint'], round({}))).toEqual(['fishing.perfect']);
    for (const s of STAGE_IDS) expect(stageBadges([], s)).toHaveLength(BADGE_KINDS.length);
  });

  it('a round adds its new badges to the profile and reports them once', () => {
    const p0 = defaultProfile('p', '나', '2026-11-16T03:00:00.000Z');
    const a = applyRoundResult(p0, round({}), '2026-11-16T03:10:00.000Z', PLAYABLE, -540);
    expect(a.newBadges).toEqual(['fishing.noHint', 'fishing.perfect']);
    expect(a.profile.badges).toEqual(a.newBadges);
    const b = applyRoundResult(a.profile, round({}), '2026-11-16T03:20:00.000Z', PLAYABLE, -540);
    expect(b.newBadges).toEqual([]);
    expect(b.profile.badges).toEqual(a.profile.badges);
    expect(badgeId('race', 'special')).toBe('race.special');
  });
});

describe('[M2] 섬 꾸미기 · 괴물 친구', () => {
  it('decorations open in order as coins grow (coins are never spent)', () => {
    expect(BALANCE.decorAt.length).toBe(DECOR.length);
    const at = (coins: number, decor = 0) => ({
      economy: { coins, snacks: 0 },
      kept: { dex: {}, keyrings: 0, decor },
    });
    expect(decorOpen(at(0))).toBe(0);
    expect(decorOpen(at(BALANCE.decorAt[0]))).toBe(1);
    expect(decorOpen(at(1_000_000))).toBe(DECOR.length);
    expect(nextDecor(at(0))).toEqual({ id: 'flags', at: BALANCE.decorAt[0] });
    expect(nextDecor(at(1_000_000))).toBeNull();
    // [P2] ones open before V3.1 stay, and the next goal is the first closed one
    expect(decorOpen(at(0, 12))).toBe(12);
    expect(nextDecor(at(0, 12))?.at).toBe(Math.min(...BALANCE.decorAt.slice(12)));
    // [v4.0] every island's ten have their own rising marks, and no two of all forty open at once
    for (const i of [1, 2, 3, 4] as const) {
      const marks = BALANCE.decorAt.slice((i - 1) * DECOR_PER_ISLAND, i * DECOR_PER_ISLAND);
      expect(marks).toEqual([...marks].sort((x, y) => x - y));
      expect(marks).toHaveLength(DECOR_PER_ISLAND);
      expect(decorOn(at(1_000_000), i)).toBe(DECOR_PER_ISLAND);
      expect(decorOn(at(0), i)).toBe(0);
    }
    expect(new Set(BALANCE.decorAt).size).toBe(DECOR.length);
    expect(newestDecor(at(0))).toBeNull();
    expect(newestDecor(at(BALANCE.decorAt[20]))).toEqual({ id: DECOR[20], island: 3 });
  });

  it('feeding uses a snack from the bag, never more than earned; the friend grows at the set marks', () => {
    let p = { economy: { coins: 0, snacks: 2 }, friendFed: 0 };
    expect(snacksLeft(p)).toBe(2);
    p = feedFriend(feedFriend(feedFriend(p)));
    expect(p.friendFed).toBe(2);
    expect(p.economy.snacks).toBe(2); // earned snacks are a record, not a wallet
    expect(snacksLeft(p)).toBe(0);
    expect(friendStage(0)).toBe(0);
    expect(friendStage(BALANCE.evolution.stage2)).toBe(1);
    expect(friendStage(BALANCE.evolution.stage3)).toBe(2);
  });
});

describe('[P3] [M3] 오늘의 모험', () => {
  it('three different stages, the same all day, different on other days', () => {
    const a = dailyCourse('2026-11-16', PLAYABLE);
    expect(a).toHaveLength(3);
    expect(new Set(a).size).toBe(3);
    expect(dailyCourse('2026-11-16', PLAYABLE)).toEqual(a);
    const days = new Set(
      Array.from({ length: 30 }, (_, i) =>
        dailyCourse(`2026-11-${String(i + 1).padStart(2, '0')}`, PLAYABLE).join(),
      ),
    );
    expect(days.size).toBeGreaterThan(10);
  });

  it('every day of the year, a child on the first island can finish the course and gets the stamp', () => {
    for (let i = 0; i < 365; i++) {
      const day = dayKey(new Date(Date.UTC(2026, 0, 1 + i, 3)).toISOString(), -540);
      const course = dailyCourse(day, PLAYABLE);
      expect(course.map(islandOf)).toEqual([1, 1, 1]);
      let p = defaultProfile('p', '나', `${day}T00:00:00.000Z`);
      const stamps = course.map((stage) => {
        const o = applyRoundResult(p, round({ stage }), `${day}T03:00:00.000Z`, PLAYABLE, -540);
        p = o.profile;
        return o.stamped;
      });
      expect(stamps, day).toEqual([false, false, true]);
    }
  });

  it('the local day decides (Korea is UTC+9); the stamp comes once, when the third stage is finished', () => {
    expect(dayKey('2026-11-15T16:30:00.000Z', -540)).toBe('2026-11-16');
    expect(dayKey('2026-11-15T14:30:00.000Z', -540)).toBe('2026-11-15');
    const day = '2026-11-16';
    const course = dailyCourse(day, PLAYABLE);
    let p = defaultProfile('p', '나', '2026-11-16T00:00:00.000Z');
    const stamps: boolean[] = [];
    course.forEach((stage, i) => {
      const o = applyRoundResult(p, round({ stage }), `2026-11-16T0${i + 1}:00:00.000Z`, PLAYABLE, -540);
      stamps.push(o.stamped);
      p = o.profile;
    });
    expect(stamps).toEqual([false, false, true]);
    expect(p.stamps).toEqual([day]);
    expect(dailyDone(course, p, day, -540)).toEqual([true, true, true]);
    // playing one of them again the same day does not stamp twice; the next day starts fresh
    const again = applyRoundResult(
      p,
      round({ stage: course[0] as (typeof PLAYABLE)[number] }),
      '2026-11-16T09:00:00.000Z',
      PLAYABLE,
      -540,
    );
    expect(again.stamped).toBe(false);
    expect(again.profile.stamps).toEqual([day]);
    expect(dailyDone(dailyCourse('2026-11-17', PLAYABLE), p, '2026-11-17', -540).every(Boolean)).toBe(false);
  });
});

describe('[G7] 먹이를 주면 언제나 달라진다 (D157)', () => {
  it('every snack changes the fruit colour, and until it is grown the size too', () => {
    for (let n = 1; n < 60; n++) {
      expect(treatAt(n)).not.toBe(treatAt(n - 1));
      expect(friendSize(n)).toBeGreaterThanOrEqual(friendSize(n - 1));
      if (n <= BALANCE.evolution.stage3) expect(friendSize(n)).toBeGreaterThan(friendSize(n - 1));
    }
    expect(friendSize(0)).toBeCloseTo(0.75);
    expect(friendSize(BALANCE.evolution.stage2)).toBeCloseTo(0.92);
    expect(friendSize(1000)).toBeCloseTo(1.1);
  });
  it('things to wear come at their marks and never go; the way to the next fills up one by one', () => {
    expect(ko.friend.got).toHaveLength(BALANCE.friendWear.length);
    expect(ko.friend.treats).toHaveLength(6);
    for (let n = 0; n < 60; n++) {
      expect(friendWear(n + 1)).toBeGreaterThanOrEqual(friendWear(n));
      const way = nextWear(n);
      if (!way) expect(friendWear(n)).toBe(BALANCE.friendWear.length);
      else {
        expect(way.have).toBeLessThan(way.need);
        expect(friendWear(n + 1) > friendWear(n)).toBe(way.have + 1 === way.need);
      }
    }
  });
});
