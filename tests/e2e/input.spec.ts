import { expect, test } from '@playwright/test';
import { startFresh, throughPlacement, url } from './helpers';

/**
 * [G6] V3 2.1 — two mocked gamepads (GAPS "터치·게임패드 e2e"): the first connected pad is P1, the second P2,
 * both drive the island at once, and the input log tells their actions apart.
 */
test('[G6] two gamepads: P1 stick and P2 d-pad both move the island, logged per player', async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    const mk = (index: number) => ({
      index,
      id: `mock pad ${index}`,
      connected: true,
      mapping: 'standard',
      timestamp: 0,
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
      axes: [0, 0, 0, 0],
    });
    // browser indices 1 and 3 (a gap), connected in that order
    const pads = [null, mk(1), null, mk(3)];
    (globalThis as { __pads?: typeof pads }).__pads = pads;
    Object.defineProperty(navigator, 'getGamepads', { value: () => pads, configurable: true });
  });
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  const selected = () =>
    page.evaluate(
      () => (globalThis as { __store?: { getState(): { selected: string } } }).__store?.getState().selected,
    );
  type Pad = { buttons: { pressed: boolean }[]; axes: number[] };
  /** Set one pad's stick x (`axis`) or press/release one button. */
  const setPad = (idx: number, what: { axis: number } | { button: number; pressed: boolean }) =>
    page.evaluate(
      ([i, w]) => {
        const pad = (globalThis as unknown as { __pads: (Pad | null)[] }).__pads[i] as Pad;
        if ('axis' in w) pad.axes[0] = w.axis;
        else (pad.buttons[w.button] as { pressed: boolean }).pressed = w.pressed;
      },
      [idx, what] as const,
    );
  const start = await selected();
  // P1 (browser index 1): stick left → the next portal
  await setPad(1, { axis: -0.9 });
  await expect.poll(selected).not.toBe(start);
  await setPad(1, { axis: 0 });
  const afterP1 = await selected();
  // P2 (browser index 3): d-pad right → back again
  await setPad(3, { button: 15, pressed: true });
  await expect.poll(selected).toBe(start);
  await setPad(3, { button: 15, pressed: false });
  expect(afterP1).not.toBe(start);
  const recent = await page.evaluate(() => [
    ...((globalThis as { __input?: { recent: string[] } }).__input?.recent ?? []),
  ]);
  expect(recent).toContain('left');
  expect(recent).toContain('p2.right');
});
