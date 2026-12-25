import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/domain/balance';
import {
  KEYRING_GROUPS,
  KEYRINGS,
  keyringsNewlyOpen,
  keyringsOpen,
  keyringsWorn,
  toggleKeyring,
  trophiesForKeyring,
  trophiesToKeyring,
} from '../../src/domain/keyrings';
import { defaultProfile } from '../../src/domain/profile';
import { applyRoundResult } from '../../src/domain/progression/progression';
import { PLAYABLE, type RoundResult } from '../../src/domain/stage/types';

const NOW = '2026-12-22T09:00:00.000Z';
const LAST = trophiesForKeyring(KEYRINGS.length - 1);
/** A child with this many trophies (and keyrings kept from before V3.1). */
const has = (total: number, keyrings = 0) => ({ trophies: { total }, kept: { dex: {}, keyrings, decor: 0 } });
/** Trophies for exactly n keyrings. */
const forRings = (n: number) => has(trophiesForKeyring(n - 1));

describe('[P1] 키링 40: 트로피를 모으면 정해진 순서로 열리고 닫히지 않음', () => {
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

  it('the first comes on the first day, the marks only rise, and none is out of reach', () => {
    const marks = KEYRINGS.map((_, k) => trophiesForKeyring(k));
    expect(marks[0]).toBeLessThanOrEqual(10);
    for (let k = 1; k < marks.length; k++) expect(marks[k]).toBeGreaterThan(marks[k - 1] as number);
    expect(LAST).toBeLessThanOrEqual(BALANCE.ranks.at(-1) ?? 0);
    expect(keyringsOpen(has(0))).toHaveLength(0);
    expect(keyringsOpen(has(LAST))).toHaveLength(40);
  });

  it('more trophies never close one (P2), and the newly open ones add up to the owned ones', () => {
    let seen: string[] = [];
    for (let n = 1; n <= LAST; n++) {
      seen = [...seen, ...keyringsNewlyOpen(has(n - 1), has(n)).map((r) => r.id)];
      expect(keyringsOpen(has(n))).toHaveLength(seen.length);
    }
    expect(seen).toEqual(KEYRINGS.map((r) => r.id));
  });

  it('[P2] the keyrings of an older save stay, and come only once', () => {
    expect(keyringsOpen(has(5, 27))).toHaveLength(27);
    expect(keyringsNewlyOpen(has(5, 27), has(trophiesForKeyring(20), 27))).toEqual([]);
    expect(keyringsNewlyOpen(has(5, 27), has(trophiesForKeyring(27), 27)).map((r) => r.id)).toEqual([
      KEYRINGS[27]?.id,
    ]);
    expect(trophiesToKeyring(KEYRINGS[26]?.id as string, has(5, 27))).toBe(0);
  });

  it('tells how many more trophies a keyring needs', () => {
    const id = KEYRINGS[20]?.id as string;
    expect(trophiesToKeyring(id, has(trophiesForKeyring(20) - 2))).toBe(2);
    expect(trophiesToKeyring(id, has(trophiesForKeyring(20)))).toBe(0);
    expect(trophiesToKeyring(id, has(LAST))).toBe(0);
  });
});

describe('[P1] 가방에 달기: 가진 것만, 6개까지, 떼어도 잃지 않음', () => {
  const ids = KEYRINGS.map((r) => r.id);
  it('hangs up to six, says when the bag is full, and takes off again', () => {
    let on: string[] = [];
    for (const id of ids.slice(0, BALANCE.keyrings.slots)) {
      const r = toggleKeyring(on, id, forRings(10));
      expect(r.did).toBe('on');
      on = r.on;
    }
    expect(on).toEqual(ids.slice(0, 6));
    const full = toggleKeyring(on, ids[6] as string, forRings(10));
    expect(full).toEqual({ on, did: 'full' });
    const off = toggleKeyring(on, ids[2] as string, forRings(10));
    expect(off.did).toBe('off');
    expect(off.on).toHaveLength(5);
    expect(toggleKeyring(off.on, ids[6] as string, forRings(10)).did).toBe('on');
  });

  it('one not owned yet (or unknown) cannot be hung, and a strange save is cleaned', () => {
    expect(toggleKeyring([], ids[9] as string, forRings(3))).toEqual({ on: [], did: 'locked' });
    expect(toggleKeyring([], 'nope', has(LAST)).did).toBe('locked');
    const worn = keyringsWorn([ids[0], ids[0], 'nope', ids[30], ids[1]] as string[], forRings(5));
    expect(worn.map((r) => r.id)).toEqual([ids[0], ids[1]]);
    expect(keyringsWorn(ids, has(LAST))).toHaveLength(6);
  });
});

describe('[P1] 판 결과: 트로피 눈금을 지나면 새 키링', () => {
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

  it('a round that passes a mark brings its keyring; the next one brings none', () => {
    const p = { ...defaultProfile('p', 'kid', NOW), trophies: { total: trophiesForKeyring(1) - 1 } };
    const first = applyRoundResult(p, round({}), NOW, PLAYABLE);
    expect(first.newKeyrings).toEqual([KEYRINGS[1]?.id]);
    expect(applyRoundResult(first.profile, round({}), NOW, PLAYABLE).newKeyrings).toEqual([]);
  });
});
