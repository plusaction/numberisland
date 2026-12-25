import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/domain/balance';
import { DEX, dexNewlyOpen, dexOpen, dexOpenFor, dexRoundsToNext } from '../../src/domain/dex/dex';
import { silhouette, silhouetteDiff } from '../../src/domain/dex/shapes';
import { defaultProfile } from '../../src/domain/profile';
import { applyRoundResult } from '../../src/domain/progression/progression';
import { PLAYABLE, type RoundResult, STAGE_IDS, type StageId } from '../../src/domain/stage/types';

const NOW = '2026-12-21T09:00:00.000Z';

const statsWith = (plays: Partial<Record<StageId, number>>) =>
  Object.fromEntries(STAGE_IDS.map((s) => [s, { plays: plays[s] ?? 0 }])) as Record<
    StageId,
    { plays: number }
  >;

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
  it('a stage opens its guests at the set round counts, in order', () => {
    const [a, b, c] = BALANCE.dex.plays;
    expect(dexOpenFor(0)).toBe(0);
    expect(dexOpenFor(a)).toBe(1);
    expect(dexOpenFor(b - 1)).toBe(1);
    expect(dexOpenFor(b)).toBe(2);
    expect(dexOpenFor(c)).toBe(3);
    expect(dexOpenFor(c + 100)).toBe(3);
  });

  it('more rounds never close a guest (monotone over every count)', () => {
    let prev = 0;
    for (let p = 0; p < 30; p++) {
      const n = dexOpenFor(p);
      expect(n).toBeGreaterThanOrEqual(prev);
      prev = n;
    }
  });

  it('the newly opened guests are exactly the step between two counts', () => {
    expect(dexNewlyOpen('pizza', 0, 1).map((e) => e.id)).toEqual(['pizza.0']);
    expect(dexNewlyOpen('pizza', 1, 2)).toEqual([]);
    expect(dexNewlyOpen('pizza', 2, 3).map((e) => e.id)).toEqual(['pizza.1']);
    expect(dexNewlyOpen('pizza', 0, 6).map((e) => e.id)).toEqual(['pizza.0', 'pizza.1', 'pizza.2']);
  });

  it('open guests come from each stage on its own; rounds to the next guest count down', () => {
    const open = dexOpen(statsWith({ bomb: 3, frog: 1 })).map((e) => e.id);
    expect(open).toEqual(['bomb.0', 'bomb.1', 'frog.0']);
    expect(dexRoundsToNext(0)).toBe(1);
    expect(dexRoundsToNext(1)).toBe(2);
    expect(dexRoundsToNext(5)).toBe(1);
    expect(dexRoundsToNext(6)).toBeNull();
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

  it('the 1st, 3rd and 6th finished rounds of a stage each meet its next guest; others meet none', () => {
    let p = defaultProfile('p', 'kid', NOW);
    const met: string[][] = [];
    for (let i = 0; i < 7; i++) {
      const out = applyRoundResult(p, round({}), NOW, PLAYABLE);
      met.push(out.newDex);
      p = out.profile;
    }
    expect(met).toEqual([['fishing.0'], [], ['fishing.1'], [], [], ['fishing.2'], []]);
    expect(dexOpen(p.stageStats).map((e) => e.id)).toEqual(['fishing.0', 'fishing.1', 'fishing.2']);
  });

  it('an unfinished-looking round (0 stars) still counts: the friend is for playing, not for winning', () => {
    const out = applyRoundResult(
      defaultProfile('p', 'kid', NOW),
      round({ stage: 'frog', cleared: false, stars: 0 }),
      NOW,
      PLAYABLE,
    );
    expect(out.newDex).toEqual(['frog.0']);
  });
});
