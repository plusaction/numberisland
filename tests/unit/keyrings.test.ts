import { describe, expect, it } from 'vitest';
import { BADGE_KINDS } from '../../src/domain/badges';
import { BALANCE } from '../../src/domain/balance';
import {
  badgesForKeyring,
  badgesToKeyring,
  KEYRING_GROUPS,
  KEYRINGS,
  keyringsNewlyOpen,
  keyringsOpen,
  keyringsWorn,
  toggleKeyring,
} from '../../src/domain/keyrings';
import { defaultProfile } from '../../src/domain/profile';
import { applyRoundResult } from '../../src/domain/progression/progression';
import { PLAYABLE, type RoundResult, STAGE_IDS } from '../../src/domain/stage/types';

const NOW = '2026-12-22T09:00:00.000Z';
const ALL = STAGE_IDS.length * BADGE_KINDS.length;

describe('[P1] 키링 40: 배지를 모으면 정해진 순서로 열리고 닫히지 않음', () => {
  it('40 keyrings, ten per group, every id different', () => {
    expect(KEYRINGS).toHaveLength(40);
    expect(new Set(KEYRINGS.map((r) => r.id)).size).toBe(40);
    for (const g of KEYRING_GROUPS)
      expect(
        KEYRINGS.filter((r) => r.group === g)
          .map((r) => r.n)
          .sort((a, b) => a - b),
      ).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('the first badge gives the first keyring, the marks only rise, and all the badges give all 40', () => {
    const marks = KEYRINGS.map((_, k) => badgesForKeyring(k));
    expect(marks[0]).toBe(1);
    for (let k = 1; k < marks.length; k++) expect(marks[k]).toBeGreaterThan(marks[k - 1] as number);
    expect(marks.at(-1)).toBeLessThanOrEqual(ALL);
    expect(keyringsOpen(0)).toHaveLength(0);
    expect(keyringsOpen(ALL)).toHaveLength(40);
  });

  it('more badges never close one (P2), and the newly open ones add up to the owned ones', () => {
    let seen: string[] = [];
    for (let b = 1; b <= ALL; b++) {
      seen = [...seen, ...keyringsNewlyOpen(b - 1, b).map((r) => r.id)];
      expect(keyringsOpen(b).map((r) => r.id)).toEqual(seen);
    }
    expect(keyringsNewlyOpen(0, 3)).toHaveLength(3);
    expect(keyringsNewlyOpen(5, 5)).toHaveLength(0);
  });

  it('tells how many more badges a keyring needs', () => {
    const id = KEYRINGS[20]?.id as string;
    expect(badgesToKeyring(id, 20)).toBe(2);
    expect(badgesToKeyring(id, 22)).toBe(0);
    expect(badgesToKeyring(id, 60)).toBe(0);
  });
});

describe('[P1] 가방에 달기: 가진 것만, 6개까지, 떼어도 잃지 않음', () => {
  const ids = KEYRINGS.map((r) => r.id);
  it('hangs up to six, says when the bag is full, and takes off again', () => {
    let on: string[] = [];
    for (const id of ids.slice(0, BALANCE.keyrings.slots)) {
      const r = toggleKeyring(on, id, 10);
      expect(r.did).toBe('on');
      on = r.on;
    }
    expect(on).toEqual(ids.slice(0, 6));
    const full = toggleKeyring(on, ids[6] as string, 10);
    expect(full).toEqual({ on, did: 'full' });
    const off = toggleKeyring(on, ids[2] as string, 10);
    expect(off.did).toBe('off');
    expect(off.on).toHaveLength(5);
    expect(toggleKeyring(off.on, ids[6] as string, 10).did).toBe('on');
  });

  it('one not owned yet (or unknown) cannot be hung, and a strange save is cleaned', () => {
    expect(toggleKeyring([], ids[9] as string, 3)).toEqual({ on: [], did: 'locked' });
    expect(toggleKeyring([], 'nope', 60).did).toBe('locked');
    const worn = keyringsWorn([ids[0], ids[0], 'nope', ids[30], ids[1]] as string[], 5);
    expect(worn.map((r) => r.id)).toEqual([ids[0], ids[1]]);
    expect(keyringsWorn(ids, 60)).toHaveLength(6);
  });
});

describe('[P1] 판 결과: 새 배지만큼 새 키링', () => {
  const round = (over: Partial<RoundResult>) =>
    ({
      stage: 'frog',
      cleared: true,
      puzzles: 8,
      correct: 8,
      wrong: 0,
      hintsUsed: 0,
      stars: 3,
      coins: 5,
      answers: [],
      highlights: [],
      ...over,
    }) as RoundResult;

  it('a round with three new badges brings three keyrings; the same round again brings none', () => {
    const first = applyRoundResult(defaultProfile('p', 'kid', NOW), round({}), NOW, PLAYABLE);
    expect(first.newBadges).toHaveLength(3);
    expect(first.newKeyrings).toEqual(KEYRINGS.slice(0, 3).map((r) => r.id));
    const again = applyRoundResult(first.profile, round({}), NOW, PLAYABLE);
    expect(again.newKeyrings).toEqual([]);
    const none = applyRoundResult(first.profile, round({ cleared: false, stars: 0 }), NOW, PLAYABLE);
    expect(none.newKeyrings).toEqual([]);
  });
});
