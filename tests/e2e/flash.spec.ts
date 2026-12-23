import { inflateSync } from 'node:zlib';
import { expect, type Page, test } from '@playwright/test';
import { transitions, worstFlashesPerSecond } from './flash-math';
import { showCeremony, startFresh, throughPlacement } from './helpers';

/**
 * [S2] 광과민성 동작 테스트 (V3 V3). Plays rounds quickly (right answers in a row, so streak celebrations,
 * bursts, bloom and the result confetti all fire) while sampling the screen, and counts flashes the way
 * WCAG 2.3.1 does: a flash is a pair of opposite changes in relative luminance of ≥ 0.1 where the darker
 * frame is below 0.8. The screen is cut into four quarters (each ≈ the 25 % "general flash" area) and no
 * quarter may flash more than 3 times in any one second.
 */

/** Minimal PNG decoder (8-bit RGB/RGBA, not interlaced — what Chromium screenshots are). */
function decodePng(buf: Buffer) {
  let p = 8;
  let w = 0;
  let h = 0;
  let ch = 4;
  const idat: Buffer[] = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p);
    const type = buf.toString('ascii', p + 4, p + 8);
    const data = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      ch = data[9] === 6 ? 4 : 3;
    } else if (type === 'IDAT') idat.push(data);
    p += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * ch;
  const out = new Uint8Array(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)] ?? 0;
    for (let x = 0; x < stride; x++) {
      const v = raw[y * (stride + 1) + 1 + x] ?? 0;
      const a = x >= ch ? (out[y * stride + x - ch] ?? 0) : 0;
      const b = y > 0 ? (out[(y - 1) * stride + x] ?? 0) : 0;
      const c = x >= ch && y > 0 ? (out[(y - 1) * stride + x - ch] ?? 0) : 0;
      let r = v;
      if (f === 1) r = v + a;
      else if (f === 2) r = v + b;
      else if (f === 3) r = v + ((a + b) >> 1);
      else if (f === 4) {
        const pp = a + b - c;
        const pa = Math.abs(pp - a);
        const pb = Math.abs(pp - b);
        const pc = Math.abs(pp - c);
        r = v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
      }
      out[y * stride + x] = r & 255;
    }
  }
  return { w, h, ch, px: out };
}

const lin = (c: number) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

/** Mean relative luminance of each screen quarter. */
function quarters(png: Buffer): number[] {
  const { w, h, ch, px } = decodePng(png);
  const sum = [0, 0, 0, 0];
  const n = [0, 0, 0, 0];
  for (let y = 0; y < h; y += 2)
    for (let x = 0; x < w; x += 2) {
      const i = (y * w + x) * ch;
      const L = 0.2126 * lin(px[i] ?? 0) + 0.7152 * lin(px[i + 1] ?? 0) + 0.0722 * lin(px[i + 2] ?? 0);
      const q = (y < h / 2 ? 0 : 2) + (x < w / 2 ? 0 : 1);
      sum[q] = (sum[q] ?? 0) + L;
      n[q] = (n[q] ?? 0) + 1;
    }
  return sum.map((s, i) => s / (n[i] || 1));
}

/** Record the screen for `ms` and count the worst flashes in any second, per screen quarter. */
async function watch(page: Page, ms: number) {
  // the browser pushes every frame it paints (no per-shot round trip), each with its own time
  const series: { t: number; q: number[] }[] = [];
  const cdp = await page.context().newCDPSession(page);
  let t0 = -1;
  cdp.on('Page.screencastFrame', (f) => {
    void cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
    const ts = (f.metadata.timestamp ?? 0) * 1000;
    if (t0 < 0) t0 = ts;
    series.push({ t: ts - t0, q: quarters(Buffer.from(f.data, 'base64')) });
  });
  await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
  await page.waitForTimeout(ms);
  await cdp.send('Page.stopScreencast');
  await cdp.detach();
  const fps = series.length / (ms / 1000);
  const worst = [0, 1, 2, 3].map((k) =>
    worstFlashesPerSecond(transitions(series.map((s) => ({ t: s.t, L: s.q[k] ?? 0 })))),
  );
  return { fps, worst, swing: Math.max(...series.map((s) => Math.max(...s.q))) };
}

async function playAndWatch(page: Page, stage: string, ms: number) {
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
  if (await skip.isVisible().catch(() => false)) await skip.click();
  // answer right as soon as the stage takes input: streaks, bursts and the finale come fast
  await page.evaluate(() => {
    const g = globalThis as {
      __stage?: { solveOne(): void; info(): { acceptsInput: boolean } };
      __flashTimer?: number;
    };
    g.__flashTimer = window.setInterval(() => {
      if (g.__stage?.info().acceptsInput) g.__stage.solveOne();
    }, 450);
  });
  const seen = await watch(page, ms);
  await page.evaluate(() => clearInterval((globalThis as { __flashTimer?: number }).__flashTimer));
  return seen;
}

test('[S2] 광과민성 — 연속 정답·폭죽·결과 화면에서 화면 4분면 어디도 초당 3번 넘게 번쩍이지 않음', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'webgl', 'what is on screen does not depend on the renderer');
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 640, height: 360 });
  await startFresh(page, '/?renderer=webgl');
  await throughPlacement(page);
  const report: Record<string, unknown> = {};
  for (const stage of ['bomb', 'fishing', 'rocket', 'race', 'castle']) {
    const r = await playAndWatch(page, stage, 12_000);
    report[stage] = r;
    expect(r.fps, `${stage}: enough samples to see a 3 Hz flash`).toBeGreaterThanOrEqual(6);
    for (const w of r.worst) expect(w, `${stage} flashes in one second`).toBeLessThanOrEqual(3);
    await page.goto('/?renderer=webgl');
    await expect(page.getByTestId('hub')).toBeVisible({ timeout: 30_000 });
  }
  console.info('[S2 flash]', JSON.stringify(report));
});

test('[A3] [S2] 세리머니 4종: 저마다 다른 장면, 3초 안에 스스로 끝나고, 화면이 번쩍이지 않음', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'webgl', 'what is on screen does not depend on the renderer');
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 640, height: 360 });
  await startFresh(page, '/?renderer=webgl&tier=low');
  await throughPlacement(page);
  const report: Record<string, unknown> = {};
  for (const kind of ['first', 'course', 'record', 'evolve'] as const) {
    const seen = watch(page, 4000);
    await showCeremony(page, kind);
    await expect(page.getByTestId('ceremony')).toHaveAttribute('data-kind', kind);
    const r = await seen;
    report[kind] = r;
    expect(r.fps, `${kind}: enough samples to see a 3 Hz flash`).toBeGreaterThanOrEqual(6);
    for (const w of r.worst) expect(w, `${kind} flashes in one second`).toBeLessThanOrEqual(1);
    await expect(page.getByTestId('ceremony')).toHaveCount(0, { timeout: 10_000 });
    await expect(page.getByTestId(kind === 'evolve' ? 'hub' : 'result')).toBeVisible();
    if (kind !== 'evolve') await page.getByTestId('to-hub').click();
    await expect(page.getByTestId('hub')).toBeVisible();
  }
  console.info('[A3 flash]', JSON.stringify(report));
});
