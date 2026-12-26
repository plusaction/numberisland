import { expect, type Page, test } from '@playwright/test';
import { collectErrors, nonBlank, startFresh, throughPlacement, url } from './helpers';
import { open } from './play';
import { decodePng } from './png';

test('[S3] engine demo boots on the expected backend and renders', async ({ page }, info) => {
  const errors = await collectErrors(page);
  const requests: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith('http://localhost:4173')) requests.push(r.url());
  });
  await page.goto(url(info, '/?demo=engine&debug=1'));
  const hud = page.getByTestId('debug-hud');
  await expect(hud).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(4000);
  const backend = await hud.getAttribute('data-backend');
  // webgl project must be WebGL2. In the webgpu project, headless SwiftShader WebGPU loses its device
  // (Chromium 141 + three r186); the app must then recover onto WebGL2 and keep rendering.
  if (info.project.name === 'webgl') expect(backend).toBe('webgl2');
  else expect(['webgpu', 'webgl2']).toContain(backend);
  await page.screenshot({ path: `docs/review/m2/engine-${info.project.name}.png` });
  // canvas is not blank: sample pixels via a downscaled readback of the screenshot
  const shot = await page.getByTestId('world-canvas').screenshot();
  expect(await nonBlank(page)).toBe(true);
  expect(shot.byteLength).toBeGreaterThan(5_000);
  expect(requests, 'no external network requests (P1)').toEqual([]);
  const fatal = errors.filter(
    (e) => !/WebGPU is experimental|Device Lost|Instance reference|popErrorScope|\[render\] lost/.test(e),
  );
  expect(fatal).toEqual([]);
});

/**
 * [V3.1 5.7] Honest WebGPU: this computer has no graphics card, so the app itself chooses WebGL2 and the tests of
 * the "webgpu" project show the app as such a computer runs it, not WebGPU. This one asks for WebGPU by name; when
 * the software adapter cannot hold it, it is reported as skipped with the reason, never as passed.
 */
test('[S3] real WebGPU draws a stage', async ({ page }, info) => {
  test.skip(info.project.name !== 'webgpu', 'WebGPU only');
  test.setTimeout(300_000);
  const errors = await collectErrors(page);
  await open(page, 'rocket', 2, '/?renderer=webgpu&tier=low');
  await page.waitForTimeout(3000);
  const backend = await page.evaluate(
    () => (globalThis as unknown as { __world: { backend: string } }).__world.backend,
  );
  info.annotations.push({ type: 'backend', description: backend });
  test.skip(backend !== 'webgpu', `not checked on WebGPU: this machine fell back to ${backend}`);
  expect(await nonBlank(page)).toBe(true);
  expect(errors.filter((e) => /WGSL|pipeline|validation/i.test(e))).toEqual([]);
  await page.screenshot({ path: info.outputPath('webgpu.png') });
});

test('[S3] recovers after a simulated device/context loss', async ({ page }, info) => {
  await page.goto(url(info, '/?demo=engine&debug=1'));
  const hud = page.getByTestId('debug-hud');
  await expect(hud).toBeVisible({ timeout: 60_000 });
  await page.evaluate(async () => {
    const w = (globalThis as { __world?: { simulateLoss(): Promise<void> } }).__world;
    await w?.simulateLoss();
  });
  await page.waitForTimeout(1500);
  // after a WebGPU loss we fall back to WebGL2; a WebGL loss re-creates WebGL2
  await expect(hud).toHaveAttribute('data-backend', 'webgl2');
  const state = await page.evaluate(() => {
    const w = (
      globalThis as {
        __world?: {
          recoveries: number;
          tier: string;
          scene: { getObjectsByProperty(k: string, v: string): { visible: boolean }[] };
        };
      }
    ).__world;
    return {
      recoveries: w?.recoveries ?? 0,
      tier: w?.tier,
      labels: w?.scene.getObjectsByProperty('name', 'number-label').filter((o) => o.visible).length ?? 0,
      canvases: document.querySelectorAll('canvas').length,
    };
  });
  expect(state.recoveries).toBeGreaterThanOrEqual(1);
  expect(['low', 'balanced', 'high']).toContain(state.tier); // WebGL2 never runs the WebGPU-only ultra tier
  expect(state.labels).toBe(3); // numbers survive the renderer swap
  expect(state.canvases).toBe(1);
  await page.screenshot({ path: `docs/review/m2/recovered-${info.project.name}.png` });
  expect(await nonBlank(page)).toBe(true);
});

interface Hook {
  __store: { getState(): { select(s: string): void; go(s: string): void } };
  __world: {
    recoveries: number;
    backend: string;
    tier: string;
    renderer: { backend: { device?: { destroy(): void } } };
  };
  __stage: {
    solveOne(): void;
    info(): { acceptsInput: boolean };
    audit(): { labels: { text: string; x: number; y: number; w: number; h: number; occluded: boolean }[] };
    runtime: { state: { core: { asked: unknown; index: number; coins: number; correct: number } } };
  };
}

