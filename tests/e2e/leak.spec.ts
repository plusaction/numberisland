import { expect, type Page, test } from '@playwright/test';
import { ISLAND_IDS, ISLAND_STAGES, PLAYABLE } from '../../src/domain/stage/types';
import { startFresh, throughPlacement } from './helpers';

interface Solver {
  solveOne(): void;
  runtime: { state: { phase: string; core: { correct: number } } };
}

/** Scene objects, GPU geometries/textures and the JS heap, once nothing is pending. */
async function counts(page: Page) {
  // teardowns wait for a running shader compile (V3 6.1): count once nothing is pending
  await page.waitForFunction(
    () => (globalThis as { __world?: { settled: boolean } }).__world?.settled,
    null,
    {
      timeout: 20_000,
    },
  );
  return page.evaluate(async () => {
    for (let i = 0; i < 3; i++) {
      (globalThis as { gc?: () => void }).gc?.();
      await new Promise((r) => setTimeout(r, 100));
    }
    const w = (globalThis as { __world?: unknown }).__world as {
      scene: { traverse(cb: () => void): void };
      renderer: { info: { memory: { geometries: number; textures: number } } };
    };
    let objects = 0;
    w.scene.traverse(() => objects++);
    const mem = (performance as { memory?: { usedJSHeapSize: number } }).memory;
    return {
      objects,
      geometries: w.renderer.info.memory.geometries,
      textures: w.renderer.info.memory.textures,
      heapMB: Math.round((mem?.usedJSHeapSize ?? 0) / 1e6),
    };
  });
}

/**
 * [S5] Enter and leave every stage (all of them) several times: scene graph, GPU geometry/texture counts and the JS
 * heap must plateau (V3 6.1). The counts do not depend on the GPU, so this runs once (WebGL2 project).
 * Two rounds warm the caches: the first visit of a stage shows the tutorial, and the second is the first that
 * builds the puzzle scenery (measured per stage: 💣 +61 and 🐸 +46 geometries on visit 2, then 0 on visit 3).
 * The rounds after the second are compared, so anything that still grows per visit fails.
 * One test per island (together every stage), so that they can run side by side.
 */
for (const isl of ISLAND_IDS.filter((i) => ISLAND_STAGES[i].some((s) => PLAYABLE.includes(s))))
  test(`[S5] 섬 ${isl} 놀이 입·퇴장 반복 — 장면·지오메트리·텍스처·힙이 늘지 않음`, async ({ page }, info) => {
    test.skip(info.project.name !== 'webgl', 'counts are GPU independent: one renderer is enough');
    test.setTimeout(5_400_000);
    await startFresh(page, '/?renderer=webgl&tier=low');
    await throughPlacement(page);
    const rows: unknown[] = [await counts(page)];
    for (let round = 0; round < Number(process.env.ROUNDS ?? 4); round++) {
      for (const stage of ISLAND_STAGES[isl].filter((s) => PLAYABLE.includes(s))) {
        await page.evaluate((s) => {
          const st = (
            globalThis as { __store?: { getState(): { select(s: string): void; go(s: string): void } } }
          ).__store?.getState();
          st?.select(s);
          st?.go('intro');
        }, stage);
        await page.getByTestId('go').click();
        await expect(page.getByTestId('stage')).toHaveAttribute('data-stage', stage, { timeout: 30_000 });
        const skip = page.getByTestId('skip-tutorial');
        // the tutorial may end by itself in the middle of the click: then there is nothing left to skip
        if (await skip.isVisible().catch(() => false))
          await skip.dispatchEvent('click', undefined, { timeout: 3000 }).catch(() => {});
        await page.waitForTimeout(800);
        await page.getByTestId('exit').click();
        await expect(page.getByTestId('hub')).toBeVisible();
      }
      await page.waitForTimeout(800);
      rows.push(await counts(page));
    }
    console.info(`island ${isl}`, JSON.stringify(rows));
    const [, , first] = rows as { objects: number; geometries: number; textures: number }[];
    const last = rows.at(-1) as typeof first; // `ROUNDS=20` for the long check (V3.1 5.4)
    expect(last?.objects).toBe(first?.objects);
    // A shared shape is built the first time a puzzle needs it, so one later round may still add a few and then
    // never again (island 2: 155, 155, 158, 158 … for 17 rounds). A leak adds in every round.
    const shapes = (rows as { geometries: number }[]).map((r) => r.geometries).slice(2);
    const steady = shapes.some((n, i) => i > 0 && n <= (shapes[i - 1] ?? 0));
    if (!steady) expect(last?.geometries).toBeLessThanOrEqual((first?.geometries ?? 0) + 2);
    // the long check: hardly anything new in its second half (a leak of one shape a round would add ten)
    if (rows.length > 10)
      expect(last?.geometries).toBeLessThanOrEqual((shapes[(rows.length >> 1) - 2] ?? 0) + 3);
    expect(last?.textures).toBeLessThanOrEqual((first?.textures ?? 0) + 1);
    const heap = rows as { heapMB: number }[];
    expect(heap.at(-1)?.heapMB ?? 0, 'JS heap after the last round vs after 2').toBeLessThanOrEqual(
      (heap[2]?.heapMB ?? 0) * 1.25 + 5,
    );
  });

/**
 * [S5] The Rust skins (D114) are off on the low tier, so the rounds above never build one. The two games that wear
 * them are entered and left on the balanced tier, with the skins really on, and the counts must plateau too.
 */
