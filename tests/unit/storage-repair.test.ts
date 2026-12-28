import { describe, expect, it } from 'vitest';
import { FAVORS } from '../../src/domain/favors';
import { defaultProfile, PROFILE_VERSION, type Profile } from '../../src/domain/profile';
import { parseProfile } from '../../src/infra/storage/schema';
import { exportProfiles, importProfiles } from '../../src/infra/storage/store';

const NOW = '2026-12-23T00:00:00.000Z';
type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Path = (string | number)[];

/** A save with something in every field, so that every kind of damage has something to lose. */
function rich(): Profile {
  const p = structuredClone(defaultProfile('kid-1', '토리', NOW));
  p.placementDone = true;
  p.economy = { coins: 321, snacks: 7 };
  p.trophies.total = 42;
  p.stageStats.fishing = { stars: 3, plays: 9, bestCorrect: 8, lastPlayed: NOW };
  p.maps.fishing = 4;
  p.tutorialSeen.fishing = true;
  p.firsts = ['ADD_CARRY'];
  p.toys = ['a', 'b'];
  p.bombEasyStep = 3;
  p.badges = ['fishing.noHint', 'bomb.star3'];
  p.friendFed = 12;
  p.decorSeen = 5;
  p.stamps = ['2026-12-20', '2026-12-21'];
  p.lastIsland = 2;
  p.island2Seen = true;
  p.notebookDone = ['q1', 'q2'];
  p.keyringsOn = ['k1'];
  p.grown.ADD_CARRY = 14;
  p.rightDays = [
    { d: '2026-12-20', n: 5 },
    { d: '2026-12-21', n: 6 },
  ];
  p.gift = { day: '2026-12-22', stage: 'fishing', map: 2 };
  p.festivals[1] = { held: 2, worn: 1 };
  p.favors[1] = { done: 3, from: 4 };
  for (const f of FAVORS[1]) p.stageStats[f.stage].plays = Math.max(9, p.stageStats[f.stage].plays);
  p.dailyPlayMs = { date: '2026-12-22', ms: 1000 };
  p.adaptive.mastery.ADD_CARRY = 0.7;
  p.history = [1, 2].map((n) => ({
    qid: `q${n}`,
    skill: 'ADD_CARRY' as const,
    level: p.adaptive.level,
    correct: true,
    hints: 0,
    ms: 900,
    given: 12,
    answer: 12,
    at: NOW,
    stage: 'fishing' as const,
  }));
  return p;
}

const plain = (p: unknown) => JSON.parse(JSON.stringify(p)) as { [k: string]: Json };
const isBox = (x: Json | undefined): x is Json[] | { [k: string]: Json } =>
  typeof x === 'object' && x !== null;

/** Every place in the save, branches and leaves. */
function places(x: Json, at: Path = []): Path[] {
  if (!isBox(x)) return [at];
  const keys = Array.isArray(x) ? x.map((_, i) => i) : Object.keys(x);
  return [
    ...(at.length ? [at] : []),
    ...keys.flatMap((k) => places((x as Record<string | number, Json>)[k] as Json, [...at, k])),
  ];
}
const get = (x: Json, path: Path): Json | undefined =>
  path.reduce<Json | undefined>(
    (o, k) => (isBox(o) ? (o as Record<string | number, Json>)[k] : undefined),
    x,
  );
function set(x: Json, path: Path, value: Json | undefined) {
  const box = get(x, path.slice(0, -1)) as Record<string | number, Json>;
  const k = path.at(-1) as string | number;
  if (value === undefined) delete box[k];
  else box[k] = value;
}

/** Everything outside the damaged place is as it was. Inside a list the damage may cost only its own entry. */
function expectRestKept(before: Json, after: Json, damaged: Path, name: string) {
  const list = damaged.findIndex((k) => typeof k === 'number');
  // tomorrow's map is one promise: half a promise is dropped whole, and the next round makes a new one
  if (damaged[0] === 'gift') damaged = ['gift'];
  // a favour never waits longer than the rounds that are left in the save
  const lost = damaged[0] === 'stageStats';
  const unit = list >= 0 ? damaged.slice(0, list) : damaged;
  for (const p of places(before)) {
    if (isBox(get(before, p)) || unit.every((k, i) => p[i] === k)) continue;
    if (lost && p[0] === 'favors' && p[2] === 'from') {
      expect(get(after, p)).toBeLessThanOrEqual(get(before, p) as number);
      continue;
    }
    expect(get(after, p), `${name}: ${p.join('.')}`).toEqual(get(before, p));
  }
  if (list < 0) return;
  const entry = damaged[list] as number;
  const was = get(before, unit) as Json[];
  const now = get(after, unit) as Json[];
  for (const [i, x] of was.entries())
    if (i !== entry) expect(now, `${name}: other entries`).toContainEqual(x);
}

