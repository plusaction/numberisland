/** Nothing stops the picture while the child plays (D148): shaders are made before a thing is seen, not when. */
import { expect, type Page, test } from '@playwright/test';
import { startFresh, throughPlacement, url } from './helpers';

type Made = { on: boolean; made: string[] };
type Game = {
  __late: Made;
  __world: {
    ready: boolean;
    settled: boolean;
    renderer: { backend: Record<string, unknown> };
  };
  __hub(): { place: string | null } | null;
  __island: { festival(): void };
  __store: { getState(): { profile: Record<string, unknown>; setProfile(p: unknown): void } };
};

/** Notes every shader made at once, on the spot, for a picture that is on screen. */
const watch = (page: Page) =>
  page.evaluate(() => {
    const g = globalThis as unknown as Game;
    g.__late = { on: true, made: [] };
    const backend = g.__world.renderer.backend;
    type Ro = { object: { name: string; type: string; parent: unknown }; material: { name: string } };
    const make = backend.createRenderPipeline as (ro: Ro, promises?: unknown) => unknown;
    backend.createRenderPipeline = function (ro: Ro, promises?: unknown) {
      if (g.__late.on && g.__world.ready && !promises)
        g.__late.made.push(`${ro.material.name} ${ro.object.name || ro.object.type}`);
      return make.call(this, ro, promises);
    };
  });

test('[E1] walking, a new thing on the island and the fireworks make no shader in front of the child', async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  await startFresh(page, url(info, '/?tier=high'));
  await throughPlacement(page);
  await page.waitForFunction(() => {
    const g = globalThis as unknown as Game;
    return g.__world.ready && g.__world.settled && !!g.__hub?.();
  });
  await watch(page);
  // footprints, puffs, what the walk brings into view
  for (const key of ['ArrowRight', 'ArrowUp', 'ArrowLeft']) {
    await page.keyboard.down(key);
    await page.waitForTimeout(1500);
    await page.keyboard.up(key);
  }
  // the last favour's thing, a new friend's place, the lamps round the lawn, gems' decorations
  await page.evaluate(() => {
    const st = (globalThis as unknown as Game).__store.getState();
    const p = structuredClone(st.profile) as {
      favors: Record<number, unknown>;
      economy: { coins: number };
    };
    p.favors[1] = { done: 5, from: 0 };
    p.economy.coins = 700;
    st.setProfile(p);
  });
  await page.waitForTimeout(4000);
  await page.evaluate(() => (globalThis as unknown as Game).__island.festival());
  await page.waitForTimeout(4000);
  const made = await page.evaluate(() => (globalThis as unknown as Game).__late.made);
  expect(made).toEqual([]);
});

test('[E1] the debug sheet shows how evenly the pictures come', async ({ page }, info) => {
  await startFresh(page, url(info, '/?debug=1'));
  const hud = page.getByTestId('debug-hud');
  await expect(hud).toContainText('smooth:', { timeout: 60_000 });
  await expect(hud).toContainText('longest:');
  await expect(hud).toHaveAttribute('data-smooth', /^\d+$/);
});
