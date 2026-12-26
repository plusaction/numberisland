import { expect, type Page, test } from '@playwright/test';
import { collectErrors, url } from './helpers';
import { open, ready, spot } from './play';

/** V3.1 3.4: the scale also takes two small weights; the first one stays and comes off for free. */
interface Scale {
  phase: string;
  on: number[];
  core: { index: number; puzzleWrong: number; highlights: string[] };
  puzzle: { a: number; b: number; op: '+' | '-'; c: number; weights: { id: number; value: number }[] };
}
const state = (page: Page) =>
  page.evaluate(
    () => (globalThis as unknown as { __stage: { runtime: { state: Scale } } }).__stage.runtime.state,
  );
const need = (s: Scale) =>
  (s.puzzle.op === '+' ? s.puzzle.a + s.puzzle.b : s.puzzle.a - s.puzzle.b) - s.puzzle.c;
const pair = (s: Scale) => {
  const w = s.puzzle.weights;
  for (const x of w) for (const y of w) if (x.id < y.id && x.value + y.value === need(s)) return [x.id, y.id];
  return null;
};
const tap = async (page: Page, id: number) => {
  const at = await spot(page, id);
  await page.mouse.click(at.x, at.y);
};

test('[V3.1 3.4] 저울: 작은 추 두 개로도 수평이 되고, 올린 추는 그냥 내릴 수 있다', async ({
  page,
}, info) => {
  test.setTimeout(240_000);
  const errors = await collectErrors(page);
  const shots = process.env.SHOTS;
  if (process.env.PHONE) await page.setViewportSize({ width: 390, height: 844 });
  await open(page, 'scale', 2, url(info, '/?tier=low'));
  await page.waitForTimeout(1500); // the camera and the shelf have settled
  let s = await state(page);
  if (shots) await page.screenshot({ path: `${shots}/scale-0.png` });
  // one weight each until a shelf with two small ones comes
  while (!pair(s)) {
    await tap(page, s.puzzle.weights.find((w) => w.value === need(s))?.id ?? -1);
    const { index } = s.core;
    await expect.poll(async () => (await state(page)).core.index, { timeout: 30_000 }).toBe(index + 1);
    await ready(page);
    s = await state(page);
  }
  const [a = -1, b = -1] = pair(s) ?? [];
  await page.waitForTimeout(600);
  await tap(page, a);
  await expect.poll(async () => (await state(page)).on).toEqual([a]);
  await page.waitForTimeout(1800);
  if (shots) await page.screenshot({ path: `${shots}/scale-1.png` });
  expect((await state(page)).core.puzzleWrong).toBe(0);
  // Backspace lets it go, a second tap puts it back
  await page.keyboard.press('Backspace');
  await expect.poll(async () => (await state(page)).on).toEqual([]);
  await page.waitForTimeout(800);
  await tap(page, a);
  await expect.poll(async () => (await state(page)).on).toEqual([a]);
  await page.waitForTimeout(800);
  await tap(page, b);
  await expect.poll(async () => (await state(page)).phase).toBe('level');
  await page.waitForTimeout(900);
  if (shots) await page.screenshot({ path: `${shots}/scale-2.png` });
  expect((await state(page)).core.highlights).toContain('otherWay');
  expect(errors).toEqual([]);
});
