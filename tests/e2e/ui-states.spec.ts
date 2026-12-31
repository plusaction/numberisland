/**
 * [F7] Every screen in each of its states (V3 4.2): loading, empty, broken, hover, pressed, focused. Each picture
 * is also measured: no words outside their box, no keys on top of each other, every letter from our own fonts.
 * Pictures go to `reports/ui-states/` (SHOTS=<dir> to put them elsewhere); docs/review/ui holds the sheets.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { ko } from '../../src/i18n/ko';
import { openGrownUp, startFresh, throughPlacement } from './helpers';

const OUT = process.env.SHOTS ?? 'reports/ui-states';
mkdirSync(OUT, { recursive: true });
const GLYPHS: string = JSON.parse(readFileSync('src/assets/fonts/glyphs.json', 'utf8'));
const SIZES = { wide: { width: 880, height: 495 }, laptop: { width: 1366, height: 640 } } as const;

/** What is wrong on the screen now (nothing = []). */
const faults = (page: Page) =>
  page.evaluate((glyphs) => {
    const out: string[] = [];
    const known = new Set(glyphs);
    const shown = (e: Element) => {
      const r = e.getBoundingClientRect();
      const c = getComputedStyle(e);
      return (
        r.width > 1 &&
        r.height > 1 &&
        c.visibility !== 'hidden' &&
        Number(c.opacity) > 0.05 &&
        !e.closest('.sr-only, [aria-hidden="true"]')
      );
    };
    const name = (e: Element) =>
      (e.getAttribute('data-testid') ?? e.className.toString().split(' ')[0] ?? e.tagName) +
      `「${(e.textContent ?? '').trim().slice(0, 14)}」`;
    // words that reach out of the box they are painted in (nearest parent with its own paint or border)
    const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = words.nextNode(); n; n = words.nextNode()) {
      const p = n.parentElement;
      if (!p || !(n.textContent ?? '').trim() || !shown(p)) continue;
      const box = p.closest<HTMLElement>('button, .card, .pill, .prize, .tag, .badge, .dock-says, .orb');
      if (!box || !shown(box)) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      const o = box.getBoundingClientRect();
      const over = Math.max(r.right - o.right, o.left - r.left);
      // down and up only for keys and chips: a sheet scrolls
      const tall = box.matches('.card') ? 0 : Math.max(r.bottom - o.bottom, o.top - r.top);
      if (over > 1 || tall > 3) out.push(`넘침 ${name(box)} ${Math.round(Math.max(over, tall))}px`);
      if (o.left < -1 || o.right > innerWidth + 1) out.push(`화면 밖 ${name(box)}`);
    }
    // keys covering each other: the middle of every key must be the key itself (or what is laid over it on purpose)
    const layer = [...document.querySelectorAll('[aria-modal="true"], .ceremony, .rest-card')]
      .filter(shown)
      .pop();
    // the sheet's close key stays in view while the rest scrolls under it
    const floats = (e: Element) =>
      [e, e.parentElement as Element].some((x) => getComputedStyle(x).position === 'sticky');
    const keys = [...(layer ?? document).querySelectorAll('button')].filter(shown);
    for (let i = 0; i < keys.length; i++)
      for (let j = i + 1; j < keys.length; j++) {
        const [p, q] = [keys[i] as Element, keys[j] as Element];
        if (p.contains(q) || q.contains(p) || floats(p) || floats(q)) continue;
        const a = p.getBoundingClientRect();
        const b = q.getBoundingClientRect();
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (w > 4 && h > 4) out.push(`겹침 ${name(p)} × ${name(q)}`);
      }
    // letters our own fonts do not have would come from the device (or show as boxes)
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const e = n.parentElement;
      if (!e || !shown(e) || e.closest('style, script, title')) continue;
      for (const ch of n.textContent ?? '')
        if (
          (ch.codePointAt(0) ?? 0) > 0x7e &&
          !known.has(ch) &&
          !/\p{Extended_Pictographic}|\p{M}|\u200d|\u00a0/u.test(ch)
        )
          out.push(`글꼴에 없음 "${ch}" ${name(e)}`);
    }
    return [...new Set(out)];
  }, GLYPHS);

/** Photograph a screen and measure it. */
async function look(page: Page, size: string, screen: string, found: string[]) {
  await page.waitForTimeout(450); // entrances (≤ 0.4 s)
  await page.screenshot({ path: `${OUT}/${size}-${screen}.png` });
  for (const f of await faults(page)) found.push(`${size} ${screen}: ${f}`);
}

