import { expect, test } from '@playwright/test';
import { ISLAND_IDS, ISLAND_STAGES } from '../../src/domain/stage/types';
import { startFresh, throughPlacement } from './helpers';

/**
 * [S5] Enter and leave every stage (all 20) several times: scene graph, GPU geometry/texture counts and the JS
 * heap must plateau (V3 6.1). The counts do not depend on the GPU, so this runs once (WebGL2 project).
 * Two rounds warm the caches: the first visit of a stage shows the tutorial, and the second is the first that
 * builds the puzzle scenery (measured per stage: 💣 +61 and 🐸 +46 geometries on visit 2, then 0 on visit 3).
 * Round 4 is compared with round 2, so anything that still grows per visit fails.
 * One test per island (together all 20 stages), so that they can run side by side.
 */
for (const isl of ISLAND_IDS)
  test(`[S5] 섬 ${isl} 놀이 입·퇴장 반복 — 장면·지오메트리·텍스처·힙이 늘지 않음`, async ({ page }, info) => {
    test.skip(info.project.name !== 'webgl', 'counts are GPU independent: one renderer is enough');
    test.setTimeout(900_000);
    await startFresh(page, '/?renderer=webgl&tier=low');
    await throughPlacement(page);
    const snap = async () => {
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
    };
    const rows: unknown[] = [await snap()];
    for (let round = 0; round < Number(process.env.ROUNDS ?? 4); round++) {
      for (const stage of ISLAND_STAGES[isl]) {
        await page.evaluate((s) => {
          const st = (
            globalThis as { __store?: { getState(): { select(s: string): void; go(s: string): void } } }
          ).__store?.getState();
          st?.select(s);
          st?.go('intro');
        }, stage);
        await page.getByTestId('go').click();
        await expect(page.getByTestId('stage')).toHaveAttribute('data-stage', stage);
        const skip = page.getByTestId('skip-tutorial');
        if (await skip.isVisible().catch(() => false)) await skip.click();
        await page.waitForTimeout(800);
        await page.getByTestId('exit').click();
        await expect(page.getByTestId('hub')).toBeVisible();
      }
      await page.waitForTimeout(800);
      rows.push(await snap());
    }
    console.info(`island ${isl}`, JSON.stringify(rows));
    const [, , first, , last] = rows as { objects: number; geometries: number; textures: number }[];
    expect(last?.objects).toBe(first?.objects);
    expect(last?.geometries).toBeLessThanOrEqual((first?.geometries ?? 0) + 2);
    expect(last?.textures).toBeLessThanOrEqual((first?.textures ?? 0) + 1);
    const heap = rows as { heapMB: number }[];
    expect(heap[4]?.heapMB ?? 0, 'JS heap after 4 rounds vs after 2').toBeLessThanOrEqual(
      (heap[2]?.heapMB ?? 0) * 1.25 + 5,
    );
  });
