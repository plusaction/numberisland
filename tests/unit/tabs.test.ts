import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultProfile, type Profile } from '../../src/domain/profile';
import { createSaver, openStore } from '../../src/infra/storage/store';
import { keepTabsTogether } from '../../src/infra/storage/tabs';

const open: { dispose(): void }[] = [];
afterEach(() => {
  for (const t of open.splice(0)) t.dispose();
});

/** A tab as `bootApp` wires it. */
async function tab(p: Profile) {
  const db = await openStore();
  let mine = p;
  const saver = createSaver(db, 5, undefined, (x) => tabs.saved(x));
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
    look: tabs.look,
    saver,
  };
}

describe('[V3.1 5.1] 두 탭', () => {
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
