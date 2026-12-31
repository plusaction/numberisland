import { expect, test } from '@playwright/test';
import {
  collectErrors,
  openGrownUp,
  openTreasure,
  showCeremony,
  skipTrip,
  startFresh,
  throughPlacement,
  url,
} from './helpers';

test('[G7] hub: 8 portals selectable by keyboard, info card + medals, intro and back', async ({
  page,
}, info) => {
  const errors = await collectErrors(page);
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  const card = page.getByTestId('info-card');
  // the list for screen readers names every game; picking one sends the friend there (walking: walk.spec.ts)
  const games = page.getByTestId('hub').getByRole('navigation').getByRole('button');
  await expect(games).toHaveCount(8);
  const seen = new Set<string>();
  for (let i = 0; i < 8; i++) {
    await games.nth(i).evaluate((el) => (el as HTMLButtonElement).click());
    await page.waitForTimeout(120);
    seen.add((await card.getAttribute('data-stage')) ?? '');
  }
  expect(seen.size).toBe(8);
  await expect(card.getByRole('img', { name: /별 0개/ })).toBeVisible();
  await openTreasure(page);
  await expect(page.getByTestId('next-reward')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('open-treasure')).toBeFocused();
  // every stage is built now: each one offers its start key (no "준비 중" left)
  await page
    .getByRole('button', { name: '좀비 숫자 막기', exact: true })
    .evaluate((el) => (el as HTMLButtonElement).click());
  await expect(page.getByTestId('start')).toBeVisible();
  await expect(page.getByTestId('soon')).toHaveCount(0);
  // fishing → intro → back to the island (P10)
  await page
    .getByRole('button', { name: '숫자 낚시', exact: true })
    .evaluate((el) => (el as HTMLButtonElement).click());
  await page.getByTestId('start').click();
  await expect(page.getByTestId('intro')).toBeVisible();
  await page.getByRole('button', { name: '섬으로' }).click();
  await expect(page.getByTestId('hub')).toBeVisible();
  expect(errors.filter((e) => !/Device Lost|Instance|popErrorScope|\[render\]|experimental/.test(e))).toEqual(
    [],
  );
});

test('[P4] progress survives a reload (IndexedDB)', async ({ page }, info) => {
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  // wait until the debounced save has really landed in IndexedDB (no fixed sleeps)
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            new Promise<boolean>((res) => {
              const r = indexedDB.open('numberisland');
              r.onsuccess = () => {
                const g = r.result.transaction('profiles').objectStore('profiles').getAll();
                g.onsuccess = () =>
                  res((g.result as { placementDone?: boolean }[]).some((x) => x.placementDone));
              };
              r.onerror = () => res(false);
            }),
        ),
      { timeout: 20_000 },
    )
    .toBe(true);
  await page.reload();
  await expect(page.getByTestId('hub')).toBeVisible({ timeout: 30_000 });
});

test('[G7] (원칙 P9) settings sheet: switches apply at once, are saved, and the island ignores keys meanwhile', async ({
  page,
}, info) => {
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  const settings = () =>
    page.evaluate(() => {
      const s = (globalThis as unknown as { __store: { getState(): { profile: { settings: unknown } } } })
        .__store;
      return s.getState().profile.settings as {
        tts: boolean;
        shakeIntensity: number;
        reducedMotion: boolean | 'system';
        volumes: { bgm: number };
      };
    });
  await page.getByTestId('open-settings').click();
  await expect(page.getByTestId('settings')).toBeVisible();
  // [D77] the player-facing version is shown with the build id
  await expect(page.getByTestId('build')).toContainText(/v\d+\.\d+ \(/);
  const before = await page.getByTestId('info-card').getAttribute('data-stage');
  await page.getByTestId('set-tts').getByRole('button', { name: '끔' }).click();
  await page.getByTestId('set-music').getByRole('button', { name: '끔' }).click();
  await page.getByTestId('set-shake').getByRole('button', { name: '끔' }).click();
  await page.getByTestId('set-motion').getByRole('button', { name: '켬' }).click();
  expect(await settings()).toMatchObject({ tts: false, shakeIntensity: 0, reducedMotion: true });
  expect((await settings()).volumes.bgm).toBe(0);
  // the friend does not walk under the sheet
  await page.keyboard.press('ArrowRight', { delay: 600 });
  await expect(page.getByTestId('info-card')).toHaveAttribute('data-stage', before ?? '');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings')).toHaveCount(0);
  // saved: still there after a reload
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            new Promise<boolean>((res) => {
              const r = indexedDB.open('numberisland');
              r.onsuccess = () => {
                const g = r.result.transaction('profiles').objectStore('profiles').getAll();
                g.onsuccess = () =>
                  res(
                    (g.result as { settings?: { tts?: boolean } }[]).some((x) => x.settings?.tts === false),
                  );
              };
              r.onerror = () => res(false);
            }),
        ),
      { timeout: 20_000 },
    )
    .toBe(true);
  await page.reload();
  await expect(page.getByTestId('hub')).toBeVisible({ timeout: 30_000 });
  expect(await settings()).toMatchObject({ tts: false, reducedMotion: true });
});

