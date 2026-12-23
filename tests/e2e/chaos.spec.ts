/**
 * [V2 0.2] The mischievous bot: a child who presses everything. For every stage, a seeded stream of rough
 * input — taps on targets and on nothing, double/triple taps, drags, two fingers at once, key mashing,
 * hint/undo, resizing and turning the screen, hiding the tab, leaving and coming back — then the round must
 * still be finishable. Fails on any page error or a stage that stops taking input ("stuck").
 * Filters: CHAOS_STG=a,b  CHAOS_N=<actions per stage> (default 90)  CHAOS_SEED=<n>.
 */
import { appendFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { islandOf, PLAYABLE, type StageId } from '../../src/domain/stage/types';
import { collectErrors, startFresh, throughPlacement, url } from './helpers';

const STAGES = process.env.CHAOS_STG ? process.env.CHAOS_STG.split(',') : [...PLAYABLE];
const N = Number(process.env.CHAOS_N ?? 90);
const SEED = Number(process.env.CHAOS_SEED ?? 7);
const SIZES = [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 820, height: 1180 },
];
const KEYS = [
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Space',
  'Enter',
  'h',
  'z',
  'Escape',
  '1',
  '5',
  'Tab',
];
/** Renderer noise from software GPUs in CI, not game errors (same filter as stages.spec). */
const NOISE = /Device Lost|Instance|popErrorScope|\[render\]|experimental/;

/** mulberry32: tiny seeded generator for the bot's choices (test-side only). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Snap {
  screen: string;
  stage: { phase: string; acceptsInput: boolean } | null;
}
const snap = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as { __game: { snapshot(): Snap } }).__game.snapshot());

async function enter(page: Page, stage: string, step: number) {
  await page.evaluate(
    ([s, n, isl]) => {
      // biome-ignore lint/suspicious/noExplicitAny: test hook
      const st = (globalThis as any).__store.getState();
      const p = structuredClone(st.profile);
      p.settings.numberStep = n;
      p.tutorialSeen[s] = true;
      p.settings.allIslands = true;
      st.setProfile(p);
      st.go('hub');
      st.sail(isl);
      st.select(s);
      st.go('intro');
    },
    [stage, step, islandOf(stage as StageId)] as const,
  );
  await page.getByTestId('go').click();
  await expect(page.getByTestId('stage')).toHaveAttribute('data-stage', stage, { timeout: 30_000 });
}

/** Screen point of a target id (NDC from the scene → CSS pixels), or null. */
async function targetPoint(page: Page, pick: number) {
  return page.evaluate((r) => {
    // biome-ignore lint/suspicious/noExplicitAny: test hook
    const s = (globalThis as any).__stage;
    const a = s?.audit?.();
    if (!a || a.targets.length === 0) return null;
    const t = a.targets[Math.floor(r * a.targets.length)];
    if (!t?.at) return null;
    return {
      x: a.canvas.left + ((t.at.x + 1) / 2) * a.canvas.width,
      y: a.canvas.top + ((1 - t.at.y) / 2) * a.canvas.height,
    };
  }, pick);
}

/** Wait until the stage takes input again (or the round ended); false = stuck. */
async function settles(page: Page, ms = 20_000): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const s = await snap(page);
    if (s.screen !== 'stage' || s.stage?.acceptsInput) return true;
    // an open hint panel holds the round still (also in race's "ready… go!"): close it, like a child would
    if (await page.getByTestId('hint-panel').isVisible()) await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  }
  return false;
}

