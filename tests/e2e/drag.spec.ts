import { expect, type Page, test } from '@playwright/test';
import { collectErrors, url } from './helpers';
import { type Hook, open, ready, spot } from './play';

/** V3.1 Phase 2: toys that are dragged. Dropped in place they are played, anywhere else they go home. */
const state = (page: Page) =>
  page.evaluate(() => {
    const s = (globalThis as unknown as Hook).__stage.runtime.state as Hook['__stage']['runtime']['state'] & {
      hooked: number | null;
    };
    return { phase: s.phase, index: s.core.index, wrong: s.core.puzzleWrong, hooked: s.hooked };
  });
async function drag(page: Page, a: { x: number; y: number }, b: { x: number; y: number }, shot?: string) {
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x + 6, a.y - 4);
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 3 });
  if (shot) {
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${shot}-1.png` });
  }
  await page.mouse.move(b.x, b.y, { steps: 3 });
  if (shot) {
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${shot}-2.png` });
  }
  await page.mouse.up();
}

const GAP = 900;
const answer = (page: Page) =>
  page.evaluate(() => {
    const p = (
      globalThis as unknown as {
        __stage: {
          runtime: {
            state: { puzzle: { cars: number[]; gap: number; choices: { id: number; value: number }[] } };
          };
        };
      }
    ).__stage.runtime.state.puzzle;
    return p.choices.find((c) => c.value === p.cars[p.gap])?.id ?? -1;
  });

test('[V3.1 2.2] 기차: 끌어서 끼우고, 딴 데 놓으면 제자리로, 누르기와 키보드로도 된다', async ({
  page,
}, info) => {
  test.setTimeout(240_000);
  const errors = await collectErrors(page);
  await open(page, 'train', 2, url(info, '/?tier=low'));
  const shots = process.env.SHOTS;
  // let go in the middle of nowhere: nothing counts
  let id = await answer(page);
  await page.waitForTimeout(1500); // the train has rolled in
  await drag(page, await spot(page, id), { x: 1180, y: 380 });
  await page.waitForTimeout(700);
  expect(await state(page)).toEqual({ phase: 'play', index: 0, wrong: 0, hooked: null });
  // a wrong car over the gap: it clunks back
  await drag(page, await spot(page, (id + 1) % 3), await spot(page, GAP));
  await expect.poll(async () => (await state(page)).wrong).toBe(1);
  await ready(page);
  await page.waitForTimeout(600);
  // the right one, dragged onto the bed
  await drag(page, await spot(page, id), await spot(page, GAP), shots && `${shots}/train`);
  await expect.poll(async () => (await state(page)).phase).toBe('go');
  if (shots) await page.screenshot({ path: `${shots}/train-3.png` });
  await expect.poll(async () => (await state(page)).index, { timeout: 30_000 }).toBe(1);
  await ready(page);
  await page.waitForTimeout(1500);
  // a plain click still plays it
  id = await answer(page);
  const at = await spot(page, id);
  await page.mouse.click(at.x, at.y);
  await expect.poll(async () => (await state(page)).phase).toBe('go');
  await expect.poll(async () => (await state(page)).index, { timeout: 30_000 }).toBe(2);
  await ready(page);
  // and so do the keys
  id = await answer(page);
  for (let k = 0; k < id; k++) await page.keyboard.press('ArrowRight');
  const before = await state(page);
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await state(page)).phase).not.toBe(before.phase);
  expect(errors).toEqual([]);
});
