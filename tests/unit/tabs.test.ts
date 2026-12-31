import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mergeProfiles } from '../../src/domain/merge';
import { type AnswerLog, defaultProfile, PROFILE_VERSION, type Profile } from '../../src/domain/profile';
import { createRng } from '../../src/domain/rng/rng';
import { parseProfile } from '../../src/infra/storage/schema';
import { createSaver, openStore } from '../../src/infra/storage/store';
import { keepTabsTogether } from '../../src/infra/storage/tabs';

const open: { dispose(): void }[] = [];
afterEach(async () => {
  for (const t of open.splice(0)) t.dispose();
  // a device holds three children at most
  const db = await openStore();
  for (const p of await db.listProfiles()) await db.deleteProfile(p.id);
});

/** A tab as `bootApp` wires it. */
async function tab(p: Profile, delay = 5) {
  const db = await openStore();
  let mine = p;
  const saver = createSaver(db, delay, undefined, (sent, onDisk) => tabs.saved(sent, onDisk));
  saver.saw(p);
  const tabs = keepTabsTogether({
    db,
    saver,
    current: () => mine,
    adopt: (x) => {
      mine = x;
    },
  });
  open.push(tabs, saver);
  return {
    get gems() {
      return mine.economy.coins;
    },
    earn(n: number) {
      mine = { ...mine, economy: { ...mine.economy, coins: mine.economy.coins + n } };
      saver.save(mine);
    },
    get profile() {
      return mine;
    },
    change(f: (p: Profile) => Profile) {
      mine = f(mine);
      saver.save(mine);
    },
    look: tabs.look,
    saver,
  };
}

const disk = async (id: string) => (await (await openStore()).getProfile(id)) as Profile;