test('[G7] dragging the island turns the view and it stays turned; a plain tap on the sea does nothing', async ({
  page,
}, info) => {
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  const card = page.getByTestId('info-card');
  const before = await card.getAttribute('data-stage');
  const view = () =>
    page.evaluate(() => (globalThis as unknown as { __hub(): { view: number } }).__hub().view);
  const vp = page.viewportSize() ?? { width: 1280, height: 800 };
  const y = vp.height * 0.3;
  const start = await view();
  await page.mouse.click(vp.width * 0.04, vp.height * 0.92);
  await expect(card).toHaveAttribute('data-stage', before ?? '');
  expect(await view()).toBeCloseTo(start, 1);
  // drag a third of the screen to the right
  await page.mouse.move(vp.width * 0.3, y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(vp.width * (0.3 + 0.045 * i), y, { steps: 2 });
  await page.mouse.up();
  await expect.poll(async () => Math.abs((await view()) - start)).toBeGreaterThan(0.3);
  // it stays, and the friend is still beside its game
  const turned = await view();
  await page.waitForTimeout(800);
  expect(await view()).toBeCloseTo(turned, 1);
  await expect(card).toHaveAttribute('data-stage', before ?? '');
});

test('[R2] long game on the island: badges, snack feeding (never below zero), today’s adventure', async ({
  page,
}, info) => {
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  await expect(page.getByTestId('hub')).toBeVisible();
  // no snack: no key to feed with
  const feed = page.getByTestId('feed');
  await expect(feed).toHaveCount(0);
  /** Undefined for a moment right after a reload (the store is not there yet). */
  const fed = () =>
    page.evaluate(() => {
      const w = globalThis as unknown as {
        __store?: { getState(): { profile?: { friendFed: number } } };
      };
      return w.__store?.getState().profile?.friendFed;
    });
  // give two snacks and a badge the way a finished round would
  await page.evaluate(() => {
    const st = (
      globalThis as unknown as {
        __store: { getState(): { profile: Record<string, never>; setProfile(p: unknown): void } };
      }
    ).__store.getState();
    const p = st.profile as unknown as { economy: { snacks: number }; badges: string[] };
    st.setProfile({ ...p, economy: { ...p.economy, snacks: 2 }, badges: ['bomb.noHint'] });
  });
  await expect(feed).toHaveAttribute('data-snacks', '2');
  await feed.click();
  await expect(page.getByTestId('hub-note')).toContainText('냠냠');
  await expect(feed).toHaveAttribute('data-snacks', '1');
  // it is a little bigger and has its fruit's colour, and stays so (D157)
  await expect
    .poll(
      () =>
        page.evaluate(
          () => (globalThis as unknown as { __hub(): { size: number; coat: string } }).__hub().coat,
        ),
      { timeout: 60_000 },
    )
    .toBe('ff6f91');
  await feed.click();
  await expect(feed).toHaveCount(0);
  expect(await fed()).toBe(2);
  // today's adventure points at a stage; pressing it selects that stage
  const daily = page.getByTestId('daily');
  await expect(daily).toHaveAttribute('data-done', '0');
  await daily.click();
  const picked = await page.getByTestId('info-card').getAttribute('data-stage');
  expect(picked).toBeTruthy();
  await page.evaluate(() =>
    (globalThis as unknown as { __store: { getState(): { select(s: string): void } } }).__store
      .getState()
      .select('bomb'),
  );
  // three badge slots per stage on the getting-ready card, one of them won
  await page.getByTestId('start').click();
  await expect(page.locator('[data-testid=badges] > li')).toHaveCount(3);
  await expect(page.locator('[data-testid=badges] > li[data-owned=true]')).toHaveCount(1);
  // fed count survives a reload (wait for the write itself, not a guessed delay: software GL is slow here)
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const db: IDBDatabase = await new Promise((r) => {
            const q = indexedDB.open('numberisland');
            q.onsuccess = () => r(q.result);
          });
          const all: { friendFed: number }[] = await new Promise((r) => {
            const t = db.transaction('profiles').objectStore('profiles').getAll();
            t.onsuccess = () => r(t.result);
          });
          db.close();
          return all[0]?.friendFed;
        }),
      { timeout: 30_000 },
    )
    .toBe(2);
  await page.reload();
  await expect.poll(fed, { timeout: 30_000 }).toBe(2);
});

test('[P4] save file: download, open it back after changes, and undo the swap (nothing is lost)', async ({
  page,
}, info) => {
  const errors = await collectErrors(page);
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  type S = {
    __store: { getState(): { profile: { economy: { coins: number } }; setProfile(p: unknown): void } };
  };
  const gems = () =>
    page.evaluate(() => (globalThis as unknown as S).__store.getState().profile.economy.coins);
  const setGems = (n: number) =>
    page.evaluate((v) => {
      const st = (globalThis as unknown as S).__store.getState();
      st.setProfile({ ...st.profile, economy: { ...st.profile.economy, coins: v } });
    }, n);
  await setGems(12);
  // the gem icon replaces the old coin emoji in the hub
  await expect(page.getByTestId('coins').locator('svg.gem-icon')).toBeVisible();
  await openGrownUp(page);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('save-down').click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^numberisland-.+-\d{8}\.nisave$/);
  const file = await download.path();
  await expect(page.getByTestId('save-note')).toBeVisible();
  // play on (more gems), then open the older file: a look first, then the swap
  await setGems(40);
  await page.getByTestId('save-file').setInputFiles(file);
  await expect(page.getByTestId('save-ask')).toContainText('보석 12');
  await page.getByTestId('save-yes').click();
  await expect.poll(gems).toBe(12);
  // the replaced record (40 gems) is kept: one tap brings it back
  await page.getByTestId('save-undo').click();
  await expect.poll(gems).toBe(40);
  // a wrong file changes nothing
  await page
    .getByTestId('save-file')
    .setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await expect(page.getByTestId('save-note')).toHaveText('열 수 없는 파일이야');
  await expect.poll(gems).toBe(40);
  expect(errors).toEqual([]);
});

