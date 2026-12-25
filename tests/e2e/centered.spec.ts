import { expect, type Page, test } from '@playwright/test';
import { startFresh, throughPlacement, url } from './helpers';

/** Where the ink of a one-line label sits against the middle of its own box (px; + = right / low). */
const ink = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((els) => {
    const cv = document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D;
    return els.map((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const t = range.getBoundingClientRect();
      const b = el.getBoundingClientRect();
      const c = getComputedStyle(el);
      cv.font = `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`;
      const m = cv.measureText((el.textContent ?? '').trim());
      const base =
        t.top + (t.height - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent;
      return {
        text: el.textContent,
        dx: (t.left + t.right - b.left - b.right) / 2,
        dy: base + (m.actualBoundingBoxDescent - m.actualBoundingBoxAscent) / 2 - (b.top + b.bottom) / 2,
      };
    });
  });

for (const [name, size] of [
  ['desktop', { width: 1280, height: 800 }],
  ['phone', { width: 390, height: 844 }],
] as const)
  test(`[A1] digits, arrows and key words sit in the middle of their boxes, and nothing asks for two players (${name})`, async ({
    page,
  }, info) => {
    await page.setViewportSize(size);
    await startFresh(page, url(info, '/?tier=low'));
    await throughPlacement(page);
    await page.evaluate(() => document.fonts.ready);
    const centred = async (selector: string, n: number) => {
      const marks = await ink(page, selector);
      expect(marks.length, selector).toBeGreaterThanOrEqual(n);
      for (const m of marks) {
        expect(Math.abs(m.dx), `${selector} "${m.text}" sideways`).toBeLessThanOrEqual(1.5);
        // a key's face ends above its thick lower lip, so its words sit up to 3 px over the middle
        expect(Math.abs(m.dy), `${selector} "${m.text}" up or down`).toBeLessThanOrEqual(4);
      }
    };
    const solo = async () => expect(await page.locator('body').innerText()).not.toMatch(/둘이|번갈아/);
    await expect(page.getByTestId('hub')).toBeVisible();
    await centred('.hub-arrows > .toy-btn', 2);
    await centred('[data-testid="start"]', 1);
    await solo();
    await page.getByTestId('start').click();
    await expect(page.getByTestId('go')).toBeVisible();
    await centred('.step-num', 3);
    await centred('.intro-keys > .toy-btn', 2);
    await solo();
  });
