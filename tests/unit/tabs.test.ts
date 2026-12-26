import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mergeProfiles } from '../../src/domain/merge';
import { defaultProfile, type Profile } from '../../src/domain/profile';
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
