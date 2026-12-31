/**
 * Scene audit (V2_PLAN 0.1): every stage × map × screen size, measured at the start of a round, after a solved
 * question and — V3 7.3 — with the help card of a wrong answer up. Writes one JSON per scene to reports/scene-audit/; `report.ts` turns them into
 * docs/V2_DEFECTS.md. Filters: STG=a,b  MAPS=0,1  VPS=phone,tablet,desktop,small,laptop  SHOTS=<dir> (screenshots).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { test } from '@playwright/test';
import { islandOf, PLAYABLE, type StageId } from '../../src/domain/stage/types';
import { startFresh, throughPlacement } from '../../tests/e2e/helpers';

const VIEWPORTS = {
  phone: { width: 390, height: 844 },
  tablet: { width: 820, height: 1180 },
  desktop: { width: 1440, height: 900 },
  /** A low, wide window (v4.1). */
  small: { width: 844, height: 390 },
  /** A 1366 × 768 laptop, less the browser's own bars (v4.1). */
  laptop: { width: 1366, height: 640 },
} as const;
type Vp = keyof typeof VIEWPORTS;
const STAGES = process.env.STG ? process.env.STG.split(',') : [...PLAYABLE];
const MAPS = (process.env.MAPS ?? '0,1,2,3,4').split(',').map(Number);
const VPS = (process.env.VPS ?? 'phone,tablet,desktop').split(',') as Vp[];
const OUT = process.env.AUDIT_OUT ?? 'reports/scene-audit';
const HUD =
  '[data-testid=goal], .hud-top > *, .hud-bottom > *, [data-testid=toggles], [data-testid=primary], .say-bubble, [data-testid=feedback], [data-testid=stuck], .help-corner';

/** Answer wrongly once: the solver's own actions, with one choice (or digit) swapped for another. */
const missOnce = (n: number) => {
  // biome-ignore lint/suspicious/noExplicitAny: test hook
  type Act = any;
  // biome-ignore lint/suspicious/noExplicitAny: test hook
  const st = (globalThis as any).__stage;
  if (!st?.info().acceptsInput) return;
  const rt = st.runtime;
  const send = rt.dispatch.bind(rt) as (a: Act) => void;
  if (rt.state.slimes) return; // a merge is never wrong, it only runs out of moves
  if (st.info().stage === 'shells' || rt.state.puzzle?.pearls) {
    send({ t: 'pearl', id: (n * 7 + (n >> 2)) % 4 });
    return;
  }
  const rec: Act[] = [];
  const own = Object.hasOwn(rt, 'dispatch');
  const old = rt.dispatch;
  rt.dispatch = (a: Act) => rec.push(a);
  st.solveOne();
  if (own) rt.dispatch = old;
  else delete rt.dispatch;
  const last = rec.at(-1);
  if (!last) return;
  const targets = st.targets() as number[];
  if (rec.length > 1 && n % 2 === 0 && (last.id === undefined || last.id === 399 || last.id === 599)) {
    send(last);
    return;
  }
  if (last.t === 'pick' && 'value' in last) {
    const b = [...document.querySelectorAll<HTMLElement>('.choice-btn')]
      .map((e) => Number(e.dataset.value))
      .filter((v) => v !== last.value);
    send({ ...last, value: b[n % b.length] });
    return;
  }
  const k = rec.findLastIndex((r) => r.id !== undefined || r.d !== undefined);
  if (k < 0) {
    rec.forEach(send);
    return;
  }
  if (rec[k].d !== undefined) rec[k] = { ...rec[k], d: (rec[k].d + 3) % 10 };
  else {
    const free = targets.filter((v) => v !== rec[k].id && !rec.some((r) => r.id === v));
    if (free.length === 0) {
      if (rec.length > 1) send(last);
      return;
    }
    rec[k] = { ...rec[k], id: free[n % free.length] };
  }
  rec.forEach(send);
};

mkdirSync(OUT, { recursive: true });
/** The number step to look at; `STEP=5` for the longest numbers (V3.1: they touched, and nothing measured it). */
const STEP = Number(process.env.STEP ?? 2);