describe('[P4] 저장 데이터: 필드마다 망가뜨려 보기 (V3 6.4)', () => {
  const good = plain(rich());

  it('the full save is valid as it is', () => {
    const { profile, repaired } = parseProfile(structuredClone(good), NOW, -540);
    expect(repaired).toEqual([]);
    expect(plain(profile)).toEqual(good);
  });

  it('any one broken place costs at most that place, whatever is in it', () => {
    const bad: (Json | undefined)[] = [undefined, null, 'x'.repeat(200), -3, 9999, 0.5, true, {}, []];
    for (const path of places(good)) {
      if (path[0] === 'version') continue;
      for (const value of bad) {
        const hurt = structuredClone(good);
        set(hurt, path, value);
        const { profile } = parseProfile(hurt, NOW, -540);
        expectRestKept(
          good,
          plain(profile),
          path,
          `${path.join('.')} = ${JSON.stringify(value)?.slice(0, 12)}`,
        );
      }
    }
  });

  it('a number past its top goes to the top, not back to the start (P2)', () => {
    const hurt = structuredClone(rich());
    hurt.maps.fishing = 6;
    hurt.stageStats.fishing.stars = 4 as never;
    hurt.festivals[1].held = 8;
    hurt.bombEasyStep = 4.6;
    hurt.adaptive.mastery.ADD_CARRY = 1.2;
    hurt.settings.numberStep = 9 as never;
    hurt.lastIsland = 9 as never;
    const { profile } = parseProfile(hurt, NOW, -540);
    expect(profile.maps.fishing).toBe(5);
    expect(profile.stageStats.fishing.stars).toBe(3);
    expect(profile.festivals[1].held).toBe(3);
    expect(profile.bombEasyStep).toBe(4);
    expect(profile.adaptive.mastery.ADD_CARRY).toBe(1);
    // chosen, not earned: back to the gentle default
    expect(profile.settings.numberStep).toBe(1);
    expect(profile.lastIsland).toBe(1);
  });

  it('a broken field in a save of any older version never takes the earned things with it', () => {
    /** Fields each version brought (index = the version that added them). */
    const added: Record<number, string[]> = {
      1: ['firsts'],
      2: ['toys'],
      3: ['bombEasyStep'],
      4: ['badges', 'friendFed', 'decorSeen', 'stamps'],
      6: ['maps'],
      7: ['lastIsland', 'island2Seen'],
      10: ['notebookDone'],
      11: ['island3Seen'],
      12: ['keyringsOn'],
      13: ['grown', 'rightDays'],
      14: ['gift'],
      15: ['festivals'],
      16: ['island4Seen'],
      17: ['kept'],
      18: ['favors'],
    };
    for (let version = 1; version < PROFILE_VERSION; version++) {
      const old = structuredClone(good);
      old.version = version;
      for (const [at, keys] of Object.entries(added))
        if (Number(at) > version) for (const k of keys) delete old[k];
      const kept = Object.keys(old).filter((k) => k !== 'version' && k !== 'settings');
      for (const broken of ['', ...kept]) {
        const hurt = structuredClone(old);
        if (broken) hurt[broken] = 'broken';
        const now = plain(parseProfile(hurt, NOW, -540).profile);
        expect(now.version).toBe(PROFILE_VERSION);
        for (const k of kept)
          if (k !== broken) expect(now[k], `v${version}, broken ${broken}: ${k}`).toEqual(old[k]);
      }
    }
  });

  it('download → open again gives the same save, also for one that had to be repaired', async () => {
    const trip = async (p: Profile) => (await importProfiles(await exportProfiles([p])))[0];
    expect(plain(await trip(rich()))).toEqual(good);
    const hurt = structuredClone(good);
    hurt.toys = 'broken';
    const fixed = parseProfile(hurt, NOW, -540).profile;
    expect(plain(await trip(fixed))).toEqual(plain(fixed));
  });
});