describe('[V3.1 5.1] 두 탭', () => {
  it('(가) both win something within the same moment: both gains are there, on the disk and in both tabs', async () => {
    const p = defaultProfile('both', '별', '2026-12-25T00:00:00.000Z');
    await (await openStore()).putProfile(p);
    const [a, b] = [await tab(p, 30), await tab(p, 60)];
    a.earn(7);
    b.earn(30);
    await vi.waitFor(() => expect([a.gems, b.gems]).toEqual([37, 37]));
    expect((await disk('both')).economy.coins).toBe(37);
  });

  it('(나) a hidden tab writes late, after the other has finished a round', async () => {
    const p = defaultProfile('late', '별', '2026-12-25T00:00:00.000Z');
    await (await openStore()).putProfile(p);
    const [a, b] = [await tab(p, 400), await tab(p, 5)];
    a.earn(7);
    b.change((x) => ({ ...x, economy: { ...x.economy, coins: 30 }, trophies: { total: 5 } }));
    await a.saver.flush();
    await b.saver.flush();
    await vi.waitFor(() => expect([a.gems, b.gems]).toEqual([37, 37]));
    expect((await disk('late')).trophies.total).toBe(5);
  });

  it('(다) yesterday’s tab opens its present before it has looked: a day of the other tab stays', async () => {
    const p = {
      ...defaultProfile('old', '별', '2026-12-25T00:00:00.000Z'),
      gift: { day: '2026-12-24', stage: 'bee' as const, map: 1 },
    };
    await (await openStore()).putProfile(p);
    const a = await tab(p, 20);
    // the other tab's day, saved without this one hearing of it
    await (await openStore()).putProfile({
      ...p,
      economy: { coins: 200, snacks: 3 },
      trophies: { total: 30 },
      badges: ['bee.gold'],
    });
    const looking = a.look();
    a.change((x) => ({ ...x, gift: null, badges: ['fishing.gold'] }));
    await looking;
    await a.saver.flush();
    const d = await disk('old');
    expect([d.economy.coins, d.economy.snacks, d.trophies.total, d.gift]).toEqual([200, 3, 30, null]);
    expect([...d.badges].sort()).toEqual(['bee.gold', 'fishing.gold']);
    expect(a.profile.trophies.total).toBe(30);
  });

  it('what is won while a merging write is on its way is kept too', async () => {
    const p = defaultProfile('mid', '별', '2026-12-25T00:00:00.000Z');
    await (await openStore()).putProfile(p);
    const a = await tab(p, 5);
    await (await openStore()).putProfile({ ...p, economy: { coins: 100, snacks: 0 } });
    a.earn(1);
    const writing = a.saver.flush();
    a.earn(2);
    await writing;
    await a.saver.flush();
    expect([a.gems, (await disk('mid')).economy.coins]).toEqual([103, 103]);
  });

  it('merging alone changes nothing when only one side has moved, and never takes anything away', () => {
    const base = defaultProfile('m', '별', '2026-12-25T00:00:00.000Z');
    const mine: Profile = {
      ...base,
      economy: { coins: 12, snacks: 1 },
      settings: { ...base.settings, tts: false },
      keyringsOn: ['x'],
    };
    const theirs: Profile = {
      ...base,
      economy: { coins: 5, snacks: 0 },
      settings: { ...base.settings, haptics: false },
      toys: ['bear'],
    };
    expect(mergeProfiles(base, mine, structuredClone(base))).toEqual(mine);
    expect(mergeProfiles(base, structuredClone(base), theirs)).toEqual(theirs);
    const both = mergeProfiles(base, mine, theirs);
    expect(both.economy).toEqual({ coins: 17, snacks: 1 });
    expect([both.settings.tts, both.settings.haptics]).toEqual([false, false]);
    expect([both.toys, both.keyringsOn]).toEqual([['bear'], ['x']]);
    expect(parseProfile(structuredClone(both)).repaired).toEqual([]);
  });

  it('whatever the other tab holds, and whatever it is thought to have started from: nothing earned gets less', () => {
    const rng = createRng('merge-never-less');
    const p0 = defaultProfile('any', '별', '2026-12-28T00:00:00.000Z');
    const some = (all: string[]) => all.filter(() => rng.float() < 0.5);
    const any = (): Profile => ({
      ...p0,
      economy: { coins: rng.int(0, 300), snacks: rng.int(0, 9) },
      trophies: { total: rng.int(0, 30) },
      friendFed: rng.int(0, 9),
      badges: some(['fishing.0', 'bomb.1', 'race.2']),
      toys: some(['bear', 'duck']),
      stamps: some(['2026-12-01', '2026-12-02']),
      maps: { ...p0.maps, fishing: rng.int(1, 5), bomb: rng.int(1, 5) },
      favors: { ...p0.favors, 1: { done: rng.int(0, 5), from: 0 } },
      stageStats: {
        ...p0.stageStats,
        fishing: { ...p0.stageStats.fishing, plays: rng.int(0, 9), stars: rng.int(0, 3) as 0 | 1 | 2 | 3 },
      },
    });
    for (let i = 0; i < 400; i++) {
      const [base, mine, theirs] = [any(), any(), any()];
      if (i % 4 === 0) Object.assign(mine, base); // nothing won here since
      const out = mergeProfiles(base, mine, theirs);
      const counts = (p: Profile) => [
        ...[p.economy.coins, p.economy.snacks, p.trophies.total, p.friendFed, p.favors[1].done],
        ...[p.maps.fishing ?? 1, p.maps.bomb ?? 1, p.stageStats.fishing.plays, p.stageStats.fishing.stars],
      ];
      counts(mine).forEach((n, k) => {
        expect(counts(out)[k], `${i}/${k}`).toBeGreaterThanOrEqual(n);
      });
      for (const k of ['badges', 'toys', 'stamps'] as const)
        expect(out[k]).toEqual(
          expect.arrayContaining([...mine[k], ...theirs[k].filter((x) => !base[k].includes(x as never))]),
        );
    }
  });

  it('what one tab wins is taken over by the other, and nothing is written back over it', async () => {
    const p = defaultProfile('two', '별', '2026-12-25T00:00:00.000Z');
    const a = await tab(p);
    const b = await tab(p);
    a.earn(30);
    await vi.waitFor(() => expect(b.gems).toBe(p.economy.coins + 30));
    b.earn(5);
    await vi.waitFor(() => expect(a.gems).toBe(p.economy.coins + 35));
    expect((await (await openStore()).getProfile('two'))?.economy.coins).toBe(p.economy.coins + 35);
  });

  it('a look back at the disk never drops what is still waiting to be saved', async () => {
    const p = defaultProfile('wait', '달', '2026-12-25T00:00:00.000Z');
    await (await openStore()).putProfile(p);
    const a = await tab(p);
    a.earn(7);
    await a.look();
    expect(a.gems).toBe(p.economy.coins + 7);
    await a.saver.flush();
    expect((await (await openStore()).getProfile('wait'))?.economy.coins).toBe(p.economy.coins + 7);
  });
});