type Store = {
  getState(): {
    profile: Record<string, unknown> & {
      settings: Record<string, unknown>;
      tutorialSeen: Record<string, boolean>;
      economy: Record<string, number>;
    };
    setProfile(p: unknown): void;
    sail(i: number): void;
    select(s: string): void;
    go(s: string): void;
  };
  setState(s: unknown): void;
};

/** Still pictures: no jumps, no swaying. */
const calm = (page: Page) =>
  page.evaluate(`(() => { const st = __store.getState(); const p = structuredClone(st.profile);
    p.settings.reducedMotion = true; p.settings.allIslands = true; p.island2Seen = p.island3Seen = p.island4Seen = true;
    p.tutorialSeen.fishing = true; st.setProfile(p); })()`);

const showResult = (page: Page, ceremony: boolean) =>
  page.evaluate((ceremony) => {
    const st = (globalThis as unknown as { __store: Store }).__store;
    const achievement = { kind: 'moreStars', stage: 'fishing', stars: 3 };
    st.setState({
      screen: 'result',
      lastResult: {
        stage: 'fishing',
        cleared: true,
        stars: 3,
        correct: 8,
        wrong: 0,
        hintsUsed: 0,
        puzzles: 8,
        highlights: [],
        coins: 0,
        // as a real round leaves them: the result page shows one of these sums done another way
        answers: Array.from({ length: 8 }, (_, i) => ({
          questionId: `A2:ADD_CARRY|EXPR|${i + 2},9|+|||||`,
          level: 'A2',
          skill: 'ADD_CARRY',
          correct: true,
          hintsUsed: 0,
          given: i + 11,
          answer: i + 11,
          operands: [i + 2, 9],
          ticks: 120,
        })),
      },
      lastOutcome: {
        profile: st.getState().profile,
        achievement,
        next: { kind: 'tryStage', stage: 'cardbattle' },
        ...(ceremony ? { ceremony: { kind: 'first', skill: 'ADD_CARRY' } } : {}),
        mapUnlocked: 2,
        coins: 40,
        trophies: 3,
        newFirsts: [],
        newBadges: ['fishing.noHint', 'fishing.perfect'],
        newDex: [],
        newKeyrings: [],
        newGrowth: [],
        newOrbs: 2,
        stamped: true,
        missionMet: true,
      },
    });
  }, ceremony);

for (const [size, viewport] of Object.entries(SIZES))
  test(`[F7] 모든 화면(${size}): 새 프로필의 빈 상태 — 넘침·겹침·글꼴 0건`, async ({ page }, info) => {
    test.skip(info.project.name !== 'webgl', 'the screens are the same on both renderers');
    test.setTimeout(240_000);
    const found: string[] = [];
    page.setDefaultTimeout(30_000); // a key that is covered fails here, not at the end of the test
    await page.setViewportSize(viewport);
    await startFresh(page, '/?renderer=webgl&tier=low');
    await page.getByText('모험 시작!').waitFor();
    await look(page, size, 'welcome', found);
    await page.getByText('모험 시작!').click();
    await page.getByTestId('placement').waitFor();
    await look(page, size, 'placement', found);
    await page.goto('/?renderer=webgl&tier=low');
    await page.getByTestId('placement').or(page.getByText('모험 시작!')).first().waitFor();
    if (await page.getByText('모험 시작!').isVisible()) await throughPlacement(page);
    else
      for (let i = 0; i < 80 && !(await page.getByTestId('hub').isVisible()); i++) {
        const c = page.locator('[data-testid=choices] button').first();
        if (await c.isVisible()) await c.click();
        await page.waitForTimeout(150);
      }
    await expect(page.getByTestId('hub')).toBeVisible();
    await calm(page);
    await look(page, size, 'hub', found);
    // empty shelves: nothing met, nothing earned yet
    await page.getByTestId('open-treasure').click();
    await page.getByTestId('treasure').waitFor();
    await look(page, size, 'treasure-empty', found);
    for (const sheet of ['tree', 'dex', 'bag', 'festival']) {
      await page.getByTestId(`open-${sheet}`).click();
      await page
        .getByTestId(sheet === 'festival' ? 'festival' : sheet)
        .first()
        .waitFor();
      await look(page, size, `${sheet}-empty`, found);
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('treasure')).toBeVisible();
    }
    await page.keyboard.press('Escape');
    await page.getByTestId('open-settings').click();
    await page.getByTestId('settings').waitFor();
    await look(page, size, 'settings', found);
    const gate = page.getByTestId('parent-gate');
    await gate.scrollIntoViewIfNeeded();
    await gate.focus();
    await page.keyboard.down('Enter');
    await page.waitForTimeout(3400);
    await page.keyboard.up('Enter');
    await page.getByTestId('parent-answer').waitFor();
    await look(page, size, 'parent-check', found);
    await page.goto('/?renderer=webgl&tier=low');
    await expect(page.getByTestId('hub')).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('start').click();
    await page.getByTestId('go').waitFor();
    await look(page, size, 'intro', found);
    await page.getByTestId('go').click();
    await expect(page.getByTestId('stage')).toBeVisible({ timeout: 30_000 });
    await page.waitForFunction(
      () => (globalThis as { __stage?: { info(): { acceptsInput: boolean } } }).__stage?.info().acceptsInput,
      null,
      { timeout: 40_000 },
    );
    await page.waitForFunction(() => (globalThis as { __world?: { ready: boolean } }).__world?.ready, null, {
      timeout: 40_000,
    });
    await expect(page.getByTestId('map-banner')).toHaveCount(0, { timeout: 15_000 });
    await look(page, size, 'stage', found);
    await page.getByTestId('hint').click();
    await page.getByTestId('hint-panel').waitFor();
    await look(page, size, 'hint', found);
    // the ceremony ends by itself after 2.8 s: hold it for the picture (only its own timer is that long)
    await page.evaluate(() => {
      const real = window.setTimeout;
      window.setTimeout = ((f: () => void, ms?: number) => real(f, ms === 2800 ? 9000 : ms)) as never;
    });
    await showResult(page, true);
    await page.getByTestId('ceremony').waitFor();
    await look(page, size, 'ceremony', found);
    await page.getByTestId('ceremony').waitFor({ state: 'detached', timeout: 20_000 });
    await page.getByTestId('again').waitFor();
    await look(page, size, 'result', found);
    expect(found).toEqual([]);
  });