/** Numbers, question, HUD and picture of the stage right now. */
async function look(page: Page) {
  const seen = await page.evaluate(() => {
    const st = (globalThis as unknown as Hook).__stage;
    const { asked, index, coins } = st.runtime.state.core;
    return {
      labels: st.audit().labels,
      question: JSON.stringify({ asked, index, coins }),
      hud: ['goal', 'progress', 'hint', 'exit'].map((id) => {
        const el = document.querySelector<HTMLElement>(`[data-testid=${id}]`);
        return el && `${el.innerText}|${el.getAttribute('aria-label') ?? ''}`;
      }),
    };
  });
  const png = decodePng(await page.getByTestId('world-canvas').screenshot({ scale: 'css' }));
  // things swim: only numbers that stood still while the picture was taken are read from it
  const later = await page.evaluate(() => (globalThis as unknown as Hook).__stage.audit().labels);
  const still = seen.labels.filter((l, i) => {
    const m = later[i];
    return m && !l.occluded && Math.hypot(m.x - l.x, m.y - l.y) < 3;
  });
  const luma = (x: number, y: number) => {
    const i = (Math.round(y) * png.w + Math.round(x)) * png.ch;
    return 0.3 * (png.px[i] ?? 0) + 0.59 * (png.px[i + 1] ?? 0) + 0.11 * (png.px[i + 2] ?? 0);
  };
  /** Per number: how much of its plate is bright paper and how much is dark ink. A lost texture has neither or one. */
  const plates = still.map((l) => {
    let paper = 0;
    let ink = 0;
    let all = 0;
    for (let y = l.y + l.h * 0.15; y < l.y + l.h * 0.85; y++)
      for (let x = l.x + l.w * 0.15; x < l.x + l.w * 0.85; x++) {
        const v = luma(x, y);
        all++;
        if (v > 170) paper++;
        else if (v < 110) ink++;
      }
    return { text: l.text, paper: paper / all, ink: ink / all };
  });
  /** The picture as 16 × 10 mean brightnesses. */
  const cells = Array.from({ length: 160 }, (_, k) => {
    const [cw, ch] = [png.w / 16, png.h / 10];
    let sum = 0;
    let n = 0;
    for (let y = Math.floor(k / 16) * ch; y < Math.floor(k / 16 + 1) * ch - 1; y += 4)
      for (let x = (k % 16) * cw; x < ((k % 16) + 1) * cw - 1; x += 4) {
        sum += luma(x, y);
        n++;
      }
    return sum / n;
  });
  return { ...seen, plates, cells };
}

for (const [stage, tier] of [
  ['castle', 'high'],
  ['coins', 'low'],
  ['fishing', 'balanced'],
] as const)
  test(`[S3] a real device loss in the middle of ${stage} (${tier}): same question, numbers and picture, and the round goes on`, async ({
    page,
  }, info) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 880, height: 495 });
    await startFresh(page, url(info, `/?tier=${tier}`));
    await throughPlacement(page);
    await page.evaluate((s) => {
      const st = (globalThis as unknown as Hook).__store.getState();
      st.select(s);
      st.go('intro');
    }, stage);
    await page.getByTestId('go').click();
    await page
      .getByTestId('skip-tutorial')
      .click({ timeout: 30_000 })
      .catch(() => {});
    const ready = () =>
      page.waitForFunction(() => (globalThis as unknown as Hook).__stage?.info().acceptsInput, null, {
        timeout: 60_000,
      });
    await ready();
    await page.waitForTimeout(2500); // the map's name card and the entrances are over
    const before = await look(page);
    expect(before.labels.length).toBeGreaterThan(2);
    const lost = await page.evaluate(() => {
      const w = (globalThis as unknown as Hook).__world;
      const n = w.recoveries;
      if (w.backend === 'webgpu') w.renderer.backend.device?.destroy();
      else
        document
          .querySelector<HTMLCanvasElement>('[data-testid=world-canvas]')
          ?.getContext('webgl2')
          ?.getExtension('WEBGL_lose_context')
          ?.loseContext();
      return n;
    });
    await page.waitForFunction((n) => (globalThis as unknown as Hook).__world.recoveries > n, lost, {
      timeout: 60_000,
    });
    await page.waitForTimeout(2500);
    const after = await look(page);
    const world = await page.evaluate(() => {
      const w = (globalThis as unknown as Hook).__world;
      return { backend: w.backend, tier: w.tier, canvases: document.querySelectorAll('canvas').length };
    });
    expect(world).toEqual({ backend: 'webgl2', tier, canvases: 1 });
    // the same question, the same numbers in 3D, the same words and keys on top
    expect(after.question).toBe(before.question);
    expect(after.labels.map((l) => l.text)).toEqual(before.labels.map((l) => l.text));
    expect(after.hud).toEqual(before.hud);
    // every number is drawn again: paper and ink on each plate
    if (stage !== 'fishing') expect(after.plates.length).toBeGreaterThan(1);
    for (const p of after.plates) {
      expect(p.paper, `${p.text}: bright plate`).toBeGreaterThan(0.2);
      expect(p.ink, `${p.text}: dark outline`).toBeGreaterThan(0.08);
    }
    // the picture as a whole is the one from before (things swim and sway a little)
    const off = after.cells.map((c, i) => Math.abs(c - (before.cells[i] ?? 0)));
    expect(off.reduce((a, b) => a + b, 0) / off.length, 'mean change of brightness (0–255)').toBeLessThan(8);
    expect(off.filter((d) => d > 40).length, 'cells that look different').toBeLessThan(8);
    // and the child plays on: the next answer counts
    const right = () =>
      page.evaluate(() => (globalThis as unknown as Hook).__stage.runtime.state.core.correct);
    const had = await right();
    await ready();
    await page.evaluate(() => (globalThis as unknown as Hook).__stage.solveOne());
    await expect.poll(right, { timeout: 30_000 }).toBe(had + 1);
  });
