import { describe, expect, it } from 'vitest';
import {
  DEX,
  dexNeeds,
  dexNewlyOpen,
  dexOpen,
  dexOpenFor,
  dexRoundsFor,
  eggOf,
} from '../../src/domain/dex/dex';
import { silhouette, silhouetteDiff } from '../../src/domain/dex/shapes';
import { defaultProfile } from '../../src/domain/profile';
import { applyRoundResult } from '../../src/domain/progression/progression';
import { PLAYABLE, type RoundResult, STAGE_IDS, type StageId } from '../../src/domain/stage/types';

const NOW = '2026-12-21T09:00:00.000Z';

const played = (plays: Partial<Record<StageId, number>>, dex: Partial<Record<StageId, number>> = {}) => {
  const p = defaultProfile('p', 'kid', NOW);
  for (const [k, n] of Object.entries(plays)) p.stageStats[k as StageId].plays = n;
  return { ...p, kept: { ...p.kept, dex } };
};

describe('[F2] 괴물 도감 72: 흑백 실루엣이 쌍마다 다름', () => {
  it('72 guests, three per stage, unique ids and unique shapes', () => {
    expect(DEX).toHaveLength(72);
    expect(new Set(DEX.map((e) => e.id)).size).toBe(72);
    for (const s of STAGE_IDS) expect(DEX.filter((e) => e.stage === s)).toHaveLength(3);
    const keys = DEX.map((e) => `${e.look.body}/${e.look.top}/${e.look.side}/${e.look.low}`);
    expect(new Set(keys).size).toBe(72);
  });

  it('every pair of silhouettes differs by at least 12% (closest pair)', () => {
    const sil = DEX.map((e) => silhouette(e.look));
    let min = 1;
    for (let i = 0; i < sil.length; i++)
      for (let j = i + 1; j < sil.length; j++)
        min = Math.min(min, silhouetteDiff(sil[i] as Uint8Array, sil[j] as Uint8Array));
    expect(min).toBeGreaterThanOrEqual(0.12);
  });

  it('a silhouette is a real shape: not empty, inside the frame, the same every time', () => {
    for (const e of DEX) {
      const m = silhouette(e.look);
      const filled = m.reduce((s, v) => s + v, 0);
      expect(filled).toBeGreaterThan(m.length * 0.12);
      expect(filled).toBeLessThan(m.length * 0.6);
      expect(silhouetteDiff(m, silhouette(e.look))).toBe(0);
    }
  });
});

describe('[P1] 도감은 판을 끝낼 때 정해진 순서로 열리고 닫히지 않음', () => {
  it.each(['pizza', 'frog', 'parcel', 'shells'] as const)(
    '%s opens its guests at the set round counts',
    (st) => {
      const [a = 0, b = 0, c = 0] = dexNeeds(st);
      expect(
        [0, a - 1, a, b - 1, b, c - 1, c, c + 100].map((n) => dexOpenFor(played({ [st]: n }), st)),
      ).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
    },
  );

  it('the first island hands out a friend on the very first round, the others take a few', () => {
    expect(dexNeeds('pizza')[0]).toBe(1);
    expect(dexNeeds('frog')[0]).toBeGreaterThan(1);
  });

  it('more rounds never close a guest (monotone over every count)', () => {
    let prev = 0;
    for (let n = 0; n < 30; n++) {
      const open = dexOpenFor(played({ frog: n }), 'frog');
      expect(open).toBeGreaterThanOrEqual(prev);
      prev = open;
    }
  });

  it('[P2] what was met before V3.1 stays met, and is not met a second time', () => {
    const [, b = 0, c = 0] = dexNeeds('pizza');
    const old = played({ pizza: 3 }, { pizza: 2 });
    expect(dexOpen(old).map((e) => e.id)).toEqual(['pizza.0', 'pizza.1']);
    expect(dexNewlyOpen(played({ pizza: b - 1 }, { pizza: 2 }), played({ pizza: b }, { pizza: 2 }))).toEqual(
      [],
    );
    expect(eggOf(old, 'pizza')?.left).toBe(c - 3);
    expect(eggOf(played({ pizza: 6 }, { pizza: 3 }), 'pizza')).toBeNull();
  });

  it('rounds to a guest count down to 0', () => {
    const third = DEX.find((e) => e.id === 'pizza.2') as (typeof DEX)[number];
    const c = dexNeeds('pizza')[2] ?? 0;
    expect(dexRoundsFor(third, played({}))).toBe(c);
    expect(dexRoundsFor(third, played({ pizza: c - 1 }))).toBe(1);
    expect(dexRoundsFor(third, played({ pizza: c }))).toBe(0);
  });
});

describe('[P1] 판 결과가 새 도감 친구를 알려 줌', () => {
  const round = (over: Partial<RoundResult>): RoundResult =>
    ({
      stage: 'fishing',
      cleared: true,
      puzzles: 8,
      correct: 5,
      wrong: 3,
      hintsUsed: 2,
      stars: 1,
      coins: 5,
      answers: [],
      highlights: [],
      ...over,
    }) as RoundResult;

  it('exactly the set rounds of a stage each meet its next guest; the rounds between meet none', () => {
    let p = defaultProfile('p', 'kid', NOW);
    const met: Record<number, string[]> = {};
    for (let i = 1; i <= 20; i++) {
      const out = applyRoundResult(p, round({}), NOW, PLAYABLE);
      if (out.newDex.length) met[i] = out.newDex;
      p = out.profile;
    }
    expect(met).toEqual(Object.fromEntries(dexNeeds('fishing').map((n, k) => [n, [`fishing.${k}`]])));
  });

  it('an unfinished-looking round (0 stars) still counts: the friend is for playing, not for winning', () => {
    const out = applyRoundResult(
      defaultProfile('p', 'kid', NOW),
      round({ stage: 'pizza', cleared: false, stars: 0 }),
      NOW,
      PLAYABLE,
    );
    expect(out.newDex).toEqual(['pizza.0']);
  });
});
