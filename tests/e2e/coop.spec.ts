import { expect, type Page, test } from '@playwright/test';
import { collectErrors, startFresh, throughPlacement, url } from './helpers';

/**
 * [G6] V3 2.2 🤝 둘이 동시에 — 🫧 비눗방울 with two children at once: each picks their own number step,
 * P1 (W A S D · Space) and P2 (arrows · Enter) answer in the very same frame, two fingers on the two halves
 * of the screen both count, a lane that is through waits, and the result card shows both children.
 */
type Lane = { phase: string; core: { correct: number; index: number } };
type Coop = {
  runtime: {
    state: { lanes: [Lane, Lane]; tick: number };
    screenPos(seat: 1 | 2, id: number): { x: number; y: number } | null;
  };
  solveOne(seat: 1 | 2): void;
  targets(seat: 1 | 2): number[];
  answer(seat: 1 | 2): number | null;
  cursor(seat: 1 | 2): number;
  info(): { coop: boolean; steps: [number, number]; phase: [string, string] };
};
const coop = (page: Page) =>
  page.evaluate(() => {
    const s = (globalThis as unknown as { __stage: Coop }).__stage;
    const st = s.runtime.state;
    return { info: s.info(), lanes: st.lanes.map((l) => ({ phase: l.phase, ...l.core })) };
  });
test('[G6] 둘이 동시에: own steps, same-frame keys, two fingers, both on the result', async ({
  page,
}, info) => {
  const errors = await collectErrors(page);
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  await page.evaluate(() =>
    (globalThis as { __store?: { getState(): { select(s: string): void } } }).__store
      ?.getState()
      .select('bubble'),
  );
  await page.getByTestId('together').click();
  await expect(page.getByTestId('together')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('start').click();
  await page.getByTestId('go').click();
  await expect(page.getByTestId('coop-ready')).toBeVisible();

  // G6: each child at their own level — P2 moves their own card twice, P1's stays
  const p1Before = await page.getByTestId('coop-step-n-1').locator('b').textContent();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('coop-step-n-1').locator('b')).toHaveText(p1Before ?? '1');
  await expect(page.getByTestId('coop-step-n-2').locator('b')).toHaveText(String(Number(p1Before) + 2));
  await page.getByTestId('coop-go').click();
  await expect(page.locator('[data-coop=play]')).toBeVisible();
  await expect.poll(async () => (await coop(page)).lanes.map((l) => l.phase).join()).toBe('play,play');
  // the round's clock runs once its picture is on screen (keys before that are not for this round)
  await expect
    .poll(
      () => page.evaluate(() => (globalThis as unknown as { __stage: Coop }).__stage.runtime.state.tick),
      {
        timeout: 20000,
      },
    )
    .toBeGreaterThan(30);
  const start = await coop(page);
  expect(start.info.steps).toEqual([Number(p1Before), Number(p1Before) + 2]);

  // both children answer in the same frame: each walks their own cursor to the right bubble, then
  // Space and Enter go down together
  const walk = async (seat: 1 | 2, key: string) => {
    const want = await page.evaluate((seat) => {
      const s = (globalThis as unknown as { __stage: Coop }).__stage;
      const ids = s.targets(seat);
      const at = ids.indexOf(s.answer(seat) ?? -1);
      return at < 0 ? -1 : (at - s.cursor(seat) + ids.length) % ids.length;
    }, seat);
    expect(want).toBeGreaterThanOrEqual(0);
    // a child's presses are frames apart (two in one 60 Hz frame are one press)
    for (let i = 0; i < want; i++) {
      await page.keyboard.press(key);
      await page.waitForTimeout(80);
    }
  };
  await walk(1, 'KeyD');
  await walk(2, 'ArrowRight');
  await page.waitForTimeout(80);
  await page.keyboard.down('Space');
  await page.keyboard.down('Enter');
  await page.keyboard.up('Space');
  await page.keyboard.up('Enter');
  await expect.poll(async () => (await coop(page)).lanes.map((l) => l.correct).join()).toBe('1,1');

  // two fingers at once, one per half: both count (one finger alone owns the whole screen elsewhere)
  await expect
    .poll(async () => (await coop(page)).lanes.map((l) => l.phase).join(), { timeout: 8000 })
    .toBe('play,play');
  const spots = await page.evaluate(() => {
    const s = (globalThis as unknown as { __stage: Coop }).__stage;
    return ([1, 2] as const).map((seat) => s.runtime.screenPos(seat, s.answer(seat) ?? -1));
  });
  const box = await page.getByTestId('world-canvas').boundingBox();
  if (!box) throw new Error('no canvas');
  const px = (p: { x: number; y: number } | null) => ({
    x: box.x + (((p?.x ?? 0) + 1) / 2) * box.width,
    y: box.y + ((1 - (p?.y ?? 0)) / 2) * box.height,
  });
  const [a, b] = spots.map(px) as [{ x: number; y: number }, { x: number; y: number }];
  expect(a.x).toBeLessThan(box.x + box.width / 2);
  expect(b.x).toBeGreaterThan(box.x + box.width / 2);
  // real multi-touch through the browser (CDP): finger 1 lands on the left and stays, finger 2 lands on the
  // right while it is still down, then both lift
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchEnd', points: { x: number; y: number; id: number }[]) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map((p) => ({ x: p.x, y: p.y, id: p.id, radiusX: 4, radiusY: 4, force: 1 })),
    });
  await touch('touchStart', [{ ...a, id: 1 }]);
  await touch('touchStart', [
    { ...a, id: 1 },
    { ...b, id: 2 },
  ]);
  await touch('touchEnd', []);
  await expect.poll(async () => (await coop(page)).lanes.map((l) => l.correct).join()).toBe('2,2');

  // P1 finishes alone: their lane waits (no clock), P2 is still playing
  for (let i = 0; i < 400; i++) {
    const s = await coop(page);
    if (s.lanes[0]?.phase === 'done') break;
    await page.evaluate(() => (globalThis as unknown as { __stage: Coop }).__stage.solveOne(1));
    await page.waitForTimeout(60);
  }
  await expect(page.getByTestId('coop-lane-1')).toHaveAttribute('data-done', 'true');
  expect((await coop(page)).lanes[1]?.phase).not.toBe('done');
  await expect(page.locator('[data-testid=stage]')).toBeVisible();

  // P2 finishes: the round ends and the result card shows both children
  for (let i = 0; i < 400; i++) {
    if (await page.getByTestId('duo-result').isVisible()) break;
    await page.evaluate(() => (globalThis as unknown as { __stage: Coop }).__stage.solveOne(2));
    await page.waitForTimeout(60);
  }
  await expect(page.getByTestId('duo-result')).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId('duo-result')).toContainText('1P');
  await expect(page.getByTestId('duo-result')).toContainText('2P');
  expect(errors).toEqual([]);
});