test('[D61] one number step for all stages: pick ③ before a game, it is saved, and a stage asks two-digit pairs', async ({
  page,
}, info) => {
  const errors = await collectErrors(page);
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  await page.getByTestId('start').click();
  const picker = page.getByTestId('number-step');
  // the default is ①
  await expect(picker).toHaveAttribute('data-step', '1');
  const three = page.getByTestId('number-step-3');
  // press feel: the key goes down while it is held
  const box = await three.boundingBox();
  if (!box) throw new Error('no step key');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(three).toHaveAttribute('data-pressed', '');
  await page.mouse.up();
  await expect(picker).toHaveAttribute('data-step', '3');
  await expect(three).not.toHaveAttribute('data-pressed', '', { timeout: 2000 });
  // saved: survives a reload, and the settings sheet shows the same step
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const db: IDBDatabase = await new Promise((r) => {
            const q = indexedDB.open('numberisland');
            q.onsuccess = () => r(q.result);
          });
          const all: { settings: { numberStep: number } }[] = await new Promise((r) => {
            const t = db.transaction('profiles').objectStore('profiles').getAll();
            t.onsuccess = () => r(t.result);
          });
          db.close();
          return all[0]?.settings.numberStep;
        }),
      { timeout: 30_000 },
    )
    .toBe(3);
  await page.reload();
  await page.getByTestId('open-settings').click({ timeout: 30_000 });
  await expect(page.getByTestId('settings').getByTestId('number-step')).toHaveAttribute('data-step', '3');
  await page.keyboard.press('Escape');
  // a stage now asks two-digit with two-digit
  await page.evaluate(() => {
    const st = (
      globalThis as unknown as { __store: { getState(): { select(s: string): void; go(s: string): void } } }
    ).__store.getState();
    st.select('race');
    st.go('intro');
  });
  await page.getByTestId('go').click();
  await expect(page.getByTestId('stage')).toHaveAttribute('data-stage', 'race', { timeout: 60_000 });
  await page.waitForFunction(
    () =>
      (globalThis as unknown as { __stage?: { runtime: { state: { core: { asked: unknown } } } } }).__stage
        ?.runtime.state.core.asked,
    null,
    { timeout: 60_000 },
  );
  const ops = await page.evaluate(
    () =>
      (
        globalThis as unknown as {
          __stage: { runtime: { state: { core: { asked: { question: { operands: number[] } } } } } };
        }
      ).__stage.runtime.state.core.asked.question.operands,
  );
  expect(ops).toHaveLength(2);
  for (const n of ops) expect(n).toBeGreaterThanOrEqual(10);
  expect(errors).toEqual([]);
});

test('[D62] five maps per stage: only the first is open, its mission opens the next, and the next can be picked', async ({
  page,
}, info) => {
  test.setTimeout(300_000);
  const errors = await collectErrors(page);
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  type St = {
    __store: {
      getState(): {
        select(s: string): void;
        go(s: string): void;
        profile: { maps: Record<string, number> };
      };
    };
  };
  await page.evaluate(() => (globalThis as unknown as St).__store.getState().select('fishing'));
  await page.getByTestId('start').click();
  const maps = page.getByTestId('maps');
  await expect(maps).toHaveAttribute('data-open', '1');
  await expect(page.getByTestId('map-0')).toBeEnabled();
  await expect(page.getByTestId('map-1')).toBeDisabled();
  await expect(page.getByTestId('map-caption')).toContainText('해님 연못');
  // play map 1 through (its mission: finish a round)
  await expect(page.getByTestId('map-caption')).toContainText('한 판 끝내기');
  await page.getByTestId('go').click();
  await expect(page.getByTestId('stage')).toHaveAttribute('data-stage', 'fishing', { timeout: 60_000 });
  await page
    .getByTestId('skip-tutorial')
    .click({ timeout: 20_000 })
    .catch(() => {});
  for (let k = 0; k < 200; k++) {
    if (await page.getByTestId('result').isVisible()) break;
    await page.evaluate(() => {
      const s = (
        globalThis as unknown as { __stage?: { info(): { acceptsInput: boolean }; solveOne(): void } }
      ).__stage;
      if (s?.info().acceptsInput) s.solveOne();
    });
    await page.waitForTimeout(400);
  }
  await expect(page.getByTestId('result')).toBeVisible({ timeout: 120_000 });
  await expect(page.getByTestId('map-mission')).toContainText('굽이 강가');
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as St).__store.getState().profile.maps.fishing))
    .toBe(2);
  // back on the island: map 2 is open and chosen by default
  await page.getByTestId('to-hub').click();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('maps')).toHaveAttribute('data-open', '2');
  await expect(page.getByTestId('maps')).toHaveAttribute('data-map', '1');
  await page.getByTestId('map-0').click();
  await expect(page.getByTestId('maps')).toHaveAttribute('data-map', '0');
  expect(errors).toEqual([]);
});

