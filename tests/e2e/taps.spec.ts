import { expect, type Page, test } from '@playwright/test';
import { startFresh, throughPlacement, url } from './helpers';

/**
 * "누른 숫자가 안 눌려" guard: in every tap stage, every thing that can be tapped right now is clicked with
 * the real mouse at its spot on screen, and the stage must react (its state changes). Then the tap is undone.
 * Phone size — the tightest layout, where an invisible overlay or a hidden hit shape hurt most.
 * Slime merges tap-then-tap, so there the second tap goes on another slime.
 */
const STAGES = [
  'fishing',
  'bomb',
  'slime',
  'escape',
  'pizza',
  'cardbattle',
  'zombie',
  'frog',
  'scale',
  'fruit',
  'bubble',
  'train',
  'bee',
  'castle',
  'rocket',
  'elevator',
  'coins',
  'kangaroo',
  'parcel',
  'octopus',
  'shells',
  'shoal',
  'submarine',
] as const;

interface StageHook {
  runtime: { screenPos(id: number): { x: number; y: number } | null; state: Record<string, unknown> };
  info(): { acceptsInput: boolean; session?: string };
  targets(): number[];
  undo(): void;
}

async function spot(page: Page, id: number) {
  return page.evaluate((t) => {
    const st = (globalThis as unknown as { __stage: StageHook }).__stage;
    const p = st.runtime.screenPos(t);
    return p ? { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight } : null;
  }, id);
}

async function signature(page: Page) {
  return page.evaluate(() => {
    const st = (globalThis as unknown as { __stage: StageHook }).__stage;
    const s = st.runtime.state;
    const { tick: _t, rng: _r, ...core } = (s.core ?? {}) as Record<string, unknown>;
    return JSON.stringify({ ...s, core, phaseLeft: 0 });
  });
}

/** Did the stage move on from `was`? Gives a slow frame (CPU-rendered, busy machine) time to take the press in. */
async function changed(page: Page, was: string): Promise<boolean> {
  for (let k = 0; k < 10; k++) {
    if ((await signature(page)) !== was) return true;
    await page.waitForTimeout(200);
  }
  return false;
}

/** What can be tapped now, and where it stands. */
function layoutNow(page: Page) {
  return page.evaluate(() => {
    const st = (globalThis as unknown as { __stage: StageHook }).__stage;
    return JSON.stringify(st.targets().map((t) => [t, st.runtime.screenPos(t)]));
  });
}

/**
 * Takes input now, or within a few seconds (a banner, a tutorial that started a beat late), and the targets stand
 * where they will stay: a tap that was right brings a new puzzle, and its frame may move them (the train by 19 px).
 * Things that never stand still (fish) go on after a moment.
 */
async function ready(page: Page) {
  if (!(await takesInput(page))) return false;
  let was = await layoutNow(page);
  for (let k = 0; k < 6; k++) {
    await page.waitForTimeout(300);
    const now = await layoutNow(page);
    if (now === was) break;
    was = now;
  }
  return takesInput(page);
}

async function takesInput(page: Page) {
  return page
    .waitForFunction(
      () => (globalThis as unknown as { __stage: StageHook }).__stage.info().acceptsInput,
      null,
      {
        timeout: 8_000,
      },
    )
    .then(() => true)
    .catch(() => false);
}

/** Hub → this stage's intro → play, past the tutorial, until it takes input. */
async function enter(page: Page, id: string) {
  await page.evaluate((s) => {
    const st = (
      globalThis as unknown as { __store: { getState(): { go(x: string): void; select(x: string): void } } }
    ).__store.getState();
    st.go('hub');
    st.select(s);
    st.go('intro');
  }, id);
  await page.getByTestId('go').click();
  // the tutorial may start a beat after the stage first reports input: skip it whenever it shows, and only
  // call the stage ready once it has taken input in the 'playing' session for two looks in a row
  let calm = 0;
  for (let k = 0; k < 240 && calm < 2; k++) {
    const skip = page.getByTestId('skip-tutorial');
    // a plain DOM click, not `skip.click()`: when the tutorial ends by itself in the middle of Playwright's
    // click, its hit-target guard stays on the page and swallows every later press (1 run in 20)
    if (await skip.isVisible().catch(() => false))
      await skip.dispatchEvent('click', undefined, { timeout: 2000 }).catch(() => {});
    const ok = await page.evaluate(() => {
      const i = (
        globalThis as unknown as { __stage?: StageHook & { info(): { session?: string } } }
      ).__stage?.info();
      return !!i?.acceptsInput && i.session === 'playing';
    });
    calm = ok ? calm + 1 : 0;
    await page.waitForTimeout(500);
  }
  expect(calm, `${id} never settled into play`).toBe(2);
}