describe('[P4] a tab of the older version is still open on the day of an update (D147)', () => {
  /** What v3.2 does: it cannot read the newer save and puts its own over it. */
  const oldTabWrites = async (p: Profile, version = 17) => {
    const raw = await openDB('numberisland', 1);
    const { favors: _, ...rest } = structuredClone(p);
    await raw.put('profiles', { ...rest, version });
    raw.close();
  };
  const start = async (id: string) => {
    const p = defaultProfile(id, '별', '2026-12-28T00:00:00.000Z');
    p.economy.coins = 100;
    await oldTabWrites(p);
    return p;
  };
  const answer = (n: number): AnswerLog => ({
    qid: `A2:ADD_CARRY|EXPR|5,${n + 5}|+|||||`,
    skill: 'ADD_CARRY',
    level: 'A2',
    correct: true,
    hints: 0,
    ms: 2000,
    given: n + 10,
    answer: n + 10,
    at: `2026-12-28T00:0${n}:00.000Z`,
    stage: 'fishing',
  });
  const won = (p: Profile): Profile => ({
    ...p,
    economy: { ...p.economy, coins: p.economy.coins + 80 },
    favors: { ...p.favors, 1: { done: 2, from: 0 } },
  });

  it('the new tab is open: what both have won is there, in the tab and on the disk, however often', async () => {
    const p = await start('day-open');
    const a = await tab(await disk(p.id));
    a.change(won);
    await a.saver.flush();
    for (const [coins, all] of [
      [110, 190],
      [125, 205],
      [125, 205],
    ] as const) {
      await oldTabWrites({ ...p, economy: { ...p.economy, coins } });
      await a.look();
      expect(a.gems).toBe(all);
      expect(a.profile.favors[1].done).toBe(2);
      if (coins === 110) a.earn(0);
      await a.saver.flush();
      expect((await disk(p.id)).economy.coins).toBe(all);
    }
    a.earn(5);
    await a.saver.flush();
    expect((await disk(p.id)).economy.coins).toBe(210);
  });

  it('the new tab is closed: the next start puts both together', async () => {
    const p = await start('day-closed');
    const a = await tab(await disk(p.id));
    a.change(won);
    await a.saver.flush();
    await oldTabWrites({ ...p, economy: { ...p.economy, coins: 110 } });
    const db = await openStore();
    const [again] = await db.listProfiles();
    expect(again?.economy.coins).toBe(190);
    expect(again?.favors[1].done).toBe(2);
  });

  it('an old tab that slept through a whole day takes nothing off, and what it wins next still counts', async () => {
    const p = await start('day-asleep');
    const gems = (coins: number) => ({ ...p, economy: { ...p.economy, coins } });
    await oldTabWrites(gems(150)); // another old tab, while the first slept at 100
    const a = await tab(await disk(p.id));
    a.earn(30);
    await a.saver.flush();
    await oldTabWrites(gems(110));
    await a.look();
    expect(a.gems).toBe(180);
    a.earn(5);
    await a.saver.flush();
    expect(a.gems).toBe(185);
    await oldTabWrites(gems(120));
    await a.look();
    expect(a.gems).toBe(195);
  });

  it('… nor stars, badges, toys and rounds, when it has won more gems than the tab it slept through', async () => {
    const p = await start('day-asleep-2');
    const fishing = p.stageStats.fishing;
    const star = { ...fishing, stars: 3 as const, plays: 5 };
    const rich: Profile = {
      ...p,
      economy: { ...p.economy, coins: 150 },
      trophies: { ...p.trophies, total: 10 },
      stageStats: { ...p.stageStats, fishing: star },
      badges: ['fishing.0', 'fishing.1'],
      toys: ['duck'],
      friendFed: 4,
      history: [answer(1), answer(2), answer(3)],
    };
    await oldTabWrites(rich);
    for (const play of [false, true]) {
      const a = await tab(await disk(p.id));
      if (play) a.earn(30);
      await a.saver.flush();
      if (!play) await (await openStore()).putProfile(a.profile, a.profile); // seen, nothing won yet
      await oldTabWrites({
        ...p,
        economy: { ...p.economy, coins: play ? 170 : 160 },
        history: [answer(4)],
      });
      await a.look();
      for (const now of [a.profile, await disk(p.id)]) {
        expect(now.economy.coins).toBe(play ? 200 : 160);
        expect(now.trophies.total).toBe(10);
        expect(now.stageStats.fishing).toEqual(star);
        expect(now.badges).toEqual(expect.arrayContaining(rich.badges));
        expect(now.toys).toEqual(['duck']);
        expect(now.friendFed).toBe(4);
        expect(now.history).toEqual([1, 2, 3, 4].map(answer));
      }
      await (await openStore()).putProfile(a.profile, a.profile);
    }
  });

  it('a removed child stays removed, and a newer save is never written over', async () => {
    const p = await start('day-gone');
    const db = await openStore();
    await db.putProfile(await disk(p.id));
    await db.deleteProfile(p.id);
    expect(await db.getProfile(p.id)).toBeNull();
    await db.putProfile(p);
    await oldTabWrites(p, PROFILE_VERSION + 1);
    await expect(db.putProfile(p, p)).rejects.toThrow('newer');
  });

  it('this tab is the old one: what it could not write any more is left beside the newer save and added once', async () => {
    const id = 'day-left';
    const p = defaultProfile(id, '별', '2026-12-28T00:00:00.000Z');
    p.economy.coins = 100;
    const db = await openStore();
    await db.putProfile(p);
    // it cannot read what the newer version writes, so it only ever writes
    const old = createSaver(db, 5);
    old.saw(p);
    open.push(old);
    let gems = 100;
    const earn = (n: number) => {
      gems += n;
      old.save({ ...p, economy: { ...p.economy, coins: gems } });
      return old.flush();
    };
    const raw = await openDB('numberisland', 1);
    /** The disk as a newer version leaves it, and the same save seen with that version's eyes. */
    const as = async (version: number, coins?: number) => {
      const there = await raw.get('profiles', id);
      if (coins !== undefined) there.economy.coins = coins;
      await raw.put('profiles', { ...there, version });
    };
    await as(PROFILE_VERSION + 1, 150);
    await earn(30);
    await old.flush(); // it keeps trying
    expect((await raw.get('profiles', id)).economy.coins).toBe(150); // never written over

    await as(PROFILE_VERSION);
    expect((await disk(id)).economy.coins).toBe(180);
    const [seen] = await db.listProfiles();
    expect(seen?.economy.coins).toBe(180);
    const b = await tab(seen as Profile);
    b.earn(5);
    await b.saver.flush();
    expect(b.gems).toBe(185);
    expect((await disk(id)).economy.coins).toBe(185);

    // the old tab is still open and tries again: nothing counts twice, what it wins next does
    await as(PROFILE_VERSION + 1);
    await old.flush();
    await as(PROFILE_VERSION);
    expect((await disk(id)).economy.coins).toBe(185);
    await as(PROFILE_VERSION + 1);
    await earn(7);
    await as(PROFILE_VERSION);
    expect((await disk(id)).economy.coins).toBe(192);
    b.earn(1);
    await b.saver.flush();
    expect((await disk(id)).economy.coins).toBe(193);

    // a file loaded by a grown-up takes the whole place: what was left beside the old one is not added to it
    await as(PROFILE_VERSION + 1);
    await earn(30);
    await as(PROFILE_VERSION);
    const file = { ...(await disk(id)), economy: { ...p.economy, coins: 500 } };
    await db.putProfile(file);
    expect((await disk(id)).economy.coins).toBe(500);
    await db.putProfile(file, file);
    expect((await disk(id)).economy.coins).toBe(500);
    raw.close();
  });
});