test('[D64] the boat: locked until each of the 8 games is played once, then it sails to the rainbow island and back', async ({
  page,
}, info) => {
  test.setTimeout(300_000);
  const errors = await collectErrors(page);
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  type P = { stageStats: Record<string, { plays: number }>; lastIsland: number; island2Seen: boolean };
  type St = {
    __store: {
      getState(): { profile: P; selected: string; setProfile(p: P): void };
    };
  };
  const boat = page.getByTestId('boat');
  await expect(boat).toHaveAttribute('data-open', 'false');
  await boat.click();
  await expect(page.getByTestId('boat-trip')).toHaveCount(0);
  // seven of eight played: still locked
  const play = (ids: string[]) =>
    page.evaluate((list) => {
      const st = (globalThis as unknown as St).__store.getState();
      const p = structuredClone(st.profile);
      for (const k of list) p.stageStats[k] = { ...p.stageStats[k], plays: 1 } as { plays: number };
      st.setProfile(p);
    }, ids);
  await play(['bomb', 'zombie', 'fishing', 'slime', 'escape', 'pizza', 'cardbattle']);
  await expect(boat).toHaveAttribute('data-open', 'false');
  await play(['race']);
  await expect(boat).toHaveAttribute('data-open', 'true');
  await expect(page.getByTestId('boat-ready')).toBeVisible();
  await page.getByTestId('boat-go').click();
  await expect(page.getByTestId('boat-trip')).toBeVisible();
  await skipTrip(page);
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as St).__store.getState().selected))
    .toBe('frog');
  await expect(page.getByTestId('info-card')).toHaveAttribute('data-stage', 'frog');
  const saved = await page.evaluate(() => (globalThis as unknown as St).__store.getState().profile);
  expect(saved.lastIsland).toBe(2);
  expect(saved.island2Seen).toBe(true);
  // [D70][D72-76] eight portals on the rainbow island, every one of them playable now (no "coming soon")
  const games = page.getByTestId('hub').getByRole('navigation').getByRole('button');
  await expect(games).toHaveCount(8);
  await games.nth(3).evaluate((el) => (el as HTMLButtonElement).click());
  await expect(page.getByTestId('info-card')).toHaveAttribute('data-stage', 'bubble');
  await expect(page.getByTestId('soon')).toHaveCount(0);
  await expect(page.getByTestId('start')).toBeVisible();
  await games.nth(0).evaluate((el) => (el as HTMLButtonElement).click());
  await expect(page.getByTestId('info-card')).toHaveAttribute('data-stage', 'frog');
  // and back home again
  await page.getByTestId('boat').click();
  await page.getByTestId('sail-1').click();
  await skipTrip(page);
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as St).__store.getState().selected))
    .toBe('bomb');
  expect(errors.filter((e) => !/Device Lost|Instance|popErrorScope|\[render\]|experimental/.test(e))).toEqual(
    [],
  );
});

test('[D66] the grown-up switch "모든 섬 열기" opens the boat at once, with nothing played', async ({
  page,
}, info) => {
  test.setTimeout(300_000);
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  const boat = page.getByTestId('boat');
  await expect(boat).toHaveAttribute('data-open', 'false');
  await openGrownUp(page);
  await page.getByTestId('set-all-islands').getByRole('button', { name: '켬' }).click();
  await page.getByTestId('settings-close').click();
  await expect(boat).toHaveAttribute('data-open', 'true', { timeout: 20_000 });
  await expect(page.getByTestId('boat-ready')).toBeVisible({ timeout: 20_000 });
  await page.getByTestId('boat-go').click();
  await skipTrip(page);
  await expect(page.getByTestId('info-card')).toHaveAttribute('data-stage', 'frog', { timeout: 30_000 });
  // three islands to sail to from here (D102): one key, then "where to?"; Esc closes it, the choice sails
  await page.getByTestId('boat').click();
  await expect(page.getByTestId('where-to').getByRole('button')).toHaveCount(4);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('where-to')).toHaveCount(0);
  await expect(page.getByTestId('boat')).toBeFocused();
  await page.getByTestId('boat').click();
  await page.getByTestId('sail-3').click();
  await skipTrip(page);
  await expect(page.getByTestId('info-card')).toHaveAttribute('data-stage', 'elevator', { timeout: 30_000 });
  // [V3 5.1] from the cloud city down to the coral village: its card, the submarine, and the hub opens there again
  await expect(page.getByTestId('boat-ready')).toHaveAttribute('data-to', '4');
  await page.getByTestId('boat-go').click();
  await expect(page.locator('.boat-trip-dive')).toBeVisible();
  await skipTrip(page);
  await expect(page.getByTestId('info-card')).toHaveAttribute('data-stage', 'octopus', { timeout: 30_000 });
  await expect(page.getByTestId('boat-ready')).toHaveCount(0);
  await page.waitForTimeout(1200); // the save is written after a short pause
  await page.reload();
  await expect(page.getByTestId('info-card')).toHaveAttribute('data-stage', 'octopus', { timeout: 60_000 });
});

