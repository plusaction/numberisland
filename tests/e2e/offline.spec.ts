import { expect, test } from '@playwright/test';
import { throughPlacement, url } from './helpers';
import type { Hook } from './play';

/**
 * [S7] PWA (D52): after the first visit the service worker keeps this version on the device, so the game
 * starts again with the network switched off.
 */
test('[S7] second visit starts offline (service worker cache)', async ({ page, context }, info) => {
  test.setTimeout(600_000);
  await page.goto(url(info, '/?tier=low'));
  await expect(page.getByText('모험 시작!')).toBeVisible({ timeout: 60_000 });
  // wait until the worker has cached everything and controls the page
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 30_000 })
    .toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('모험 시작!')).toBeVisible({ timeout: 60_000 });
  await expect
    .poll(() => page.evaluate(() => !!(globalThis as { __world?: unknown }).__world), { timeout: 60_000 })
    .toBe(true);
  // V3.1 5.6: a whole round without the network, from the island to the stars — the stage's code, its sounds,
  // voices and pictures all come from the device; nothing even tries to leave it (P1)
  const away: string[] = [];
  page.on('requestfailed', (r) => away.push(r.url()));
  await throughPlacement(page);
  for (const stage of ['submarine', 'slime']) {
    await page.evaluate((s) => {
      const st = (globalThis as unknown as Hook).__store.getState();
      st.select?.(s);
      st.go?.('intro');
    }, stage);
    await page.getByTestId('go').click();
    await expect(page.getByTestId('stage')).toHaveAttribute('data-stage', stage, { timeout: 30_000 });
    await page
      .getByTestId('skip-tutorial')
      .click({ timeout: 20_000 })
      .catch(() => {});
    await expect(page.getByTestId('tutorial')).toHaveCount(0, { timeout: 60_000 });
    await expect(async () => {
      await page.evaluate(() => {
        const g = globalThis as unknown as Hook & { __stage?: { solveOne(): void } };
        if (g.__stage?.info().acceptsInput) g.__stage.solveOne();
      });
      await expect(page.getByTestId('result')).toBeVisible({ timeout: 700 });
    }).toPass({ timeout: 180_000, intervals: [100] });
    await expect(page.getByTestId('result-stars')).toHaveAttribute('data-stars', /[1-3]/);
    await page.getByTestId('to-hub').click();
    await expect(page.getByTestId('hub')).toBeVisible({ timeout: 30_000 });
  }
  expect(away, 'requests that needed the network').toEqual([]);
  await context.setOffline(false);
});
