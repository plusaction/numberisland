import { expect, type Page, test } from '@playwright/test';
import { openGrownUp, startFresh, throughPlacement } from './helpers';

/**
 * [S8] The grown-up door (SPEC §13) from the child's side: everything a child might try to get in, and — once a
 * grown-up is in — everything there is to press. Nothing in the game wipes a child's record, so there is no
 * confirmation to test for that; what is tested is that no key takes anything away.
 */
interface P {
  economy: { coins: number };
  trophies: { total: number };
  history: unknown[];
  badges: string[];
  toys: string[];
  grown: Record<string, number>;
  stageStats: Record<string, { stars: number; plays: number }>;
}
type G = { __store: { getState(): { profile: P; setProfile(p: P): void } } };

const profile = (page: Page) => page.evaluate(() => (globalThis as unknown as G).__store.getState().profile);
const start = async (page: Page, name: string) => {
  await page.setViewportSize({ width: 800, height: 600 }); // little to draw behind the sheet: the presses come faster
  await startFresh(page, name === 'webgl' ? '/?renderer=webgl&tier=low' : '/?tier=low');
  await throughPlacement(page);
};

const shut = async (page: Page, what: string) => {
  await expect(page.getByTestId('parent'), what).toHaveCount(0);
  await expect(page.getByTestId('set-all-islands'), what).toHaveCount(0);
};

test('[S8] 어른 문은 아이가 몰래 열 수 없다: 짧게 여러 번, 떼었다 다시, 빈 답, 글자, 막 누르기', async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  await start(page, info.project.name);
  await page.getByTestId('open-settings').click();
  const gate = page.getByTestId('parent-gate');
  const check = page.getByTestId('parent-check');

  // quick presses do not add up, and neither do two holds of two seconds
  for (let i = 0; i < 6; i++) await gate.click();
  await gate.focus();
  for (const key of ['Space', 'Enter']) {
    for (let i = 0; i < 2; i++) {
      await page.keyboard.down(key);
      await page.waitForTimeout(1900);
      await page.keyboard.up(key);
    }
    await expect(check, `${key}: two short holds`).toHaveCount(0);
  }
  await shut(page, 'short presses');

  // the second lock: nothing, letters, signs, a number that is not it, and Enter over and over
  await page.keyboard.down('Space');
  await check.waitFor({ timeout: 10_000 });
  await page.keyboard.up('Space');
  const answer = page.getByTestId('parent-answer');
  const product = async () =>
    Number(await check.getAttribute('data-a')) * Number(await check.getAttribute('data-b'));
  const seen = new Set<number>();
  for (const typed of ['', 'abc', '-1', '0', '1e9', '9999']) {
    seen.add(await product());
    await answer.focus();
    await page.keyboard.type(typed);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('parent-wrong'), `typed "${typed}"`).toBeVisible();
    await shut(page, `typed "${typed}"`);
    await expect(answer).toHaveValue('');
  }
  for (let i = 0; i < 8; i++) await page.keyboard.press('Enter');
  await shut(page, 'Enter over and over');
  // a wrong answer brings another product, so trying one number after the other leads nowhere
  expect(seen.size).toBeGreaterThan(1);
});

test('[S8] 어른 문은 주소로도 안 열리고, 어른이 나가면 다시 두 겹으로 잠긴다', async ({ page }, info) => {
  test.setTimeout(150_000);
  await start(page, info.project.name);
  const here = new URL(page.url());
  await page.goto(`${here.pathname}${here.search}&parent=1&parent&admin=1&grownup=1#parent`);
  await expect(page.getByTestId('hub')).toBeVisible({ timeout: 30_000 });
  await shut(page, 'an address');

  // an open one shuts behind the grown-up: leaving or starting again asks for both locks anew
  await openGrownUp(page);
  await page.getByTestId('parent-back').click();
  await shut(page, 'gone back');
  await expect(page.getByTestId('parent-gate')).toBeVisible();
  await expect(page.getByTestId('parent-check')).toHaveCount(0);
  await openGrownUp(page);
  await page.reload();
  await expect(page.getByTestId('hub')).toBeVisible({ timeout: 30_000 });
  await shut(page, 'started again');
});

test('[S8] 어른 화면의 단추를 모두 눌러도 아이가 얻은 것은 줄지 않는다', async ({ page }, info) => {
  test.setTimeout(150_000);
  await start(page, info.project.name);
  await page.evaluate(() => {
    const st = (globalThis as unknown as G).__store.getState();
    const p = structuredClone(st.profile);
    p.economy.coins = 77;
    p.trophies.total = 12;
    p.toys = ['duck'];
    p.stageStats.fishing = {
      ...(p.stageStats.fishing as { stars: number; plays: number }),
      stars: 3,
      plays: 6,
    };
    p.history = [
      {
        qid: 'A2:ADD_CARRY|EXPR|5,7|+|||||',
        skill: 'ADD_CARRY',
        level: 'A2',
        correct: false,
        hints: 0,
        ms: 2000,
        given: 11,
        answer: 12,
        at: new Date().toISOString(),
        stage: 'fishing',
        misconception: 'OFF_BY_ONE',
      },
    ];
    st.setProfile(p);
  });
  const before = await profile(page);
  expect(before.economy.coins).toBe(77);
  await openGrownUp(page);
  const sheet = page.getByTestId('parent');
  const pressed = new Set<string>();
  // every button once, whatever new ones a press brings up; back again when one has led out of the menu
  for (let i = 0; i < 80; i++) {
    if (!(await sheet.isVisible())) await openGrownUp(page);
    const next = await sheet.evaluate(
      (root, done) => {
        for (const b of root.querySelectorAll('button')) {
          const name = `${b.dataset.testid ?? ''}|${b.textContent}`;
          if (b.disabled || done.includes(name) || b.dataset.testid === 'parent-back') continue;
          b.click();
          return name;
        }
        return null;
      },
      [...pressed],
    );
    if (next === null) break;
    pressed.add(next);
    await page.waitForTimeout(60);
  }
  expect(pressed.size, 'the menu has its buttons').toBeGreaterThan(10);
  const after = await profile(page);
  expect(after.economy.coins).toBeGreaterThanOrEqual(before.economy.coins);
  expect(after.trophies.total).toBeGreaterThanOrEqual(before.trophies.total);
  expect(after.history.length).toBeGreaterThanOrEqual(before.history.length);
  expect(after.badges).toEqual(expect.arrayContaining(before.badges));
  expect(after.toys).toEqual(expect.arrayContaining(before.toys));
  for (const [id, s] of Object.entries(before.stageStats)) {
    expect(after.stageStats[id]?.stars, id).toBeGreaterThanOrEqual(s.stars);
    expect(after.stageStats[id]?.plays, id).toBeGreaterThanOrEqual(s.plays);
  }
  console.info(`[S8] ${info.project.name}: ${pressed.size} buttons pressed`);
});