test('[V2 6.1-6.4] grown-up menu: a 3-second hold opens it, report + notebook work, nothing earned changes', async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  const errors = await collectErrors(page);
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  type P = { economy: { coins: number }; history: unknown[]; notebookDone: string[] };
  type S = { __store: { getState(): { profile: P; setProfile(p: unknown): void } } };
  // two slips and one right answer in the saved history (as rounds would leave them)
  await page.evaluate(() => {
    const st = (globalThis as unknown as S).__store.getState();
    const at = new Date().toISOString();
    const row = (qid: string, correct: boolean, answer: number, given: number | null, mis?: string) => ({
      qid,
      skill: 'ADD_CARRY',
      level: 'A2',
      correct,
      hints: 0,
      ms: 2000,
      given,
      answer,
      at,
      stage: 'fishing',
      ...(mis ? { misconception: mis } : {}),
    });
    st.setProfile({
      ...st.profile,
      economy: { ...st.profile.economy, coins: 33 },
      history: [
        row('A2:ADD_CARRY|EXPR|5,7|+|||||', false, 12, 11, 'OFF_BY_ONE'),
        row('A2:ADD_CARRY|EXPR|8,6|+|||||', false, 14, 4, 'CARRY_FORGOTTEN'),
        row('A2:ADD_CARRY|EXPR|9,9|+|||||', true, 18, 18),
      ],
    });
  });
  // a short press does not open the door
  await page.getByTestId('open-settings').click();
  const gate = page.getByTestId('parent-gate');
  await gate.click();
  await expect(page.getByTestId('parent')).toHaveCount(0);
  await expect(page.getByTestId('set-all-islands')).toHaveCount(0);
  // the hold alone is not enough: a wrong product only brings another one (nothing opens, nothing lost)
  const box = await gate.boundingBox();
  if (!box) throw new Error('no gate');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.getByTestId('parent-check').waitFor({ timeout: 10_000 });
  await page.mouse.up();
  await page.getByTestId('parent-answer').fill('1');
  await page.getByTestId('parent-ok').click();
  await expect(page.getByTestId('parent-wrong')).toBeVisible();
  await expect(page.getByTestId('parent')).toHaveCount(0);
  await page.getByRole('button', { name: '취소' }).click();
  await page.getByTestId('settings-close').click();
  await openGrownUp(page);
  await expect(page.getByTestId('parent-report')).toContainText('푼 문제 3개');
  await expect(page.getByTestId('parent-week').locator('rect')).toHaveCount(14);
  await expect(page.getByTestId('parent-report')).toContainText('하나 더 세거나 덜 셈');
  const nb = page.getByTestId('parent-notebook');
  await expect(nb).toHaveAttribute('data-left', '2');
  await page.getByTestId('note-go').click();
  // newest slip first: 8 + 6; a wrong pick only says "think again"
  await expect(page.getByTestId('note-q')).toHaveText('8 + 6 = □');
  await page.locator('[data-testid=note-choice][data-value="4"]').click();
  await expect(page.getByTestId('note-say')).toHaveText('다시 생각해 볼까?');
  await page.locator('[data-testid=note-choice][data-value="14"]').click();
  await expect(page.getByTestId('note-say')).toContainText('맞았어');
  await page.getByTestId('note-next').click();
  await expect(page.getByTestId('note-q')).toHaveText('7 + 5 = □');
  await page.locator('[data-testid=note-choice][data-value="12"]').click();
  await page.getByTestId('note-next').click();
  await expect(page.getByTestId('note-finished')).toBeVisible();
  const after = await page.evaluate(() => (globalThis as unknown as S).__store.getState().profile);
  expect(after.notebookDone).toHaveLength(2);
  expect(after.economy.coins).toBe(33);
  // term and daily reminder are grown-up switches
  await page.getByTestId('note-stop').click();
  await page.getByTestId('set-limit').getByRole('button', { name: '20분' }).click();
  await expect(page.getByTestId('parent-today')).toContainText('오늘 논 시간');
  await page.getByTestId('parent-back').click();
  await expect(page.getByTestId('parent-gate')).toBeVisible();
  expect(errors).toEqual([]);
});

