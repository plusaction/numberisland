import type { Page } from '@playwright/test';
import { startFresh, throughPlacement } from './helpers';

export interface Hook {
  __stage: {
    runtime: {
      screenPos(id: number): { x: number; y: number } | null;
      state: { phase: string; core: { index: number; puzzleWrong: number } };
    };
    info(): { acceptsInput: boolean; session?: string };
    mod?: unknown;
  };
  __store: { getState(): Record<string, (...a: unknown[]) => void> & { profile: Record<string, unknown> } };
}

/** Where a target (or a drop place) is on the screen, in pixels. */
export const spot = (page: Page, id: number) =>
  page.evaluate((t) => {
    const p = (globalThis as unknown as Hook).__stage.runtime.screenPos(t);
    return p ? { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight } : { x: 0, y: 0 };
  }, id);
/** The round takes input now. */
export const ready = (page: Page) =>
  page.waitForFunction(
    () => {
      const i = (globalThis as unknown as Hook).__stage?.info();
      return i?.acceptsInput && i.session === 'playing';
    },
    null,
    { timeout: 60_000 },
  );

/** Straight into a round of `id`, its tutorial already seen. */
export async function open(page: Page, id: string, island: number, path: string) {
  await startFresh(page, path);
  await throughPlacement(page);
  await page.evaluate(
    ([s, isl]) => {
      const st = (globalThis as unknown as Hook).__store.getState();
      const p = structuredClone(st.profile) as {
        settings: Record<string, unknown>;
        tutorialSeen: Record<string, boolean>;
      };
      p.settings.allIslands = true;
      p.tutorialSeen[s as string] = true;
      st.setProfile?.(p);
      st.go?.('hub');
      st.sail?.(isl);
      st.select?.(s);
      st.go?.('intro');
    },
    [id, island] as const,
  );
  await page.getByTestId('go').click();
  await ready(page);
}