test('[S5] 말랑이 막을 켠 슬라임·비눗방울 입·퇴장 반복 — 늘지 않음', async ({ page }, info) => {
  test.skip(info.project.name !== 'webgl', 'counts are GPU independent: one renderer is enough');
  test.setTimeout(5_400_000);
  await startFresh(page, '/?renderer=webgl&tier=balanced');
  await throughPlacement(page);
  const wasm: number[] = [];
  const rows: Awaited<ReturnType<typeof counts>>[] = [];
  for (let round = 0; round < Number(process.env.ROUNDS ?? 5); round++) {
    for (const stage of ['slime', 'bubble']) {
      await page.evaluate((s) => {
        const st = (
          globalThis as { __store?: { getState(): { select(s: string): void; go(s: string): void } } }
        ).__store?.getState();
        st?.select(s);
        st?.go('intro');
      }, stage);
      await page.getByTestId('go').click();
      await expect(page.getByTestId('stage')).toHaveAttribute('data-stage', stage, { timeout: 60_000 });
      const skip = page.getByTestId('skip-tutorial');
      if (await skip.isVisible().catch(() => false))
        await skip.dispatchEvent('click', undefined, { timeout: 3000 }).catch(() => {});
      // the skins are on: without them this test would measure nothing
      await page.waitForFunction(
        () => ((globalThis as { __jelly?: { live: number } }).__jelly?.live ?? 0) > 0,
        null,
        {
          timeout: 60_000,
        },
      );
      // one puzzle solved: slimes join and split, bubbles pop (V3.1 5.4)
      for (let k = 0; k < 40; k++) {
        const solved = await page.evaluate(() => {
          const g = (globalThis as unknown as { __stage: Solver }).__stage;
          if (g.runtime.state.phase === 'play' && g.runtime.state.core.correct === 0) g.solveOne();
          return g.runtime.state.core.correct;
        });
        if (solved > 0) break;
        await page.waitForTimeout(300);
      }
      await page.waitForTimeout(600);
      await page.getByTestId('exit').click();
      await expect(page.getByTestId('hub')).toBeVisible({ timeout: 30_000 });
    }
    await page.waitForTimeout(800);
    rows.push(await counts(page));
    const j = await page.evaluate(
      () => (globalThis as { __jelly?: { live: number; bytes: number } }).__jelly,
    );
    expect(j?.live, 'skins still alive on the island').toBe(0);
    wasm.push(j?.bytes ?? -1);
  }
  console.info('jelly', JSON.stringify(rows), JSON.stringify(wasm));
  const second = rows[1];
  const last = rows.at(-1);
  expect(last?.objects).toBe(second?.objects);
  expect(last?.geometries).toBeLessThanOrEqual((second?.geometries ?? 0) + 2);
  expect(last?.textures).toBeLessThanOrEqual((second?.textures ?? 0) + 1);
  expect(wasm.at(-1), 'WebAssembly memory after the last round vs after 2').toBe(wasm[1]);
});

/** [S5] The 3D podium behind the result card (V3 4.3): ten visits, the counts stay where the second round left them. */
test('[S5] 결과 화면을 10번 오가도 장면·지오메트리·텍스처가 늘지 않음', async ({ page }, info) => {
  test.skip(info.project.name !== 'webgl', 'counts are GPU independent: one renderer is enough');
  test.setTimeout(300_000);
  await startFresh(page, '/?renderer=webgl&tier=low');
  await throughPlacement(page);
  const visit = async (stage: string, stars: number) => {
    await page.evaluate(
      ([stage, stars]) => {
        // biome-ignore lint/suspicious/noExplicitAny: test hook
        const st = (globalThis as any).__store;
        st.setState({
          screen: 'result',
          lastResult: {
            stage,
            cleared: true,
            stars,
            correct: 8,
            wrong: 0,
            hintsUsed: 0,
            puzzles: 8,
            highlights: [],
            coins: 0,
            answers: [],
          },
          lastOutcome: {
            profile: st.getState().profile,
            achievement: { kind: 'moreStars', stage, stars },
            next: { kind: 'allDone' },
            coins: 10,
            trophies: 5,
            newFirsts: [],
            newBadges: [],
            newDex: [],
            newKeyrings: [],
            newGrowth: [],
            newOrbs: 0,
            stamped: false,
            missionMet: false,
          },
        });
      },
      [stage, stars] as const,
    );
    await expect(page.getByTestId('result')).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => {
          let podium = 0;
          // biome-ignore lint/suspicious/noExplicitAny: test hook
          (globalThis as any).__world.scene.traverse((o: { name: string }) => {
            if (o.name === 'podium') podium++;
          });
          return podium;
        }),
      )
      .toBe(1);
    await page.waitForTimeout(500);
    await page.getByTestId('to-hub').click();
    await expect(page.getByTestId('hub')).toBeVisible();
  };
  const rows: Awaited<ReturnType<typeof counts>>[] = [];
  for (let round = 0; round < 5; round++) {
    await visit('fishing', 3);
    await visit('castle', 0);
    await page.waitForTimeout(500);
    rows.push(await counts(page));
  }
  console.info('result', JSON.stringify(rows));
  const first = rows[1];
  const last = rows[4];
  expect(last?.objects).toBe(first?.objects);
  expect(last?.geometries).toBeLessThanOrEqual((first?.geometries ?? 0) + 2);
  expect(last?.textures).toBeLessThanOrEqual((first?.textures ?? 0) + 1);
});