test('[V2 R2] three hard rounds → "한 단계 쉽게?" offer; yes lowers the step, no keeps it', async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const errors = await collectErrors(page);
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  type St = {
    profile: { settings: { numberStep: number } };
    setProfile(p: unknown): void;
  };
  type S = { __store: { getState(): St; setState(p: unknown): void } };
  const offer = async (step: number) =>
    page.evaluate((n) => {
      const g = (globalThis as unknown as S).__store;
      const p = g.getState().profile;
      g.getState().setProfile({ ...p, settings: { ...p.settings, numberStep: n } });
      g.setState({ lowRuns: 3 });
    }, step);
  const step = () =>
    page.evaluate(() => (globalThis as unknown as S).__store.getState().profile.settings.numberStep);
  await offer(3);
  await expect(page.getByTestId('step-down')).toBeVisible();
  // over a card the space bar is the card's key again, not a jump (D153)
  await page.getByTestId('step-down-no').focus();
  await page.keyboard.press('Space');
  await expect(page.getByTestId('step-down')).toHaveCount(0);
  expect(await step()).toBe(3);
  await offer(3);
  await page.getByTestId('step-down-yes').click();
  await expect(page.getByTestId('step-down')).toHaveCount(0);
  expect(await step()).toBe(2);
  // step ① has nothing easier: no offer
  await offer(1);
  await expect(page.getByTestId('step-down')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('[P1] 괴물 도감: 72 cards by island, met ones in colour, a silhouette tells the rounds left; 놀러 가기 picks the stage', async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  const errors = await collectErrors(page);
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  // a child who has finished 5 rounds of the bomb game and 1 of fishing: bomb.0, bomb.1, fishing.0 are met
  await page.evaluate(() => {
    const st = (
      globalThis as unknown as {
        __store: {
          getState(): {
            profile: Record<string, unknown> & { stageStats: Record<string, object> };
            setProfile(p: unknown): void;
          };
        };
      }
    ).__store.getState();
    const p = st.profile;
    st.setProfile({
      ...p,
      stageStats: {
        ...p.stageStats,
        bomb: { ...p.stageStats.bomb, plays: 5 },
        fishing: { ...p.stageStats.fishing, plays: 1 },
      },
    });
  });
  await openTreasure(page);
  await expect(page.getByTestId('open-dex')).toContainText('3/72');
  await page.getByTestId('open-dex').click();
  const dex = page.getByTestId('dex');
  await expect(dex).toHaveAttribute('data-met', '3', { timeout: 30_000 });
  await expect(dex.getByTestId('dex-card')).toHaveCount(72);
  await expect(dex.locator('[data-testid=dex-card][data-open]')).toHaveCount(3);
  for (const id of ['bomb.0', 'bomb.1', 'fishing.0'])
    await expect(dex.locator(`[data-id="${id}"]`)).toHaveAttribute('data-open', 'true');
  // the third bomb guest: met after 16 rounds → 11 more
  await dex.locator('[data-id="bomb.2"]').click();
  await expect(page.getByTestId('dex-detail')).toContainText('11판 더 하면 만나요');
  await expect(page.getByTestId('dex-detail')).toContainText('폭탄 해체반');
  // a met guest says hello by name
  await dex.locator('[data-id="fishing.0"]').click();
  await expect(page.getByTestId('dex-detail')).toContainText('안녕! 나는 뻐끔이');
  await page.getByTestId('dex-go').click();
  await expect(dex).toHaveCount(0);
  await expect(page.getByTestId('info-card')).toHaveAttribute('data-stage', 'fishing');
  expect(errors).toEqual([]);
});

test('[P1] 🎒 keyrings come from trophies, hang on the bag (six at most) and stay after a reload', async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  await openTreasure(page);
  await expect(page.getByTestId('open-bag')).toContainText('0/40');
  await page.evaluate(() => {
    const st = (
      globalThis as unknown as {
        __store: { getState(): { profile: Record<string, unknown>; setProfile(p: unknown): void } };
      }
    ).__store.getState();
    // the first at 8 trophies, then one every 50: nine at 408
    st.setProfile({ ...st.profile, trophies: { ...(st.profile.trophies as object), total: 408 } });
  });
  await expect(page.getByTestId('open-bag')).toContainText('9/40');
  await page.getByTestId('open-bag').click();
  const bag = page.getByTestId('bag');
  const card = (id: string) => bag.locator(`[data-testid=bag-card][data-id="${id}"]`);
  const say = page.getByTestId('bag-say');
  await expect(bag.getByTestId('bag-card')).toHaveCount(40);
  await expect(bag.locator('[data-testid=bag-card][data-open]')).toHaveCount(9);
  for (const id of ['shape.0', 'fruit.0', 'num.0', 'gem.0', 'shape.1', 'fruit.1']) await card(id).click();
  await expect(bag).toHaveAttribute('data-worn', '6');
  // a seventh does not fit; one still to come says how many trophies are left; neither changes the bag
  await card('num.1').click();
  await expect(say).toHaveText('가방이 꽉 찼어요');
  await card('gem.2').click();
  await expect(say).toContainText('트로피 150개 더');
  await expect(bag).toHaveAttribute('data-worn', '6');
  // off from the bag itself, then another one on with the keyboard
  await bag.locator('[data-testid=bag-slot][data-id="num.0"]').click();
  await expect(bag).toHaveAttribute('data-worn', '5');
  await expect(card('num.0')).toHaveAttribute('data-open', 'true');
  await card('num.1').focus();
  await page.keyboard.press('Enter');
  await expect(card('num.1')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(bag).toHaveCount(0);
  await expect(page.getByTestId('open-bag')).toBeFocused();
  // the save has landed in IndexedDB → the same six hang there after a reload
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const db: IDBDatabase = await new Promise((r) => {
            const q = indexedDB.open('numberisland');
            q.onsuccess = () => r(q.result);
          });
          const all: { keyringsOn: string[] }[] = await new Promise((r) => {
            const t = db.transaction('profiles').objectStore('profiles').getAll();
            t.onsuccess = () => r(t.result);
          });
          db.close();
          return all[0]?.keyringsOn.join();
        }),
      { timeout: 30_000 },
    )
    .toContain('num.1');
  await page.reload();
  await expect(page.getByTestId('hub')).toBeVisible({ timeout: 30_000 });
  await openTreasure(page);
  await page.getByTestId('open-bag').click();
  await expect(bag).toHaveAttribute('data-owned', '9');
  await expect(bag).toHaveAttribute('data-worn', '6');
  await expect(card('num.1')).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('[A2] 🌳 the number tree grows by right answers, opens by key and by tapping it, and compares with last week’s me only', async ({
  page,
}, info) => {
  const errors = await collectErrors(page);
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  const key = page.getByTestId('open-tree');
  await openTreasure(page);
  await expect(key).toHaveAttribute('data-growth', /^0+$/);
  await key.click();
  const tree = page.getByTestId('tree');
  const spot = (id: string) => tree.locator(`[data-testid=tree-spot][data-skill="${id}"]`);
  // nothing yet: every branch is a bud, no last week, and no word about it
  await expect(tree.locator('[data-testid=tree-spot]:not([data-stage="0"])')).toHaveCount(0);
  await expect(tree.locator('.week-last')).toHaveCount(0);
  await expect(page.getByTestId('week-say')).toHaveText('한 문제만 맞혀도 자라요');
  await page.keyboard.press('Escape');
  await expect(key).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('treasure')).toHaveCount(0);

  type S = { getState(): { profile: Record<string, unknown>; setProfile(p: unknown): void } };
  /** Right answers `now` this week and `last` last week (local days), and a few grown skills. */
  const week = (now: number, last: number) =>
    page.evaluate(
      ([now, last]) => {
        const day = (back: number) => {
          const d = new Date();
          d.setDate(d.getDate() - back);
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        };
        const sinceMonday = (new Date().getDay() + 6) % 7;
        const st = (window as unknown as { __store: S }).__store.getState();
        const grown = { ...(st.profile.grown as object), ADD_CARRY: 14, ADD_NOCARRY: 30, SUB_NOBORROW: 1 };
        const rightDays = [
          { d: day(sinceMonday + 7), n: last },
          { d: day(0), n: now },
        ];
        st.setProfile({ ...st.profile, grown, rightDays });
      },
      [now, last] as const,
    );
  await week(9, 12);
  // the tree on the island itself opens it too
  await page
    .getByRole('button', { name: '숫자 낚시', exact: true })
    .evaluate((el) => (el as HTMLButtonElement).click());
  await expect(async () => {
    const at = await page.evaluate(() => {
      type Cam = { matrixWorldInverse: { elements: number[] }; projectionMatrix: { elements: number[] } };
      const cam = (window as unknown as { __world: { camera: Cam } }).__world.camera;
      const mul = (e: number[], v: number[]) =>
        [0, 1, 2, 3].map((r) => [0, 1, 2, 3].reduce((s, c) => s + (e[c * 4 + r] ?? 0) * (v[c] ?? 0), 0));
      const [x = 0, y = 0, , w = 1] = mul(
        cam.projectionMatrix.elements,
        mul(cam.matrixWorldInverse.elements, [0, 2.4, 0, 1]),
      );
      return { x: ((x / w + 1) / 2) * innerWidth, y: ((1 - y / w) / 2) * innerHeight };
    });
    await page.mouse.click(at.x, at.y);
    await expect(tree).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 30_000 });
  await expect(spot('ADD_NOCARRY')).toHaveAttribute('data-stage', '3');
  await expect(spot('ADD_CARRY')).toHaveAttribute('data-stage', '2');
  await expect(spot('SUB_NOBORROW')).toHaveAttribute('data-stage', '1');
  await spot('ADD_CARRY').click();
  await expect(page.getByTestId('tree-say')).toContainText('14번 맞혔어요');
  await expect(page.getByTestId('tree-say')).toContainText('16번 더 맞히면 열매');
  // fewer than last week: only what was done, no shortfall
  await expect(page.getByTestId('week-say')).toHaveText('이번 주 9문제 해냈어!');
  await page.getByTestId('tree-close').click();
  await week(15, 12);
  await openTreasure(page);
  await key.press('Enter');
  await expect(page.getByTestId('week-say')).toHaveText('지난주보다 3문제 더!');
  await expect(page.getByTestId('tree-week')).toHaveAttribute('data-last', '12');
  await page.keyboard.press('Escape');

  // saved: still there after a reload
  const saved = () =>
    page.evaluate(async () => {
      const open = indexedDB.open('numberisland');
      const db: IDBDatabase = await new Promise((r) => {
        open.onsuccess = () => r(open.result);
      });
      const all: { grown: Record<string, number> }[] = await new Promise((r) => {
        const q = db.transaction('profiles').objectStore('profiles').getAll();
        q.onsuccess = () => r(q.result);
      });
      db.close();
      return all[0]?.grown.ADD_CARRY;
    });
  await expect.poll(saved).toBe(14);
  await page.reload();
  await expect(page.getByTestId('hub')).toBeVisible({ timeout: 30_000 });
  await openTreasure(page);
  await expect(key).toHaveAttribute('data-growth', /3/);
  expect(errors).toEqual([]);
});

