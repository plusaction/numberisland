import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { openTreasure, showCeremony, startFresh, throughPlacement, url } from './helpers';

/** Serious / critical axe violations on the current screen (the 3D canvas is decoration for axe). */
async function violations(page: Page) {
  const r = await new AxeBuilder({ page }).exclude('canvas').analyze();
  return r.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
}

test('[S2] no serious accessibility violations: welcome, island, settings, stage', async ({ page }, info) => {
  test.setTimeout(240_000);
  await startFresh(page, url(info, '/'));
  expect(await violations(page), 'welcome').toEqual([]);
  await throughPlacement(page);
  expect(await violations(page), 'island').toEqual([]);
  await page.getByTestId('open-settings').click();
  await expect(page.getByTestId('settings')).toBeVisible();
  expect(await violations(page), 'settings').toEqual([]);
  // Tab never leaves the sheet; closing gives the focus back to the gear key
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('[data-testid=settings]'))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('open-settings')).toBeFocused();
  for (const stage of ['fishing', 'race'] as const) {
    await page.evaluate(
      (s) =>
        (globalThis as unknown as { __store: { getState(): { select(x: string): void } } }).__store
          .getState()
          .select(s),
      stage,
    );
    await page.getByTestId('start').click();
    await expect(page.getByTestId('intro')).toBeVisible();
    expect(await violations(page), `${stage} intro`).toEqual([]);
    await page.getByTestId('go').click();
    await page
      .getByTestId('skip-tutorial')
      .click({ timeout: 20_000 })
      .catch(() => {});
    await expect(page.getByTestId('stage')).toBeVisible();
    await page.waitForTimeout(2500); // past the intro cut
    expect(await violations(page), stage).toEqual([]);
    await page.getByTestId('exit').click();
    await expect(page.getByTestId('hub')).toBeVisible({ timeout: 30_000 });
  }
});

test.describe('without the offline copy', () => {
  // the service worker would hand the chunk over from its cache
  test.use({ serviceWorkers: 'block' });
  test('[V4] chunks lost in a short outage are fetched again: no crash card, no reload', async ({
    page,
  }, info) => {
    await startFresh(page, url(info, '/'));
    await throughPlacement(page);
    await page.evaluate(() => {
      (globalThis as { __sameTab?: boolean }).__sameTab = true;
    });
    // the connection drops for a second and a half, from the first chunk the game asks for
    let from = 0;
    let lost = 0;
    await page.route(/\/assets\/.*\.js/, (route) => {
      from ||= Date.now();
      if (Date.now() - from > 1500) return route.continue();
      lost++;
      return route.abort();
    });
    await openStage(page, 'fishing', 1);
    expect(lost).toBeGreaterThan(1);
    await expect(page.getByTestId('ui-crash')).toHaveCount(0);
    expect(await page.evaluate(() => (globalThis as { __sameTab?: boolean }).__sameTab)).toBe(true);
  });
});

test('[S2] a crashing screen shows the friendly retry card, not a blank page', async ({ page }, info) => {
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  await page.evaluate(() => {
    (globalThis as { __crashUi?: boolean }).__crashUi = true;
    // any state change re-renders the island screen, which now throws
    (globalThis as unknown as { __store: { getState(): { select(x: string): void } } }).__store
      .getState()
      .select('bomb');
  });
  await expect(page.getByTestId('ui-crash')).toBeVisible();
  await expect(page.getByRole('button', { name: '다시 해 볼까?' })).toBeVisible();
});

import { ISLAND_IDS, ISLAND_STAGES, PLAYABLE } from '../../src/domain/stage/types';

type Hook = {
  __store: {
    getState(): {
      profile: { settings: Record<string, unknown>; tutorialSeen: Record<string, boolean> };
      setProfile(p: unknown): void;
      sail(i: number): void;
      select(s: string): void;
      go(s: string): void;
    };
  };
  __stage: { info(): { acceptsInput: boolean; calm: boolean; phase: string }; solveOne(): void };
};

/** Open a stage on any island straight from the island screen (tutorials marked seen). */
async function openStage(page: Page, stage: string, island: number) {
  await page.evaluate(
    ([s, i]) => {
      const st = (globalThis as unknown as Hook).__store.getState();
      const p = structuredClone(st.profile);
      p.settings.allIslands = true;
      p.tutorialSeen[s as string] = true;
      st.setProfile(p);
      st.sail(i as number);
      st.select(s as string);
      st.go('intro');
    },
    [stage, island] as const,
  );
  await page.getByTestId('go').click();
  await expect(page.getByTestId('stage')).toHaveAttribute('data-stage', stage, { timeout: 30_000 });
}

/**
 * V2 R7: every stage (all islands) and the result screen pass axe; one run per renderer is enough.
 * One test per island (together every stage), so that they can run side by side.
 */
for (const island of ISLAND_IDS)
  test(`[V2 R7] axe: 섬 ${island} every stage`, async ({ page }, info) => {
    test.skip(info.project.name !== 'webgl', 'one renderer is enough for the DOM checks');
    test.setTimeout(600_000);
    await startFresh(page, url(info, '/'));
    await throughPlacement(page);
    const found: string[] = [];
    for (const stage of ISLAND_STAGES[island].filter((s) => PLAYABLE.includes(s))) {
      await openStage(page, stage, island);
      await page.waitForTimeout(2200); // past the intro cut
      for (const v of await violations(page)) found.push(`${stage}: ${v}`);
      await page.getByTestId('exit').click();
      await expect(page.getByTestId('hub')).toBeVisible({ timeout: 30_000 });
    }
    expect(found).toEqual([]);
  });

