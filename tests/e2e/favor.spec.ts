/** A friend's favour from start to end (v4.0): the bubble, the walk, the card, a round, the thanks, the new thing. */
import { expect, type Page, test } from '@playwright/test';
import { collectErrors, startFresh, throughPlacement, url } from './helpers';

type Favors = Record<1 | 2 | 3 | 4, { done: number; from: number }>;
type Hook = {
  __hub(): { place: string | null; cutOff: string[]; things: unknown[] };
  __store: {
    getState(): {
      profile: { favors: Favors; stageStats: Record<string, { plays: number }> } & Record<string, unknown>;
      selected: string;
      setProfile(p: unknown): void;
    };
  };
};
const favors = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as Hook).__store.getState().profile.favors[1]);
/** The rounds the favour asks for are played. */
const played = (page: Page, done: number, rounds: number) =>
  page.evaluate(
    ([d, n]) => {
      const st = (globalThis as unknown as Hook).__store.getState();
      const p = structuredClone(st.profile);
      p.favors[1] = { done: d as number, from: 0 };
      for (const s of Object.values(p.stageStats)) s.plays = Math.max(s.plays, n as number);
      st.setProfile(p);
    },
    [done, rounds],
  );

/** Every game played once opens the next boat: its card asks first, and the bubble keeps out of its way. */
const answerBoat = async (page: Page) => {
  await expect(page.getByTestId('boat-ready')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('favor-bubble')).toBeHidden();
  await page.getByTestId('boat-later').click();
  await expect(page.getByTestId('favor-bubble')).toBeVisible();
};

test('[G7] a favour: the bubble calls the friend over, its door opens, the thanks bring a new thing', async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  const errors = await collectErrors(page);
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  const bubble = page.getByTestId('favor-bubble');
  await expect(bubble).toBeVisible({ timeout: 60_000 });
  // the bubble is a button too: the friend walks over and the card comes up
  await bubble.click();
  const card = page.getByTestId('favor-card');
  await expect(card).toHaveAttribute('data-ready', 'false', { timeout: 30_000 });
  await expect(bubble).toHaveCount(0);
  // off to the game that was asked for
  await page.getByTestId('favor-play').click();
  await expect(card).toHaveCount(0);
  await expect(page.getByTestId('start')).toBeVisible({ timeout: 30_000 });
  // the round is done: a present, and nothing given twice
  await played(page, 0, 1);
  await answerBoat(page);
  await expect(bubble).toHaveAttribute('data-ready', 'true');
  const before = await page.evaluate(() => (globalThis as unknown as Hook).__hub().things.length);
  await bubble.click();
  await page.getByTestId('favor-take').click({ timeout: 30_000 });
  await expect.poll(async () => (await favors(page)).done).toBe(1);
  // the thing and the next friend stand on the island
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as Hook).__hub().things.length))
    .toBe(before + 2);
  await expect(bubble).toBeVisible({ timeout: 30_000 });
  await expect(bubble).not.toHaveAttribute('data-ready', 'true');
  expect(errors.filter((e) => !/Device Lost|Instance|popErrorScope|\[render\]|experimental/.test(e))).toEqual(
    [],
  );
});

test('[G7] the fifth favour is a feast, and then nobody asks any more', async ({ page }, info) => {
  test.setTimeout(180_000);
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  await played(page, 4, 9);
  await answerBoat(page);
  const bubble = page.getByTestId('favor-bubble');
  await expect(bubble).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  await bubble.click();
  await page.getByTestId('favor-take').click({ timeout: 30_000 });
  await expect.poll(async () => (await favors(page)).done).toBe(5);
  await expect(page.getByTestId('favor-card')).toHaveCount(0);
  await page.waitForTimeout(1500);
  await expect(bubble).toHaveCount(0);
  expect(await page.evaluate(() => (globalThis as unknown as Hook).__hub().cutOff)).toEqual([]);
});