/**
 * [G6] V3 2.2 — 🍕 피자 and 🚂 기차 with two children at once: each lane keeps its own role all round (left
 * adds, right takes away), both finish, and the result card shows both children.
 */
for (const stage of ['pizza', 'train'] as const) {
  test(`[G6] 둘이 동시에 ${stage}: 1P 덧셈 칸 · 2P 뺄셈 칸, 둘 다 끝나야 결과`, async ({ page }, info) => {
    const errors = await collectErrors(page);
    await startFresh(page, url(info, '/'));
    await throughPlacement(page);
    await page.evaluate(
      (s) =>
        (globalThis as { __store?: { getState(): { select(s: string): void } } }).__store
          ?.getState()
          .select(s),
      stage,
    );
    await page.getByTestId('together').click();
    await page.getByTestId('start').click();
    await page.getByTestId('go').click();
    await page.getByTestId('coop-go').click();
    await expect(page.locator('[data-coop=play]')).toBeVisible();
    const signs = { 1: new Set<string>(), 2: new Set<string>() };
    for (let i = 0; i < 900; i++) {
      if (await page.getByTestId('duo-result').isVisible()) break;
      for (const seat of [1, 2] as const) {
        const lane = page.getByTestId(`coop-lane-${seat}`);
        if ((await lane.getAttribute('data-done')) !== 'true') {
          const text = (await lane.textContent()) ?? '';
          if (text.includes('+')) signs[seat].add('+');
          if (/[-−]/u.test(text)) signs[seat].add('-');
        }
      }
      await page.evaluate(() => {
        const s = (globalThis as unknown as { __stage?: Coop }).__stage;
        s?.solveOne(1);
        s?.solveOne(2);
      });
      await page.waitForTimeout(80);
    }
    await expect(page.getByTestId('duo-result')).toBeVisible({ timeout: 20000 });
    expect([...signs[1]]).toEqual(['+']);
    expect([...signs[2]]).toEqual(['-']);
    expect(errors).toEqual([]);
  });
}
