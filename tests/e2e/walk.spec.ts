/** Walking round the islands (v4.0) with the real keys and the real mouse, on the real islands with everything on them. */
import { expect, type Page, test } from '@playwright/test';
import { collectErrors, startFresh, throughPlacement, url } from './helpers';

type Hub = {
  __hub(): {
    x: number;
    z: number;
    place: string | null;
    walking: boolean;
    air: number;
    cutOff: string[];
    things: { r: number }[];
  };
  __store: {
    getState(): {
      profile: {
        settings: { allIslands: boolean };
        economy: { coins: number };
      } & Record<string, unknown>;
      setProfile(p: unknown): void;
      sail(i: number): void;
      select(s: string): void;
    };
  };
};
const hero = (page: Page) => page.evaluate(() => (globalThis as unknown as Hub).__hub());
/** Every decoration and every favour's thing out, every friend there, every island open. */
const rich = (page: Page) =>
  page.evaluate(() => {
    const st = (globalThis as unknown as Hub).__store.getState();
    const p = structuredClone(st.profile);
    p.settings.allIslands = true;
    p.economy.coins = 999_999;
    p.favors = Object.fromEntries([1, 2, 3, 4].map((i) => [i, { done: 5, from: 0 }]));
    p.island2Seen = p.island3Seen = p.island4Seen = true;
    st.setProfile(p);
  });

test('[G7] every game, the tree and the boat can be walked to on all four islands', async ({
  page,
}, info) => {
  test.setTimeout(240_000);
  const errors = await collectErrors(page);
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  await rich(page);
  for (const [island, first] of [
    [1, 'fishing'],
    [2, 'frog'],
    [3, 'elevator'],
    [4, 'octopus'],
  ] as const) {
    if (island > 1)
      await page.evaluate((i) => (globalThis as unknown as Hub).__store.getState().sail(i), island);
    await page.evaluate((s) => (globalThis as unknown as Hub).__store.getState().select(s), first);
    await expect.poll(async () => (await hero(page))?.place, { timeout: 60_000 }).toBe(first);
    // the village comes after the first paint
    await expect
      .poll(async () => (await hero(page)).things.filter((t) => t.r === 0.4).length)
      .toBeGreaterThanOrEqual(5);
    expect((await hero(page)).cutOff, `island ${island}`).toEqual([]);
  }
  expect(errors.filter((e) => !/Device Lost|Instance|popErrorScope|\[render\]|experimental/.test(e))).toEqual(
    [],
  );
});

test('[G7] (원칙 P9) the keys walk the friend away and into a game; the card comes and goes', async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  const card = page.getByTestId('info-card');
  await expect(card).toBeVisible();
  await expect(page.getByTestId('walk-hint')).toBeVisible();
  const from = await hero(page);
  const first = await card.getAttribute('data-stage');
  const stage = () =>
    page.evaluate(
      () => document.querySelector('[data-testid=info-card]')?.getAttribute('data-stage') ?? null,
    );
  // down to the beach…
  await page.keyboard.down('ArrowDown');
  await expect.poll(async () => Math.hypot((await hero(page)).x, (await hero(page)).z)).toBeGreaterThan(6.6);
  await page.keyboard.up('ArrowDown');
  // …and along it: this game's card goes, the next one's comes
  await page.keyboard.down('KeyD');
  await expect
    .poll(async () => ![null, first].includes(await stage()), { timeout: 60_000, intervals: [100] })
    .toBe(true);
  await page.keyboard.up('KeyD');
  const now = await hero(page);
  expect(Math.hypot(now.x - from.x, now.z - from.z)).toBeGreaterThan(0.5);
  await expect(page.getByTestId('walk-hint')).toHaveCount(0);
  // Enter goes in: the card's key has the focus
  await expect.poll(async () => (await hero(page)).walking).toBe(false);
  await expect(card).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('intro')).toBeVisible();
});

test('[G7] the space bar jumps, whatever has the focus; Enter still goes in, an open sheet keeps the space bar', async ({
  page,
}, info) => {
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  await expect(page.getByTestId('info-card')).toBeVisible();
  await expect.poll(async () => (await hero(page))?.air).toBe(0);
  // the highest it gets, watched in every picture
  await page.evaluate(() => {
    const g = globalThis as unknown as Hub & { __top: number };
    g.__top = 0;
    const look = () => {
      g.__top = Math.max(g.__top, g.__hub()?.air ?? 0);
      requestAnimationFrame(look);
    };
    look();
  });
  const jump = async () => {
    await page.evaluate(() => {
      (globalThis as unknown as { __top: number }).__top = 0;
    });
    await page.keyboard.press('Space');
    await page.waitForTimeout(300);
    await expect.poll(async () => (await hero(page)).air, { timeout: 20_000 }).toBe(0);
    return page.evaluate(() => (globalThis as unknown as { __top: number }).__top);
  };
  await page.getByTestId('start').focus();
  expect(await jump()).toBeGreaterThan(0.8);
  // it stayed on the island: the key under the focus was not pressed
  await expect(page.getByTestId('intro')).toHaveCount(0);
  await expect(page.getByTestId('hub')).toBeVisible();
  // over an open sheet nothing jumps
  await page.getByTestId('open-settings').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await jump()).toBe(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByTestId('start').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('intro')).toBeVisible();
});