for (const [size, viewport] of Object.entries(SIZES))
  test(`[F7] 가득 찬 상태(${size}): 도감 72·키링 40·큰 숫자에도 넘침·겹침·글꼴 0건`, async ({
    page,
  }, info) => {
    test.skip(info.project.name !== 'webgl', 'the screens are the same on both renderers');
    test.setTimeout(240_000);
    const found: string[] = [];
    page.setDefaultTimeout(30_000); // a key that is covered fails here, not at the end of the test
    await page.setViewportSize(viewport);
    await startFresh(page, '/?renderer=webgl&tier=low');
    await throughPlacement(page);
    await calm(page);
    // everything earned, with the longest numbers a child can reach
    await page.evaluate(() => {
      const st = (globalThis as unknown as { __store: Store }).__store.getState();
      const p = structuredClone(st.profile);
      const stats = p.stageStats as Record<string, { plays: number; stars: number }>;
      for (const s of Object.values(stats)) Object.assign(s, { plays: 128, stars: 3 });
      p.badges = Object.keys(stats).flatMap((s) => ['noHint', 'perfect', 'special'].map((k) => `${s}.${k}`));
      p.keyringsOn = ['shape.0', 'fruit.0', 'num.0', 'gem.0', 'shape.1', 'fruit.1'];
      for (const k of Object.keys(p.grown as object)) (p.grown as Record<string, number>)[k] = 1234;
      Object.assign(p.economy, { coins: 98765, snacks: 99 });
      (p.trophies as { total: number }).total = 12345;
      p.stamps = Array.from({ length: 28 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`);
      st.setProfile(p);
    });
    await look(page, size, 'hub-full', found);
    await page.getByTestId('open-treasure').click();
    await page.getByTestId('treasure').waitFor();
    await look(page, size, 'treasure-full', found);
    for (const sheet of ['tree', 'dex', 'bag', 'festival']) {
      await page.getByTestId(`open-${sheet}`).click();
      await page.getByTestId(sheet).first().waitFor();
      if (sheet === 'dex') await expect(page.getByTestId('dex')).toHaveAttribute('data-met', '72');
      if (sheet === 'bag') await expect(page.getByTestId('bag')).toHaveAttribute('data-owned', '40');
      await look(page, size, `${sheet}-full`, found);
      if (sheet === 'tree') {
        const crown = await page.locator('.tree-crown').boundingBox();
        const last = await page.getByTestId('tree-spot').last().boundingBox();
        if (!crown || !last || last.y + last.height > crown.y + crown.height + 2)
          found.push(`${size} tree: 열매가 줄기까지 내려옴`);
      }
      if (sheet === 'festival') {
        await expect(page.getByTestId('season-spring')).toContainText('축제 열기');
        await expect(page.getByTestId('season-autumn')).toContainText('다음 차례');
      }
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('treasure')).toBeVisible();
    }
    await page.keyboard.press('Escape');
    // the keyboard walks through every key of the longest sheet: none stops under the foot
    await page.getByTestId('open-settings').click();
    await page.getByTestId('settings').waitFor();
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press('Tab');
      const under = await page.evaluate(() => {
        const e = document.activeElement;
        const foot = e?.closest('.sheet')?.querySelector('.sheet-foot');
        if (!e || !foot || foot.contains(e)) return null;
        const over =
          e.getBoundingClientRect().bottom - (foot.firstElementChild ?? foot).getBoundingClientRect().top;
        return over > 1 ? `${e.getAttribute('data-testid') ?? e.textContent} ${Math.round(over)}px` : null;
      });
      if (under) found.push(`${size} settings: 띠에 가림 ${under}`);
    }
    await openGrownUp(page);
    await page.getByTestId('parent').scrollIntoViewIfNeeded();
    await look(page, size, 'parent-menu', found);
    expect(found).toEqual([]);
  });

test('[F7] 불러오는 중·고장 났을 때: 빈 화면이 아니라 우리 화면이 나옴', async ({ page }, info) => {
  test.skip(info.project.name !== 'webgl', 'the screens are the same on both renderers');
  test.setTimeout(150_000);
  const found: string[] = [];
  await page.setViewportSize(SIZES.wide);
  // the first moments: hold the storage so the loading screen stays
  await startFresh(page, '/?renderer=webgl&tier=low');
  await throughPlacement(page);
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('slow')) return;
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (...a: Parameters<typeof open>) {
      const real = open.apply(this, a);
      const until = performance.now() + 4000;
      // every answer of the storage waits for four seconds
      const add = real.addEventListener.bind(real);
      real.addEventListener = ((type: string, fn: EventListener, o?: AddEventListenerOptions) =>
        add(
          type,
          (e) => setTimeout(() => fn.call(real, e), Math.max(0, until - performance.now())),
          o,
        )) as never;
      return real;
    };
  });
  await page.evaluate(() => sessionStorage.setItem('slow', '1'));
  await page.reload();
  await expect(page.locator('.loading-screen')).toBeVisible();
  await expect(page.locator('.loading-screen')).toContainText(/\S/);
  await page.screenshot({ path: `${OUT}/wide-loading.png` });
  for (const f of await faults(page)) found.push(`loading: ${f}`);
  await page.evaluate(() => sessionStorage.removeItem('slow'));
  await page.reload();
  await expect(page.getByTestId('hub')).toBeVisible({ timeout: 30_000 });
  // a screen that throws
  await page.evaluate(() => {
    (globalThis as { __crashUi?: boolean }).__crashUi = true;
    (globalThis as unknown as { __store: Store }).__store.getState().select('bomb');
  });
  await expect(page.getByTestId('ui-crash')).toBeVisible();
  await look(page, 'wide', 'crash', found);
  // a device that cannot draw 3D at all
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = (() => null) as never;
    Object.defineProperty(navigator, 'gpu', { value: undefined });
  });
  await page.reload();
  await expect(page.getByTestId('fatal')).toBeVisible({ timeout: 30_000 });
  await look(page, 'wide', 'no-3d', found);
  expect(found).toEqual([]);
});

/** The look of a key as numbers and colours (the live 3D behind it must not matter). */
const lookOf = (key: Locator) =>
  key.evaluate((e) => {
    const c = getComputedStyle(e);
    const child = e.querySelector('.growth-icon');
    return {
      filter: c.filter,
      move: `${c.transform} ${c.translate} ${c.scale}`,
      paint: `${c.backgroundColor} ${c.backgroundImage} ${c.boxShadow} ${c.borderColor}`,
      child: child
        ? `${getComputedStyle(child).transform} ${getComputedStyle(child).scale} ${getComputedStyle(child).filter}`
        : '',
      outline: c.outlineStyle === 'none' ? 0 : Number.parseFloat(c.outlineWidth),
    };
  });

test('[F7] 단추는 가리키면·누르면 모양이 바뀌고, 키보드가 있는 곳에 굵은 테두리가 보임', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'webgl', 'the screens are the same on both renderers');
  test.setTimeout(240_000);
  const bad: string[] = [];
  await page.setViewportSize(SIZES.wide);
  await startFresh(page, '/?renderer=webgl&tier=low');
  await throughPlacement(page);
  await calm(page);
  const probe = async (screen: string, ids: readonly string[]) => {
    for (const id of ids) {
      const key = page.locator(id).first();
      await key.scrollIntoViewIfNeeded();
      await page.mouse.move(2, 490);
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await page.waitForTimeout(260);
      const rest = await lookOf(key);
      const box = await key.boundingBox();
      if (!box) {
        bad.push(`${screen} ${id}: 안 보임`);
        continue;
      }
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForTimeout(260);
      const over = await lookOf(key);
      if (JSON.stringify(over) === JSON.stringify(rest)) bad.push(`${screen} ${id}: 가리켜도 그대로`);
      await page.screenshot({ path: `${OUT}/state-${screen}-hover.png` });
      await page.mouse.down();
      await page.waitForTimeout(200);
      const down = await lookOf(key);
      if (JSON.stringify(down) === JSON.stringify(over)) bad.push(`${screen} ${id}: 눌러도 그대로`);
      // the grown-up door opens after three seconds under the finger: on a busy computer a photo takes longer
      if (!id.includes('parent-gate')) await page.screenshot({ path: `${OUT}/state-${screen}-pressed.png` });
      await page.mouse.move(2, 490); // let go elsewhere: nothing is chosen
      await page.mouse.up();
      // the keyboard's way in: Tab first, so the ring counts as asked for
      await page.keyboard.press('Shift');
      await key.focus();
      await page.waitForTimeout(260);
      const focus = await lookOf(key);
      if (focus.outline < 3) bad.push(`${screen} ${id}: 초점 테두리 ${focus.outline}px`);
      await page.screenshot({ path: `${OUT}/state-${screen}-focus.png` });
    }
  };
  await probe('hub', ['[data-testid=open-settings]', '[data-testid=daily]', '[data-testid=start]']);
  await page.getByTestId('open-treasure').click();
  await probe('treasure', ['[data-testid=treasure-close]', '[data-testid=open-dex]']);
  await page.getByTestId('open-tree').click();
  await page.getByTestId('tree').first().waitFor();
  await probe('tree', ['.tree-spot']);
  await page.keyboard.press('Escape');
  await page.getByTestId('open-dex').click();
  await page.getByTestId('dex').first().waitFor();
  await probe('dex', ['.dex-card']);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.getByTestId('open-settings').click();
  await page.getByTestId('settings').waitFor();
  await probe('settings', ['[data-testid=settings] .seg-btn:not(.seg-on)', '[data-testid=parent-gate]']);
  await page.keyboard.press('Escape');
  await page.getByTestId('start').click();
  await page.getByTestId('go').waitFor();
  await probe('intro', [
    '.step-key[aria-pressed=false], .step-key:not([aria-checked=true])',
    '.map-slot',
    '[data-testid=go]',
  ]);
  await showResult(page, false);
  await page.getByTestId('again').waitFor();
  await probe('result', ['[data-testid=to-hub]', '[data-testid=again]']);
  expect(bad).toEqual([]);
});

test('[E8] 어른 화면: 지금 자주 하는 실수와 도와줄 말이 한 줄씩 보임', async ({ page }, info) => {
  test.skip(info.project.name !== 'webgl', 'the screens are the same on both renderers');
  test.setTimeout(120_000);
  await startFresh(page, '/?renderer=webgl&tier=low');
  await throughPlacement(page);
  await page.evaluate(() => {
    const st = (
      globalThis as unknown as {
        __store: { getState(): { profile: Record<string, unknown>; setProfile(p: unknown): void } };
      }
    ).__store.getState();
    const slip = (a: number, b: number) => ({
      qid: `A3:ADD_CARRY|EXPR|${a},${b}|+||`,
      skill: 'ADD_CARRY',
      level: 'A3',
      correct: false,
      hints: 0,
      ms: 1000,
      given: a + b - 10,
      answer: a + b,
      misconception: 'CARRY_FORGOTTEN',
      at: new Date().toISOString(),
      stage: 'train',
    });
    st.setProfile({ ...structuredClone(st.profile), history: [slip(27, 5), slip(36, 7), slip(48, 5)] });
  });
  await openGrownUp(page);
  const line = page.getByTestId('parent-lately');
  await expect(line).toHaveAttribute('data-tag', 'CARRY_FORGOTTEN');
  await expect(line).toContainText(`${ko.parent.inOp['+']} ${ko.parent.slipNames.CARRY_FORGOTTEN}`);
  await expect(line).toContainText('10 만들기');
});
