/**
 * Scene audit (V2_PLAN 0.1): every stage × map × screen size, measured at the start of a round and after two
 * solved questions. Writes one JSON per scene to reports/scene-audit/; `report.ts` turns them into
 * docs/V2_DEFECTS.md. Filters: STG=a,b  MAPS=0,1  VPS=phone,tablet,desktop  SHOTS=<dir> (screenshots).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { test } from '@playwright/test';
import { islandOf, PLAYABLE, type StageId } from '../../src/domain/stage/types';
import { startFresh, throughPlacement } from '../../tests/e2e/helpers';

const VIEWPORTS = {
  phone: { width: 390, height: 844 },
  tablet: { width: 820, height: 1180 },
  desktop: { width: 1440, height: 900 },
} as const;
type Vp = keyof typeof VIEWPORTS;
const STAGES = process.env.STG ? process.env.STG.split(',') : [...PLAYABLE];
const MAPS = (process.env.MAPS ?? '0,1,2,3,4').split(',').map(Number);
const VPS = (process.env.VPS ?? 'phone,tablet,desktop').split(',') as Vp[];
const OUT = process.env.AUDIT_OUT ?? 'reports/scene-audit';
const HUD =
  '[data-testid=goal], .hud-top > *, .hud-bottom > *, [data-testid=toggles], [data-testid=primary], .say-bubble';

mkdirSync(OUT, { recursive: true });

for (const vp of VPS)
  for (const stage of STAGES)
    test(`audit ${stage} ${vp}`, async ({ page }) => {
      test.setTimeout(20 * 60_000);
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });
      await page.setViewportSize(VIEWPORTS[vp]);
      await startFresh(page, '/?tier=high');
      await throughPlacement(page);
      for (const map of MAPS) {
        errors.length = 0;
        await page.evaluate(
          ([s, m, isl]) => {
            // biome-ignore lint/suspicious/noExplicitAny: test hook
            const st = (globalThis as any).__store.getState();
            const p = structuredClone(st.profile);
            p.settings.numberStep = 2;
            p.tutorialSeen[s] = true;
            p.maps[s] = 5;
            p.settings.allIslands = true;
            st.setProfile(p);
            st.go('hub');
            st.sail(isl);
            st.select(s);
            st.pickMap(s, m);
            st.go('intro');
          },
          [stage, map, islandOf(stage as StageId)] as const,
        );
        await page.getByTestId('go').click();
        const snaps = [];
        for (const moment of ['start', 'later'] as const) {
          if (moment === 'later')
            await page.evaluate(() => {
              // biome-ignore lint/suspicious/noExplicitAny: test hook
              const s = (globalThis as any).__stage;
              s?.solveOne();
            });
          // wait until the round takes input again (scene ready, no animation in flight)
          for (let k = 0; k < 80; k++) {
            await page.waitForTimeout(400);
            const ok = await page.evaluate(() => {
              // biome-ignore lint/suspicious/noExplicitAny: test hook
              const s = (globalThis as any).__stage;
              return !!s && s.info().acceptsInput;
            });
            if (ok && k > 4) break;
          }
          // the scene's own roll-ins (a train arriving) run on frame time, slow in the software renderer
          await page.waitForTimeout(moment === 'later' ? 2400 : 900);
          // …and measure only once nothing moves any more: lamps popping up, a train still rolling in
          let still = '';
          for (let k = 0; k < 24; k++) {
            const now = await page.evaluate(() => {
              // biome-ignore lint/suspicious/noExplicitAny: test hook
              const a = (globalThis as any).__stage?.audit?.();
              type L = { text: string; glyphPx: number; x: number };
              return ((a?.labels ?? []) as L[])
                .map((l) => `${l.text}:${Math.round(l.glyphPx / 2)}:${Math.round(l.x / 12)}`)
                .join('|');
            });
            // nothing at all is no still picture: the first scene is still being fetched
            if (now !== '' && now === still) break;
            still = now;
            await page.waitForTimeout(900);
          }
          const data = await page.evaluate((hudSel) => {
            // biome-ignore lint/suspicious/noExplicitAny: test hook
            const s = (globalThis as any).__stage;
            const a = s?.audit?.();
            const hud = [...document.querySelectorAll(hudSel)]
              .map((e) => {
                const r = e.getBoundingClientRect();
                return {
                  sel: e.getAttribute('data-testid') ?? e.className,
                  x: r.x,
                  y: r.y,
                  w: r.width,
                  h: r.height,
                };
              })
              .filter((r) => r.w > 0 && r.h > 0);
            return { ...a, hud, info: s?.info?.() };
          }, HUD);
          if (process.env.SHOTS)
            await page.screenshot({ path: `${process.env.SHOTS}/${stage}-${map}-${vp}-${moment}.png` });
          snaps.push({ moment, ...data });
        }
        writeFileSync(
          `${OUT}/${stage}-${map}-${vp}.json`,
          JSON.stringify({ stage, map, vp, viewport: VIEWPORTS[vp], errors: [...errors], snaps }),
        );
        await page.evaluate(() => {
          // biome-ignore lint/suspicious/noExplicitAny: test hook
          (globalThis as any).__store.getState().go('hub');
        });
        await page.waitForTimeout(600);
      }
    });