test.describe.configure({ mode: 'serial' });
for (const id of STAGES) {
  test(`[${id}] every target reacts to a real tap`, async ({ page }, info) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await startFresh(page, url(info, '/?tier=low'));
    await throughPlacement(page);
    await enter(page, id);
    const targets = () =>
      page.evaluate(() => (globalThis as unknown as { __stage: StageHook }).__stage.targets());
    let ids = await targets();
    expect(ids.length).toBeGreaterThan(0);
    if (id === 'submarine') {
      // a lamp takes the boat down for good: tap one for real, then try every key that comes up
      const lamp = await spot(page, 1);
      const was = await signature(page);
      if (lamp) await page.mouse.click(lamp.x, lamp.y);
      await expect.poll(() => signature(page)).not.toBe(was);
      await expect.poll(async () => (await targets()).length, { timeout: 20_000 }).toBeGreaterThan(3);
      ids = await targets();
    }
    const dead: string[] = [];
    let tried = 0;
    let fingerShown = 0;
    let kept = false; // a tap the stage cannot take back (escape: a found clue stays found)
    for (const tid of ids) {
      if (!(await ready(page))) break;
      // a right tap moved on to another step (the fruit shop packs a crate first): this one is not asked for now
      if (!(await targets()).includes(tid)) continue;
      const at = await spot(page, tid);
      if (!at || at.x < 0 || at.y < 0 || at.x > 390 || at.y > 844) continue;
      const before = await signature(page);
      // a press held like a finger: the number shows above it (V2 2.4), and goes when the finger lifts
      await page.mouse.move(at.x, at.y);
      await page.mouse.down();
      if (await page.getByTestId('finger-preview').isVisible()) fingerShown++;
      await page.mouse.up();
      await expect(page.getByTestId('finger-preview')).toHaveCount(0);
      await page.waitForTimeout(350);
      if (id === 'slime') {
        const other = ids.find((o) => o !== tid);
        const q = other === undefined ? null : await spot(page, other);
        if (q) {
          await page.mouse.click(q.x, q.y);
          await page.waitForTimeout(350);
        }
      }
      tried++;
      let same = !(await changed(page, before));
      if (same) {
        // already chosen (parcel: the box the cursor is in) — choose another first, then this one again
        const other = ids.find((o) => Math.abs(o - tid) === 1) ?? ids.find((o) => o !== tid); // a sibling (next box)
        const q = other === undefined ? null : await spot(page, other);
        if (q) {
          await page.mouse.click(q.x, q.y);
          await page.waitForTimeout(350);
          const mid = await signature(page);
          await page.mouse.click(at.x, at.y);
          await page.waitForTimeout(350);
          same = !(await changed(page, mid));
          kept = true; // two taps in: start the near-tap pass from a fresh round
        }
      }
      if (same) dead.push(`#${tid}@${Math.round(at.x)},${Math.round(at.y)}`);
      else {
        await page.evaluate(() => (globalThis as unknown as { __stage: StageHook }).__stage.undo());
        await page.waitForTimeout(150);
        if ((await signature(page)) !== before) kept = true;
      }
      await page.waitForTimeout(150);
    }
    if (tried === 0)
      console.info(
        `[taps:${id}] nothing tried`,
        JSON.stringify(await Promise.all(ids.map(async (t) => ({ t, at: await spot(page, t) })))),
        await page.evaluate(() =>
          JSON.stringify((globalThis as unknown as { __stage: StageHook }).__stage.info()),
        ),
      );
    expect(tried).toBeGreaterThan(0);
    expect(dead, 'targets that did not react to a tap').toEqual([]);
    // V2 0.4 / 2.2: pointerdown → the frame where the pressed toy squashes (logged for docs/V2_LATENCY.md)
    const press = await page.evaluate(
      () =>
        (globalThis as unknown as { __stage: { runtime: { pressMs?: number[] } } }).__stage.runtime.pressMs ??
        [],
    );
    const ps = press.slice().sort((a, b) => a - b);
    console.info(`[finger:${id}:${info.project.name}] shown ${fingerShown}/${tried}`);
    console.info(
      `[press:${id}:${info.project.name}] n ${ps.length} median ${ps.length ? (ps[Math.floor(ps.length / 2)] as number).toFixed(0) : '-'} ms max ${ps.length ? (ps[ps.length - 1] as number).toFixed(0) : '-'} ms`,
    );
    // G2: the pressed toy answers the finger within 100 ms (these are a few ms even on this CPU renderer)
    // (no sample is no proof: every stage's things must have been measured)
    expect(ps.length, 'measured presses').toBeGreaterThan(0);
    expect(ps[Math.floor(ps.length / 2)]).toBeLessThanOrEqual(100);
    // V2 2.1: a finger landing 20 px beside a target (on the side away from its neighbours) still presses it
    if (id === 'slime') return; // drag merges: no single-target taps
    if (kept) await enter(page, id); // fresh round, so every target can react again
    const missed: string[] = [];
    for (const tid of ids) {
      if (!(await ready(page))) break;
      // a right tap moved on to another step (the fruit shop packs a crate first): this one is not asked for now
      if (!(await targets()).includes(tid)) continue;
      const spots = (await Promise.all(ids.map(async (o) => ({ o, at: await spot(page, o) })))).filter(
        (x): x is { o: number; at: { x: number; y: number } } => !!x.at,
      );
      const me = spots.find((x) => x.o === tid);
      if (!me) continue;
      // the offset direction whose point stays nearest to this target
      let near: { x: number; y: number } | null = null;
      for (let k = 0; k < 8 && !near; k++) {
        const a = (k * Math.PI) / 4;
        const p = { x: me.at.x + Math.cos(a) * 20, y: me.at.y + Math.sin(a) * 20 };
        const closest = spots.reduce((b, x) =>
          Math.hypot(x.at.x - p.x, x.at.y - p.y) < Math.hypot(b.at.x - p.x, b.at.y - p.y) ? x : b,
        );
        if (closest.o === tid && p.x > 0 && p.y > 0 && p.x < 390 && p.y < 844) near = p;
      }
      if (!near) continue;
      const before = await signature(page);
      await page.mouse.click(near.x, near.y);
      await page.waitForTimeout(350);
      if ((await signature(page)) === before)
        missed.push(`#${tid}@${Math.round(near.x)},${Math.round(near.y)}`);
      else await page.evaluate(() => (globalThis as unknown as { __stage: StageHook }).__stage.undo());
      await page.waitForTimeout(150);
    }
    expect(missed, 'targets that did not react to a tap just beside them').toEqual([]);
  });
}