interface HubState {
  profile: { maps: Record<string, number> };
  setProfile(p: object): void;
}

test('[A5] 🎁 tomorrow’s map: told today, open on a later day however late, kept after a reload', async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  await startFresh(page, url(info, '/?tier=low'));
  await throughPlacement(page);
  await openTreasure(page);
  await expect(page.getByTestId('tomorrow')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('egg')).toContainText('1판 더');
  /** Promise pizza's second map on the day `ago` days back, with today's play time used up or not. */
  const promise = (ago: number, playedMs: number) =>
    page.evaluate(
      ([ago, playedMs]) => {
        const st = (globalThis as unknown as { __store: { getState(): HubState } }).__store.getState();
        const local = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000 - ago * 86_400_000);
        st.setProfile({
          ...st.profile,
          gift: { day: local.toISOString().slice(0, 10), stage: 'pizza', map: 1 },
          dailyPlayMs: { date: new Date().toISOString().slice(0, 10), ms: playedMs },
        });
      },
      [ago, playedMs] as const,
    );
  /** The profile on disk (a reload right after a change must not race the save on a busy machine). */
  const saved = () =>
    page.evaluate(
      () =>
        new Promise<{ gift: { day: string } | null; maps: Record<string, number>; ms: number }>((ok, no) => {
          const open = indexedDB.open('numberisland');
          open.onerror = () => no(open.error);
          open.onsuccess = () => {
            const all = open.result.transaction('profiles').objectStore('profiles').getAll();
            all.onsuccess = () => {
              const p = all.result[0];
              open.result.close();
              ok({ gift: p.gift, maps: p.maps, ms: p.dailyPlayMs.ms });
            };
          };
        }),
    );
  await promise(0, 9_000_000);
  await openTreasure(page);
  await expect(page.getByTestId('tomorrow')).toContainText('내일');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('gift-open')).toHaveCount(0);
  await expect.poll(async () => (await saved()).ms).toBe(9_000_000);
  // the day's play time is used up: the rest card says what comes tomorrow
  await page.reload();
  await expect(page.getByTestId('rest-tomorrow')).toContainText('내일은', { timeout: 30_000 });
  await page.getByTestId('rest-ok').click();
  await expect(page.getByTestId('gift-open')).toHaveCount(0);
  // nine days later it is still there
  await promise(9, 0);
  await expect.poll(async () => (await saved()).ms, { timeout: 20_000 }).toBe(0);
  await page.reload();
  await expect(page.getByTestId('gift-open')).toBeVisible({ timeout: 30_000 });
  await page.getByTestId('gift-go').click();
  await expect(page.getByTestId('info-card')).toHaveAttribute('data-stage', 'pizza');
  await page.getByTestId('start').click();
  await expect(page.getByTestId('maps')).toHaveAttribute('data-open', '2');
  await expect(page.getByTestId('maps')).toHaveAttribute('data-map', '1');
  await expect.poll(async () => (await saved()).maps.pizza).toBe(2);
  await page.reload();
  await expect(page.getByTestId('hub')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('gift-open')).toHaveCount(0);
  const kept = await page.evaluate(
    () =>
      (globalThis as unknown as { __store: { getState(): HubState } }).__store.getState().profile.maps.pizza,
  );
  expect(kept).toBe(2);
});

