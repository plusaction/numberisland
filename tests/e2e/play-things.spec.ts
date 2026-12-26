import { expect, type Page, test } from '@playwright/test';
import { startFresh, throughPlacement, url } from './helpers';

/**
 * v3.2 — toys to touch: on every island a real press on a background friend makes it move and leaves the puzzle, the
 * score and the save alone; the B key does the same; and a press on an answer is still an answer.
 */
interface Hook {
  runtime: {
    state: { core: Record<string, unknown> };
    screenPos(id: number): { x: number; y: number } | null;
    frames: unknown[];
    fun: { toys: { busy: number } };
  };
  info(): { acceptsInput: boolean; session?: string };
  targets(): number[];
}
const look = (page: Page) =>
  page.evaluate(() => {
    const rt = (globalThis as unknown as { __stage: Hook }).__stage.runtime;
    const { tick: _t, ...core } = rt.state.core;
    return { core: JSON.stringify(core), frames: rt.frames.length, busy: rt.fun.toys.busy };
  });

for (const id of ['zombie', 'fruit', 'elevator', 'octopus'] as const) {
  test(`[${id}] the scenery plays along without touching the puzzle`, async ({ page }, info) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 960, height: 600 });
    await startFresh(page, url(info, '/?tier=low'));
    await throughPlacement(page);
    await page.evaluate((s) => {
      const st = (
        globalThis as unknown as {
          __store: {
            getState(): {
              profile: { tutorialSeen: Record<string, boolean> };
              setProfile(p: unknown): void;
              go(x: string): void;
              select(x: string): void;
            };
          };
        }
      ).__store.getState();
      const p = structuredClone(st.profile);
      p.tutorialSeen[s] = true;
      st.setProfile(p);
      st.go('hub');
      st.select(s);
      st.go('intro');
    }, id);
    await page.getByTestId('go').click();
    await page.waitForFunction(
      () => {
        const i = (globalThis as unknown as { __stage?: Hook }).__stage?.info();
        return i?.acceptsInput && i.session === 'playing';
      },
      null,
      { timeout: 60_000 },
    );
    const before = await look(page);
    await page.keyboard.press('KeyB');
    await expect.poll(async () => (await look(page)).busy, { intervals: [30] }).toBeGreaterThan(0);
    await expect.poll(async () => (await look(page)).busy).toBe(0);
    // presses all over the scenery that are well away from every answer
    const away = await page.evaluate(() => {
      const st = (globalThis as unknown as { __stage: Hook }).__stage;
      const at = st
        .targets()
        .map((t) => st.runtime.screenPos(t))
        .filter((p) => p !== null)
        .map((p) => ({ x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight }));
      const out: { x: number; y: number }[] = [];
      for (let y = 110; y < 480; y += 46)
        for (let x = 24; x < innerWidth; x += 58) {
          if (at.some((a) => Math.hypot(a.x - x, a.y - y) < 110)) continue;
          if (document.elementFromPoint(x, y)?.closest('button, [data-testid=equation]')) continue;
          out.push({ x, y });
        }
      return out;
    });
    let moved = 0;
    for (const p of away) {
      await page.mouse.click(p.x, p.y);
      if ((await look(page)).busy > 0) moved++;
    }
    expect(away.length).toBeGreaterThan(10);
    expect(moved, 'no toy answered a press').toBeGreaterThan(0);
    const after = await look(page);
    expect(after.core).toBe(before.core);
    expect(after.frames).toBe(before.frames);
    // an answer is still an answer
    const spot = await page.evaluate(() => {
      const st = (globalThis as unknown as { __stage: Hook }).__stage;
      const p = st.runtime.screenPos(st.targets()[0] as number);
      return p && { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight };
    });
    if (spot) await page.mouse.click(spot.x, spot.y);
    await expect.poll(async () => (await look(page)).frames).toBeGreaterThan(before.frames);
  });
}