/** Race answers with keys on the screen (no 3D targets): the pressed key itself must sink under the pointer at once. */
test('[G2] race: an answer key sinks within 100 ms of the press', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startFresh(page, url(info, '/?tier=low'));
  await throughPlacement(page);
  await enter(page, 'race');
  const keys = page.locator('.choice-btn');
  await expect(keys.first()).toBeVisible({ timeout: 60_000 });
  await page.evaluate(() => {
    const g = globalThis as unknown as { __sink: number[] };
    g.__sink = [];
    const look = (e: Element) => {
      const c = getComputedStyle(e);
      return `${c.transform}|${c.translate}|${c.scale}|${c.boxShadow}`;
    };
    addEventListener(
      'pointerdown',
      (ev) => {
        const key = (ev.target as Element).closest('.choice-btn');
        if (!key) return;
        const was = look(key);
        const t0 = performance.now();
        const wait = () => {
          if (look(key) !== was) g.__sink.push(performance.now() - t0);
          else if (performance.now() - t0 < 3000) requestAnimationFrame(wait);
        };
        requestAnimationFrame(wait);
      },
      true,
    );
  });
  const n = await keys.count();
  for (let k = 0; k < Math.min(3, n); k++) {
    const b = await keys.nth(k).boundingBox();
    if (!b) continue;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(300); // the hover look settles first
    await page.mouse.down();
    await page.waitForTimeout(700);
    // let go beside it: the press is measured, nothing is answered
    await page.mouse.move(b.x + b.width / 2, b.y - 60);
    await page.mouse.up();
    await page.waitForTimeout(200);
  }
  const sink = await page.evaluate(() => (globalThis as unknown as { __sink: number[] }).__sink);
  const ps = sink.sort((a, b) => a - b);
  console.info(`[press:race] n ${ps.length} median ${ps[Math.floor(ps.length / 2)]?.toFixed(0)} ms`);
  expect(ps.length, 'measured presses').toBeGreaterThan(0);
  expect(ps[Math.floor(ps.length / 2)]).toBeLessThanOrEqual(100);
});