test('[P6] 🎆 number festival: enough orbs open it, the island wears the season, and it stays after a reload', async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  const errors = await collectErrors(page);
  await startFresh(page, url(info, '/?tier=low'));
  await throughPlacement(page);
  await expect(page.getByTestId('festival-ready')).toHaveCount(0);
  await openTreasure(page);
  await expect(page.getByTestId('open-festival')).toContainText('구슬 0/8');
  await page.keyboard.press('Escape');
  /** The first `n` games of the island have three stars. */
  const stars = (n: number) =>
    page.evaluate((n) => {
      const st = (globalThis as unknown as { __store: { getState(): FestState } }).__store.getState();
      const stats = { ...st.profile.stageStats };
      for (const s of ['bomb', 'zombie', 'fishing', 'slime', 'escape'].slice(0, n))
        stats[s] = { ...(stats[s] as object), stars: 3, plays: 1 };
      st.setProfile({ ...st.profile, stageStats: stats });
    }, n);
  await stars(3); // nine orbs: past the first mark
  await expect(page.getByTestId('festival-ready')).toContainText('꽃잎 축제');
  await page.getByTestId('festival-start').click();
  await expect(page.getByTestId('festival-ready')).toHaveCount(0);
  const names = () =>
    page.evaluate(() => {
      const found: string[] = [];
      (
        globalThis as unknown as { __world: { scene: { traverse(f: (o: { name: string }) => void): void } } }
      ).__world.scene.traverse((o) => {
        if (o.name.startsWith('season-')) found.push(o.name);
      });
      return found.join();
    });
  await expect.poll(names, { timeout: 20_000 }).toBe('season-spring');
  // the sheet: this one can be taken off and put on again, the next one says how many orbs are left
  await openTreasure(page);
  await page.getByTestId('open-festival').click();
  const sheet = page.getByTestId('festival');
  await expect(sheet).toHaveAttribute('data-worn', 'spring');
  await expect(page.getByTestId('season-autumn')).toContainText('구슬 5개 더');
  // a locked one does nothing (forced: Playwright would wait for it to become enabled)
  await page.getByTestId('season-autumn').click({ force: true });
  await expect(sheet).toHaveAttribute('data-worn', 'spring');
  await page.getByTestId('season-spring').click();
  await expect(sheet).toHaveAttribute('data-worn', '');
  await expect.poll(names, { timeout: 20_000 }).toBe('');
  await page.getByTestId('season-spring').press('Enter');
  await expect(sheet).toHaveAttribute('data-worn', 'spring');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('open-festival')).toBeFocused();
  await page.keyboard.press('Escape');
  // "나중에" is not the end: the waiting festival can be opened from the sheet too
  await stars(5);
  await page.getByTestId('festival-ready').getByRole('button').nth(1).click();
  await openTreasure(page);
  await page.getByTestId('open-festival').click();
  await page.getByTestId('season-autumn').click();
  await expect(sheet).toHaveCount(0);
  await expect.poll(names, { timeout: 20_000 }).toBe('season-autumn');
  // saved: the island still wears it after a reload, and the festival does not ask again
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const open = indexedDB.open('numberisland');
        const db: IDBDatabase = await new Promise((r) => {
          open.onsuccess = () => r(open.result);
        });
        const all: { festivals: Record<number, { worn: number }> }[] = await new Promise((r) => {
          const q = db.transaction('profiles').objectStore('profiles').getAll();
          q.onsuccess = () => r(q.result);
        });
        db.close();
        return all[0]?.festivals[1]?.worn;
      }),
    )
    .toBe(2);
  await page.reload();
  await expect(page.getByTestId('hub')).toBeVisible({ timeout: 30_000 });
  await expect.poll(names, { timeout: 30_000 }).toBe('season-autumn');
  await expect(page.getByTestId('festival-ready')).toHaveCount(0);
  expect(errors.filter((e) => !/Device Lost|Instance|popErrorScope|\[render\]|experimental/.test(e))).toEqual(
    [],
  );
});

test('[A3] a big moment is skipped by any key, a click or its button, and the key does not press what comes next', async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  const errors = await collectErrors(page);
  await startFresh(page, url(info, '/?tier=low'));
  await throughPlacement(page);
  const moment = page.getByTestId('ceremony');
  // this machine draws five frames a second: hold the moment's own end back, so only the skip can close it here
  await page.evaluate(() => {
    const real = window.setTimeout;
    window.setTimeout = ((f: () => void, ms?: number) => real(f, ms === 2800 ? 20_000 : ms)) as never;
  });
  await showCeremony(page, 'record');
  await expect(moment).toContainText('신기록');
  await page.waitForTimeout(1000);
  await page.keyboard.press('Enter');
  await expect(moment).toHaveCount(0, { timeout: 5000 });
  // Enter ended the moment only: the card is there, "again" is ready but was not pressed
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('again')).toBeFocused();
  await page.getByTestId('to-hub').click();
  await showCeremony(page, 'course');
  await expect(moment).toContainText('새 코스');
  await page.waitForTimeout(1000);
  await page.getByTestId('ceremony-skip').click({ force: true });
  await expect(moment).toHaveCount(0, { timeout: 5000 });
  await page.getByTestId('to-hub').click();
  await showCeremony(page, 'evolve');
  await expect(moment).toContainText('친구가 자랐어요');
  await page.waitForTimeout(1000);
  await page.keyboard.press('ArrowRight');
  await expect(moment).toHaveCount(0, { timeout: 5000 });
  await expect(page.getByTestId('info-card')).toHaveAttribute('data-stage', 'fishing');
  // reduced motion: the same moment, standing still
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await showCeremony(page, 'first');
  await expect(moment).toHaveAttribute('data-still', 'true');
  await expect(moment).toContainText('첫 성공');
  expect(await moment.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
  await expect(page.getByTestId('result')).toBeVisible({ timeout: 30_000 });
  expect(errors.filter((e) => !/Device Lost|Instance|popErrorScope|\[render\]|experimental/.test(e))).toEqual(
    [],
  );
});

interface FestState {
  profile: { stageStats: Record<string, unknown> };
  setProfile(p: object): void;
}
