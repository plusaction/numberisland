import { expect, test } from '@playwright/test';
import { url } from './helpers';

/** [S7] One of the first files does not arrive (weak Wi-Fi, a busy server): the splash must not stay for good. */
test('[S7] a first file that fails once: the page opens again by itself', async ({ page }, info) => {
  let blocked = 0;
  await page.route(/\/assets\/balance-[^/]+\.js$/, (route) =>
    blocked++ === 0 ? route.fulfill({ status: 403, contentType: 'text/html', body: 'no' }) : route.continue(),
  );
  await page.goto(url(info, '/?tier=low&nosw'));
  await expect(page.getByText('모험 시작!')).toBeVisible({ timeout: 90_000 });
  expect(blocked).toBeGreaterThan(1);
  expect(await page.evaluate(() => sessionStorage.getItem('ni:boot-retry'))).toBeNull();
});

test('[S7] a style sheet that fails once is fetched again too', async ({ page }, info) => {
  let blocked = 0;
  await page.route(/\/assets\/index-[^/]+\.css$/, (route) =>
    blocked++ === 0 ? route.fulfill({ status: 503, body: '' }) : route.continue(),
  );
  await page.goto(url(info, '/?tier=low&nosw'));
  await expect.poll(() => blocked, { timeout: 60_000 }).toBeGreaterThan(1);
  await expect(page.getByText('모험 시작!')).toBeVisible({ timeout: 90_000 });
});

test('[S7] a first file that never arrives: three tries, then a key — never an endless loop', async ({
  page,
}, info) => {
  test.setTimeout(240_000);
  let opened = 0;
  let broken = true;
  page.on('framenavigated', () => opened++);
  await page.route(/\/assets\/balance-[^/]+\.js$/, (route) => (broken ? route.abort() : route.continue()));
  await page.goto(url(info, '/?tier=low&nosw'));
  const key = page.getByRole('button', { name: '다시 열기' });
  await expect(key).toBeVisible({ timeout: 90_000 });
  expect(opened).toBe(4);
  await page.waitForTimeout(6000);
  expect(opened).toBe(4);
  broken = false;
  await key.click();
  await expect(page.getByText('모험 시작!')).toBeVisible({ timeout: 90_000 });
});

test('[S7] once the game runs, a late style sheet that fails never reopens the page', async ({
  page,
}, info) => {
  await page.goto(url(info, '/?tier=low&nosw'));
  await expect(page.getByText('모험 시작!')).toBeVisible({ timeout: 90_000 });
  await page.waitForLoadState('load');
  let opened = 0;
  page.on('framenavigated', () => opened++);
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        const l = document.createElement('link');
        l.rel = 'stylesheet';
        l.href = './assets/missing.css?x=1';
        l.onerror = l.onload = () => done();
        document.head.append(l);
      }),
  );
  await page.waitForTimeout(3000);
  expect(opened).toBe(0);
});