test('[G7] the mouse alone: a press on the ground, on a game, and a second press goes in', async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  const canvas = page.locator('canvas').first();
  const box = await canvas.boundingBox();
  if (!box) throw new Error('no canvas');
  const at = async (x: number, y: number, z: number) =>
    page.evaluate(
      ([x, y, z]) => {
        const cam = (globalThis as unknown as { __world: { camera: { position: { clone(): never } } } })
          .__world.camera;
        const v = cam.position.clone() as {
          set(x: number, y: number, z: number): { project(c: unknown): { x: number; y: number } };
        };
        const p = v.set(x as number, y as number, z as number).project(cam);
        return { x: (p.x + 1) / 2, y: (1 - p.y) / 2 };
      },
      [x, y, z],
    );
  const press = async (x: number, y: number, z: number) => {
    const p = await at(x, y, z);
    await page.mouse.click(box.x + p.x * box.width, box.y + p.y * box.height);
  };
  await page.waitForTimeout(1500);
  const a = await hero(page);
  // a step along the beach, away from the slime (beside it, the first press would already go in)
  const r = 6.5;
  const angle = Math.atan2(a.z, a.x) - 0.25;
  await press(Math.cos(angle) * r, 0.25, Math.sin(angle) * r);
  await expect
    .poll(
      async () =>
        (await hero(page)).walking ||
        Math.hypot((await hero(page)).x - a.x, (await hero(page)).z - a.z) > 0.4,
    )
    .toBe(true);
  await expect.poll(async () => (await hero(page)).walking, { timeout: 30_000 }).toBe(false);
  // the slime's place (315° round the island)
  const s = (315 * Math.PI) / 180;
  await page.waitForTimeout(1500);
  await press(Math.cos(s) * 4.7, 0.8, Math.sin(s) * 4.7);
  await expect(page.getByTestId('info-card')).toHaveAttribute('data-stage', 'slime');
  await expect.poll(async () => (await hero(page)).walking, { timeout: 30_000 }).toBe(false);
  await page.waitForTimeout(1500);
  await press(Math.cos(s) * 4.7, 0.8, Math.sin(s) * 4.7);
  await expect(page.getByTestId('intro')).toBeVisible();
});

test('[G7] the key of the day calls the friend back also when that game is the one chosen already', async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  await page.getByTestId('daily').click();
  await expect(page.getByTestId('start')).toBeVisible({ timeout: 30_000 });
  await expect.poll(async () => (await hero(page)).walking, { timeout: 30_000 }).toBe(false);
  const game = (await hero(page)).place;
  // off for a walk until its card is gone
  for (let i = 0; i < 12 && (await hero(page)).place === game; i++) {
    const key = ['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp'][Math.floor(i / 3)] as string;
    await page.keyboard.down(key);
    await page.waitForTimeout(700);
    await page.keyboard.up(key);
  }
  expect((await hero(page)).place).not.toBe(game);
  await page.getByTestId('daily').click();
  await expect.poll(async () => (await hero(page)).place, { timeout: 30_000 }).toBe(game);
  await expect(page.getByTestId('info-card')).toHaveAttribute('data-stage', game as string);
});

test('[F7] small windows: no key on the left is under the card, the bubble or off the screen', async ({
  page,
}, info) => {
  await startFresh(page, url(info, '/?tier=low'));
  await throughPlacement(page);
  // with a snack to give there are four keys
  await page.evaluate(() => {
    const st = (
      globalThis as unknown as {
        __store: {
          getState(): { profile: { economy: object }; setProfile(p: unknown): void };
        };
      }
    ).__store.getState();
    st.setProfile({ ...st.profile, economy: { ...st.profile.economy, snacks: 6 } });
  });
  await expect(page.locator('.dock-key')).toHaveCount(4);
  for (const [width, height] of [
    [640, 360],
    [568, 320],
    [844, 390],
    [390, 844],
    [360, 640],
    [320, 568],
    [1280, 720],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(
        () =>
          page.evaluate(() =>
            [...document.querySelectorAll('.dock-key')]
              .filter((key) => {
                const r = key.getBoundingClientRect();
                return [0.2, 0.5, 0.8].some((x) => {
                  const on = document.elementFromPoint(r.x + r.width * x, r.y + r.height / 2);
                  return !on || !key.contains(on);
                });
              })
              .map((key) => (key as HTMLElement).dataset.testid),
          ),
        { message: `${width}×${height}` },
      )
      .toEqual([]);
  }
});
