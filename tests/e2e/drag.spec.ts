import { expect, type Page, test } from '@playwright/test';
import { COIN_ID } from '../../src/stages/coins/rules';
import { HOP_ID } from '../../src/stages/kangaroo/rules';
import { KEY_ID } from '../../src/stages/submarine/rules';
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
/** A right car, or a wrong one (two cars may be right: "2" and "8−6"). */
const answer = (page: Page, right = true) =>
  page.evaluate((right) => {
    const p = (
      globalThis as unknown as {
        __stage: {
          runtime: {
            state: { puzzle: { cars: number[]; gap: number; choices: { id: number; value: number }[] } };
          };
        };
      }
    ).__stage.runtime.state.puzzle;
    return p.choices.find((c) => (c.value === p.cars[p.gap]) === right)?.id ?? -1;
  }, right);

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
  await drag(page, await spot(page, await answer(page, false)), await spot(page, GAP));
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

/** Any stage's state, loosely. */
// biome-ignore lint/suspicious/noExplicitAny: test hook
const raw = (page: Page): Promise<any> =>
  page.evaluate(() => (globalThis as unknown as Hook).__stage.runtime.state);
/** Press, move there and let go. */
async function carry(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
  shot?: string,
) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 3 });
  await page.mouse.move(to.x, to.y, { steps: 3 });
  if (shot) {
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${shot}.png` });
  }
  await page.mouse.up();
}
const shotAt = (name: string) => (process.env.SHOTS ? `${process.env.SHOTS}/${name}` : undefined);

test('[V3.1 2.3] 로켓: 손잡이를 당겨 놓고, 덜 당기면 그대로, 숫자판과 키보드로도 된다', async ({
  page,
}, info) => {
  test.setTimeout(240_000);
  const errors = await collectErrors(page);
  await open(page, 'rocket', 2, url(info, '/?tier=low'));
  await page.waitForTimeout(1500);
  const LEVER = 901;
  const right = async () => {
    const p = (await raw(page)).puzzle;
    return p.cards.find((c: { value: number }) => c.value === p.from - p.pad).id as number;
  };
  const top = await spot(page, LEVER);
  // half the way to the first stop (three or four of them stand there) is no answer yet
  const cards = (await raw(page)).puzzle.cards as { id: number; value: number }[];
  const near = await spot(page, cards.reduce((a, b) => (b.value < a.value ? b : a)).id);
  await carry(page, top, { x: top.x, y: (top.y + near.y) / 2 });
  await page.waitForTimeout(500);
  expect((await raw(page)).phase).toBe('play');
  let to = await spot(page, await right());
  await carry(page, await spot(page, LEVER), { x: top.x, y: to.y }, shotAt('rocket'));
  await expect.poll(async () => (await raw(page)).phase).toBe('land');
  expect((await raw(page)).core.wrong).toBe(0);
  await expect.poll(async () => (await raw(page)).core.index, { timeout: 30_000 }).toBe(1);
  await ready(page);
  to = await spot(page, await right());
  await page.mouse.click(to.x, to.y);
  await expect.poll(async () => (await raw(page)).core.index, { timeout: 30_000 }).toBe(2);
  await ready(page);
  const p = (await raw(page)).puzzle;
  const rank = [...p.cards].sort((x, y) => x.value - y.value).findIndex((c) => c.value === p.from - p.pad);
  await page.keyboard.press('Enter'); // the lever still at rest: nothing
  for (let i = 0; i <= rank; i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await raw(page)).core.index, { timeout: 30_000 }).toBe(3);
  expect((await raw(page)).core.wrong).toBe(0);
  expect(errors).toEqual([]);
});

test('[V3.1 2.4] 캥거루: 당겼다 놓으면 뛰고, 화살표로 뛰고 Enter로 "여기!"', async ({ page }, info) => {
  test.setTimeout(240_000);
  const errors = await collectErrors(page);
  await open(page, 'kangaroo', 3, url(info, '/?tier=low'));
  await page.waitForTimeout(1500);
  const ROO = 900;
  const PULL = 10_000;
  const roo = await spot(page, ROO);
  await carry(page, roo, { x: roo.x + 2, y: roo.y + 12 });
  const first = await raw(page);
  expect(first.spot).toBe(first.puzzle.start);
  // each size of the puzzle, forward: the pull the tutorial shows for it
  const n = first.puzzle.sizes.length;
  for (let i = 0; i < n; i++) {
    const was = (await raw(page)).spot;
    await carry(page, await spot(page, ROO), await spot(page, PULL + HOP_ID + i), shotAt(`roo-${i}`));
    await expect.poll(async () => (await raw(page)).spot).toBe(was + first.puzzle.sizes[i]);
    await page.waitForTimeout(700);
  }
  // back to the target with the arrows, then Enter
  if (n === 2) {
    for (let k = 0; k < 40; k++) {
      const s = await raw(page);
      const d = s.puzzle.target - s.spot;
      if (d === 0) break;
      await page.keyboard.press(
        d >= 10 ? 'ArrowUp' : d <= -10 ? 'ArrowDown' : d > 0 ? 'ArrowRight' : 'ArrowLeft',
      );
      await expect.poll(async () => (await raw(page)).spot).not.toBe(s.spot);
    }
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await raw(page)).phase).toBe('land');
  }
  expect((await raw(page)).core.wrong).toBe(0);
  expect(errors).toEqual([]);
});

test('[V3.1 2.5] 동전: 집어서 받침에 놓고, 도로 꺼내고, 딴 데 놓으면 그대로', async ({ page }, info) => {
  test.setTimeout(240_000);
  const errors = await collectErrors(page);
  await open(page, 'coins', 3, url(info, '/?tier=low'));
  await page.waitForTimeout(1500);
  const TRAY = 900;
  const s = await raw(page);
  const last = s.puzzle.coins.length - 1;
  const put = COIN_ID + last;
  const take = put + s.puzzle.coins.length;
  const ones = async () => (await raw(page)).tray[last] as number;
  const was = await ones();
  const at = await spot(page, put);
  await carry(page, at, { x: at.x + 260, y: at.y });
  await page.waitForTimeout(400);
  expect(await ones()).toBe(was);
  await carry(page, at, await spot(page, TRAY), shotAt('coin-1'));
  await expect.poll(async () => (await raw(page)).tray.join()).not.toBe(s.tray.join());
  const now = (await raw(page)).tray.join();
  await carry(page, await spot(page, take), { x: at.x + 260, y: at.y }, shotAt('coin-2'));
  await expect.poll(async () => (await raw(page)).tray.join()).toBe(s.tray.join());
  await page.mouse.click(at.x, at.y);
  await expect.poll(async () => (await raw(page)).tray.join()).toBe(now);
  await page.waitForTimeout(400);
  const off = await spot(page, take);
  await page.mouse.click(off.x, off.y);
  await expect.poll(async () => (await raw(page)).tray.join()).toBe(s.tray.join());
  expect(errors).toEqual([]);
});

test('[V3.1 2.6] 잠수함: 돌림판을 돌려 내려가고, 누르기와 화살표·Enter로도 된다', async ({ page }, info) => {
  test.setTimeout(240_000);
  const errors = await collectErrors(page);
  await open(page, 'submarine', 1, url(info, '/?tier=low'));
  await page.waitForTimeout(1500);
  // the lamps with the keys
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await raw(page)).phase, { timeout: 30_000 }).toBe('play');
  await ready(page);
  await page.waitForTimeout(1500);
  const depth = async () => (await raw(page)).depth as number;
  const up = await spot(page, KEY_ID + 1);
  const down = await spot(page, KEY_ID + 2);
  const c = { x: (up.x + down.x) / 2, y: (up.y + down.y) / 2 };
  const r = (down.x - up.x) / 2;
  // turn the 1-wheel: away from the sea's edges, a quarter and a bit to the side with room
  const start = await depth();
  const floor = (await raw(page)).puzzle.floor as number;
  const way = start + 3 <= floor ? 1 : -1;
  await page.mouse.move(c.x, c.y - r);
  await page.mouse.move(c.x + way * 2, c.y - r);
  await page.mouse.down();
  for (let a = 0; a <= 100; a += 5) {
    const w = (a * Math.PI) / 180;
    await page.mouse.move(c.x + way * Math.sin(w) * r, c.y - Math.cos(w) * r);
    await page.waitForTimeout(30);
  }
  const shot = shotAt('sub');
  if (shot) await page.screenshot({ path: `${shot}.png` });
  await page.mouse.up();
  await page.waitForTimeout(500);
  expect(Math.abs((await depth()) - start)).toBeGreaterThanOrEqual(2);
  expect(Math.sign((await depth()) - start)).toBe(way);
  // a click on a side is one step
  const was = await depth();
  await page.mouse.click(way > 0 ? up.x : down.x, up.y);
  await expect.poll(depth).toBe(was - way);
  // the arrows to the answer, Enter lights
  for (let k = 0; k < 60; k++) {
    const s = await raw(page);
    const d = s.puzzle.answer - s.depth;
    if (d === 0) break;
    await page.keyboard.press(
      d >= 10 ? 'ArrowDown' : d <= -10 ? 'ArrowUp' : d > 0 ? 'ArrowRight' : 'ArrowLeft',
    );
    await expect.poll(depth).not.toBe(s.depth);
  }
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await raw(page)).phase).toBe('found');
  expect((await raw(page)).core.wrong).toBe(0);
  expect(errors).toEqual([]);
});