test('[V2 R7] axe: the result screen', async ({ page }, info) => {
  test.skip(info.project.name !== 'webgl', 'one renderer is enough for the DOM checks');
  test.setTimeout(300_000);
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  const found: string[] = [];
  // play one round of bubble by the solution
  await openStage(page, 'bubble', 2);
  for (let k = 0; k < 40; k++) {
    if (await page.getByTestId('result').isVisible()) break;
    const ready = await page.evaluate(() => (globalThis as unknown as Hook).__stage?.info().acceptsInput);
    if (ready) await page.evaluate(() => (globalThis as unknown as Hook).__stage.solveOne());
    await page.waitForTimeout(400);
  }
  await expect(page.getByTestId('result')).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(1500);
  for (const v of await violations(page)) found.push(`result: ${v}`);
  expect(found).toEqual([]);
});

/** V2 R7: "움직임 줄이기" — the system setting reaches the stage (no shake, calm life) and no CSS loops run. */
test('[V2 R7] reduced motion: system setting calms the stage and the screen', async ({ page }, info) => {
  test.skip(info.project.name !== 'webgl', 'one renderer is enough');
  test.setTimeout(240_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  const loops = () =>
    page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => {
          const t = a.effect?.getComputedTiming();
          return (
            a.playState === 'running' &&
            t &&
            t.iterations === Number.POSITIVE_INFINITY &&
            Number(t.duration) > 50
          );
        })
        .map((a) => (a as CSSAnimation).animationName ?? 'anim'),
    );
  expect(await loops(), 'island').toEqual([]);
  await openStage(page, 'fishing', 1);
  await page.waitForTimeout(2200);
  expect(await page.evaluate(() => (globalThis as unknown as Hook).__stage.info().calm)).toBe(true);
  expect(await loops(), 'stage').toEqual([]);
});

test('[S2] 괴물 도감 sheet: no serious axe violations, Tab stays inside, Esc gives focus back', async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  await openTreasure(page);
  await page.getByTestId('open-festival').click();
  await expect(page.getByTestId('festival')).toBeVisible();
  expect(await violations(page), 'festival').toEqual([]);
  await page.keyboard.press('Escape');
  await page.getByTestId('open-dex').click();
  await expect(page.getByTestId('dex')).toBeVisible();
  expect(await violations(page), 'dex').toEqual([]);
  for (let i = 0; i < 70; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('[data-testid=dex]'))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('dex')).toHaveCount(0);
  await expect(page.getByTestId('open-dex')).toBeFocused();
});

test('[S2] [A3] big moments: no serious axe violations while they are up', async ({ page }, info) => {
  await startFresh(page, url(info, '/?tier=low'));
  await throughPlacement(page);
  for (const kind of ['first', 'course', 'record', 'evolve'] as const) {
    // standing still, so the check reads the finished picture and not a letter half faded in
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await showCeremony(page, kind);
    await expect(page.getByTestId('ceremony')).toBeVisible();
    expect(await violations(page), kind).toEqual([]);
    await expect(page.getByTestId('ceremony')).toHaveCount(0, { timeout: 10_000 });
    if (kind !== 'evolve') await page.getByTestId('to-hub').click();
  }
});

test('[S2] 🎒 가방 sheet: no serious axe violations, Tab stays inside, Esc gives focus back', async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  // some owned and hanging, some still to come: both looks are checked
  await page.evaluate(() => {
    const st = (
      globalThis as unknown as {
        __store: { getState(): { profile: Record<string, unknown>; setProfile(p: unknown): void } };
      }
    ).__store.getState();
    const badges = ['noHint', 'perfect', 'special'].map((k) => `frog.${k}`);
    st.setProfile({ ...st.profile, badges, keyringsOn: ['shape.0', 'num.0'] });
  });
  await openTreasure(page);
  await page.getByTestId('open-bag').click();
  await expect(page.getByTestId('bag')).toHaveAttribute('data-worn', '2');
  expect(await violations(page), 'bag').toEqual([]);
  for (let i = 0; i < 46; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('[data-testid=bag]'))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('bag')).toHaveCount(0);
  await expect(page.getByTestId('open-bag')).toBeFocused();
});

test('[S2] 🌳 숫자 나무 sheet: no serious axe violations, Tab stays inside, Esc gives focus back', async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  // every stage from bud to fruit and both week bars are on screen
  await page.evaluate(() => {
    const st = (
      globalThis as unknown as {
        __store: { getState(): { profile: Record<string, unknown>; setProfile(p: unknown): void } };
      }
    ).__store.getState();
    const grown = { ...(st.profile.grown as object), ADD_CARRY: 14, ADD_NOCARRY: 30, SUB_NOBORROW: 1 };
    const day = (back: number) => new Date(Date.now() - back * 86_400_000).toISOString().slice(0, 10);
    const sinceMonday = (new Date().getUTCDay() + 6) % 7;
    const rightDays = [
      { d: day(sinceMonday + 7), n: 5 },
      { d: day(0), n: 8 },
    ];
    st.setProfile({ ...st.profile, grown, rightDays });
  });
  await openTreasure(page);
  expect(await violations(page), 'treasure').toEqual([]);
  await page.getByTestId('open-tree').click();
  await expect(page.getByTestId('tree-week')).toHaveAttribute('data-last', '5');
  expect(await violations(page), 'tree').toEqual([]);
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('[data-testid=tree]'))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('tree')).toHaveCount(0);
  await expect(page.getByTestId('open-tree')).toBeFocused();
});