for (const stage of STAGES)
  test(`[V2 0.2] chaos: ${stage} survives a child pressing everything`, async ({ page, context }, info) => {
    test.setTimeout(15 * 60_000);
    const errors = await collectErrors(page);
    const r = rng(SEED * 1000 + STAGES.indexOf(stage));
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await startFresh(page, url(info, '/?tier=low')); // CPU-rendered CI: the light tier, like stages.spec
    await throughPlacement(page);
    await enter(page, stage, 1 + Math.floor(r() * 3));
    const log: string[] = [];
    const t0 = Date.now();
    const stuck: string[] = [];
    for (let i = 0; i < N; i++) {
      const s = await snap(page);
      if (s.screen === 'result' || s.screen === 'hub' || s.screen === 'intro') {
        // the round ended or the bot left: go straight back in, like a child would
        await enter(page, stage, 1 + Math.floor(r() * 3));
        continue;
      }
      const vp = page.viewportSize() ?? { width: 1280, height: 800 };
      const roll = r();
      // CHAOS_TRACE=<file>: one line per move as it starts (a hang shows where it happened)
      if (process.env.CHAOS_TRACE)
        appendFileSync(
          process.env.CHAOS_TRACE,
          `${stage} #${i} roll ${roll.toFixed(3)} ${Date.now() - t0}ms\n`,
        );
      let act = '';
      const move = async () => {
        if (roll < 0.34) {
          const p = await targetPoint(page, r());
          if (p) await page.mouse.click(p.x, p.y);
          act = 'tap-target';
        } else if (roll < 0.46) {
          await page.mouse.click(r() * vp.width, r() * vp.height);
          act = 'tap-anywhere';
        } else if (roll < 0.54) {
          const p = await targetPoint(page, r());
          if (p) for (let k = 0; k < 3; k++) await page.mouse.click(p.x, p.y, { delay: 10 });
          act = 'triple-tap';
        } else if (roll < 0.6) {
          const x = r() * vp.width;
          const y = r() * vp.height;
          await page.mouse.move(x, y);
          await page.mouse.down();
          await page.mouse.move(x + (r() - 0.5) * 300, y + (r() - 0.5) * 300, { steps: 6 });
          await page.mouse.up();
          act = 'drag';
        } else if (roll < 0.65) {
          const pts = [0, 1].map((id) => ({ x: r() * vp.width, y: r() * vp.height, id }));
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts });
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          act = 'two-fingers';
        } else if (roll < 0.78) {
          for (let k = 0; k < 1 + Math.floor(r() * 4); k++)
            await page.keyboard.press(KEYS[Math.floor(r() * KEYS.length)] as string);
          act = 'keys';
        } else if (roll < 0.84) {
          const which = r() < 0.5 ? 'hint' : 'undo';
          const b = page.getByTestId(which);
          if ((await b.count()) > 0 && (await b.isEnabled({ timeout: 500 }).catch(() => false)))
            await b.click({ timeout: 2000 }).catch(() => {});
          // close a hint panel the way a child would, sometimes
          if (r() < 0.6) await page.keyboard.press('Escape');
          act = which;
        } else if (roll < 0.88) {
          await page.setViewportSize(
            SIZES[Math.floor(r() * SIZES.length)] as { width: number; height: number },
          );
          act = 'resize';
        } else if (roll < 0.91) {
          await page.evaluate(async () => {
            const set = (hidden: boolean) => {
              Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
              Object.defineProperty(document, 'visibilityState', {
                value: hidden ? 'hidden' : 'visible',
                configurable: true,
              });
              document.dispatchEvent(new Event('visibilitychange'));
            };
            set(true);
            await new Promise((res) => setTimeout(res, 400));
            set(false);
          });
          act = 'hide-tab';
        } else if (roll < 0.94) {
          await page
            .getByTestId('exit')
            .click({ timeout: 2000 })
            .catch(() => {});
          act = 'exit';
        } else {
          // a calm, correct move now and then keeps the round moving forward
          await page.evaluate(() => {
            // biome-ignore lint/suspicious/noExplicitAny: test hook
            const st = (globalThis as any).__stage;
            if (st?.info().acceptsInput) st.solveOne();
          });
          act = 'solve';
        }
      };
      // a move that never returns (an input the page never acknowledges) is a defect, not a test timeout
      const hung = await Promise.race([
        move().then(() => false),
        page.waitForTimeout(20_000).then(() => true),
      ]);
      if (hung) {
        const alive = await Promise.race([
          page.evaluate(() =>
            (globalThis as unknown as { __game?: { snapshot(): unknown } }).__game?.snapshot(),
          ),
          new Promise((res) => setTimeout(() => res('no answer'), 5000)),
        ]);
        stuck.push(
          `#${i} ${act || 'move'} hung 20s — page: ${JSON.stringify(alive)} after ${log.slice(-6).join(',')}`,
        );
        break;
      }
      log.push(act);
      if (i % 15 === 14)
        console.info(`[chaos:${stage}] ${i + 1}/${N} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
      await page.waitForTimeout(40 + r() * 260);
      if (i % 8 === 7 && !(await settles(page))) {
        const now = await snap(page);
        stuck.push(`after #${i} ${log.slice(-6).join(',')} → ${JSON.stringify(now)}`);
        break;
      }
    }
    // whatever happened, the round can still be finished
    await page.setViewportSize({ width: 1280, height: 800 });
    if ((await snap(page)).screen !== 'stage') await enter(page, stage, 1);
    let finished = false;
    for (let k = 0; k < 160 && !finished; k++) {
      const s = await snap(page);
      if (s.screen === 'result') finished = true;
      else if (s.screen !== 'stage') await enter(page, stage, 1);
      else {
        // close a hint panel left open (Escape with no panel would leave the stage)
        if (await page.getByTestId('hint-panel').isVisible()) await page.keyboard.press('Escape');
        await page.evaluate(() => {
          // biome-ignore lint/suspicious/noExplicitAny: test hook
          const st = (globalThis as any).__stage;
          if (st?.info().acceptsInput) st.solveOne();
        });
        await page.waitForTimeout(700);
      }
    }
    const real = errors.filter((e) => !NOISE.test(e));
    expect.soft(stuck, 'stuck states').toEqual([]);
    expect.soft(real, 'page errors').toEqual([]);
    expect(finished, `round finishable after chaos (last: ${log.slice(-10).join(',')})`).toBe(true);
  });