for (const vp of VPS)
  for (const stage of STAGES)
    test(`audit ${stage} ${vp}`, async ({ page }) => {
      test.setTimeout(40 * 60_000);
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
          ([s, m, isl, step]) => {
            // biome-ignore lint/suspicious/noExplicitAny: test hook
            const st = (globalThis as any).__store.getState();
            const p = structuredClone(st.profile);
            p.settings.numberStep = step;
            if (step > 3) p.settings.term = '2-2';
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
          [stage, map, islandOf(stage as StageId), STEP] as const,
        );
        await page.getByTestId('go').click();
        const snaps = [];
        let tries = 0;
        // zombie, slime and card battle have no miss card; the first and last keep their help inside the sum card
        const moments: ('start' | 'later' | 'missed' | 'helped')[] = ['start', 'later'];
        if (!['zombie', 'slime', 'cardbattle'].includes(stage)) moments.push('missed');
        if (!['zombie', 'cardbattle'].includes(stage)) moments.push('helped');
        for (let moment = moments.shift(); moment; moment = moments.shift()) {
          if (moment === 'later')
            await page.evaluate(() => {
              // biome-ignore lint/suspicious/noExplicitAny: test hook
              const s = (globalThis as any).__stage;
              s?.solveOne();
            });
          if (moment === 'missed') {
            const cards = () => page.getByTestId('feedback').count();
            for (let k = 0; k < 60 && (await cards()) === 0; k++) {
              await page.evaluate(missOnce, k);
              await page.waitForTimeout(250);
            }
            if ((await cards()) === 0) continue;
          }
          if (moment === 'helped') {
            // two misses on one puzzle: the picture help comes by itself once the miss card is gone
            const helps = () => page.locator('.help-corner').count();
            for (let k = 0; k < 40 && (await helps()) === 0; k++) {
              if ((await page.getByTestId('feedback').count()) === 0) await page.evaluate(missOnce, k);
              await page.waitForTimeout(400);
            }
            if ((await helps()) === 0) continue;
          }
          // wait until the round takes input again (scene ready, no animation in flight)
          for (let k = 0; k < 80; k++) {
            if (moment === 'missed') {
              // the card stays a moment longer than the funny miss: measure as soon as the child can press again
              await page.waitForTimeout(60);
              const open = await page.evaluate(() => {
                // biome-ignore lint/suspicious/noExplicitAny: test hook
                const s = (globalThis as any).__stage;
                return !!s?.info().acceptsInput;
              });
              if (open) break;
              continue;
            }
            await page.waitForTimeout(400);
            const ok = await page.evaluate(() => {
              // biome-ignore lint/suspicious/noExplicitAny: test hook
              const s = (globalThis as any).__stage;
              return !!s && s.info().acceptsInput;
            });
            if (ok && k > 4) break;
          }
          // the scene's own roll-ins (a train arriving) run on frame time, slow in the software renderer
          if (moment === 'missed')
            // the card has drawn back into its corner: that is what the child chooses beside
            await page
              .waitForFunction(
                () => {
                  const c = document.querySelector('.feedback');
                  return !c || (c.matches('.feedback-rest') && c.getAnimations().length === 0);
                },
                undefined,
                { polling: 40, timeout: 3000 },
              )
              .catch(() => {});
          else await page.waitForTimeout(moment === 'later' ? 2400 : 900);
          // …and measure only once nothing moves any more: lamps popping up, a train still rolling in
          let still = '';
          for (let k = 0; k < (moment === 'missed' ? 0 : 24); k++) {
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
              .filter((e) => getComputedStyle(e).visibility !== 'hidden')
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
          const hasCard = (data.hud as { sel: string }[]).some((h) => h.sel === 'feedback');
          // the card left before it was measured (slow renderer): miss once more
          if (moment === 'missed' && !hasCard && ++tries < 5) {
            moments.unshift('missed');
            continue;
          }
          if (process.env.SHOTS)
            await page.screenshot({ path: `${process.env.SHOTS}/${stage}-${map}-${vp}-${moment}.png` });
          snaps.push({
            moment,
            card: hasCard || (data.hud as { sel: string }[]).some((h) => h.sel === 'auto-help'),
            ...data,
          });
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
