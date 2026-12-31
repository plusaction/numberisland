import { expect, type Page, test } from '@playwright/test';
import { collectErrors, startFresh, throughPlacement, url } from './helpers';

/**
 * Functional stage tests run on the lightest tier: in this GPU-less CI every pixel is rasterised on the CPU,
 * so the PBR/post tiers would turn the latency guard into a measure of SwiftShader speed. Visual quality per
 * tier is checked separately (`pnpm shots`), real-device latency/FPS by `pnpm bench` (HUMAN).
 */
const STAGE_PATH = '/?tier=low';
const FIRST_ISLAND = new Set<string>([
  'fishing',
  'bomb',
  'slime',
  'escape',
  'cardbattle',
  'pizza',
  'race',
  'zombie',
]);

/** Median requestAnimationFrame interval over ~1.5 s on this machine. */
function frameInterval(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((done) => {
        const gaps: number[] = [];
        let last = performance.now();
        const t0 = last;
        const tick = (now: number) => {
          gaps.push(now - last);
          last = now;
          if (now - t0 < 1500) requestAnimationFrame(tick);
          else done(gaps.sort((x, y) => x - y)[Math.floor(gaps.length / 2)] ?? 0);
        };
        requestAnimationFrame(tick);
      }),
  );
}

for (const stage of [
  'fishing',
  'bomb',
  'slime',
  'escape',
  'cardbattle',
  'pizza',
  'race',
  'zombie',
  'frog',
  'scale',
  'fruit',
  'bubble',
  'train',
  'bee',
  'castle',
  'rocket',
  'elevator',
  'coins',
  'kangaroo',
  'parcel',
  'octopus',
  'shells',
  'shoal',
  'submarine',
] as const) {
  test(`[A1:${stage}] [G2:${stage}] round → result with stars, new thing, next goal`, async ({
    page,
  }, info) => {
    test.setTimeout(300_000);
    const errors = await collectErrors(page);
    await startFresh(page, url(info, STAGE_PATH));
    await throughPlacement(page);
    await page.evaluate((s) => {
      const st = (
        globalThis as { __store?: { getState(): { select(s: string): void; go(s: string): void } } }
      ).__store?.getState();
      st?.select(s);
      st?.go('intro');
    }, stage);
    await page.getByTestId('go').click();
    // the stage's own code chunk is fetched on demand: CPU-rendered CI needs more than the default 5 s here
    await expect(page.getByTestId('stage')).toHaveAttribute('data-stage', stage, { timeout: 30_000 });
    // tutorial: wordless ghost hand, skippable (P4, SPEC §11)
    await expect(page.getByTestId('tutorial')).toBeVisible({ timeout: 30_000 });
    // skip it; on a slow software-GL run the two demo loops may already have ended by the time the click lands
    await page
      .getByTestId('skip-tutorial')
      .click({ timeout: 20_000 })
      .catch(() => {});
    await expect(page.getByTestId('tutorial')).toHaveCount(0, { timeout: 60_000 });
    // hint ladder opens on demand
    await page.getByTestId('hint').click();
    await expect(page.getByTestId('hint-panel')).toHaveAttribute('data-level', '1');
    await page.getByText('알았어!').click();
    // this stage's own frame interval while it is played (a full-screen room costs more per CPU-rendered frame
    // than the result screen does)
    const stageFrame = await frameInterval(page);
    let wound = false;
    for (let k = 0; k < 150; k++) {
      if (await page.getByTestId('result').isVisible()) break;
      // like a child: act only when the stage takes input — taps during a catch/miss animation are ignored
      // by the rules and would only time a CPU-rendered transition frame in the latency sample
      // escape: also wait one more look after a room-entry cut (its last frames are heavy CPU-rendered
      // frames here; a child would not tap in that instant either)
      await page.evaluate(
        (settle) => {
          const g = globalThis as {
            __stage?: { solveOne(): void; runtime: { state: { phase: string } } };
            __wasReady?: boolean;
          };
          const ready =
            !!g.__stage &&
            ['play', 'hook', 'pack', 'pick', 'part', 'last'].includes(g.__stage.runtime.state.phase);
          if (ready && (!settle || g.__wasReady)) g.__stage?.solveOne();
          g.__wasReady = ready;
        },
        stage === 'escape' || stage === 'pizza',
      );
      await page.waitForTimeout(900);
      // fishing: wind one hooked fish with the real "감아요!" key, like a child (the solver winds the rest;
      // checking every loop would skew the latency sample below, which times the solver's dispatches)
      if (stage === 'fishing' && !wound && (await page.getByTestId('primary').isVisible())) {
        await page.getByTestId('primary').click({ force: true });
        wound = true;
      }
    }
    await expect(page.getByTestId('result')).toBeVisible({ timeout: 60_000 });
    if (stage === 'fishing') expect(wound).toBe(true);
    await expect(page.getByTestId('result-stars')).toHaveAttribute('data-stars', /[1-3]/);
    await expect(page.getByTestId('new-thing')).toBeVisible();
    await expect(page.getByTestId('new-thing')).not.toBeEmpty();
    await expect(page.getByTestId('next-goal')).toBeVisible();
    await expect(page.getByTestId('next-goal')).not.toBeEmpty();
    // the first finished round of a first-island stage meets its first monster-dex guest; the other islands'
    // guests come after three rounds (V3.1 4.3)
    const guests = FIRST_ISLAND.has(stage) ? 1 : 0;
    await expect(page.getByTestId('new-dex')).toHaveCount(guests);
    // A5: the egg opens by itself, a next goal is named, and the day's first round promises tomorrow's map
    await expect(page.locator('[data-testid=new-dex][data-open]')).toHaveCount(guests, { timeout: 20_000 });
    await expect(page.getByTestId('new-gift')).toContainText('내일');
    // the first keyring comes with the eighth trophy (V3.1 4.3)
    const trophies = await page.evaluate(
      () =>
        (
          globalThis as unknown as {
            __store: { getState(): { profile: { trophies: { total: number } } } };
          }
        ).__store.getState().profile.trophies.total,
    );
    await expect(page.getByTestId('new-keyrings')).toHaveCount(trophies >= 8 ? 1 : 0);
    // the number tree: every skill that grew a leaf, a blossom or a fruit in this round is told (V3 3.3)
    const grew = await page.evaluate(
      () =>
        (
          globalThis as unknown as {
            __store: { getState(): { lastOutcome?: { newGrowth: unknown[] } } };
          }
        ).__store.getState().lastOutcome?.newGrowth.length ?? 0,
    );
    if (grew > 0) await expect(page.getByTestId('new-growth')).toHaveAttribute('data-n', String(grew));
    await page.waitForTimeout(2500); // let the star animation finish before the screenshot
    const lat = await page.evaluate(() => {
      const rt = (globalThis as { __stage?: { runtime: { latencyTicks: number[]; latencyMs: number[] } } })
        .__stage?.runtime;
      return { ticks: rt?.latencyTicks ?? [], ms: rt?.latencyMs ?? [] };
    });
    // escape rounds are 4 rooms (one solve each), the others 8 puzzles
    expect(lat.ms.length).toBeGreaterThan(
      stage === 'escape' || stage === 'cardbattle' || stage === 'pizza' ? 2 : 5,
    );
    // every input is consumed by the very next simulation step
    expect(Math.max(...lat.ticks)).toBeLessThanOrEqual(2);
    // wall clock from input to the scene sync that plays its sound/animation, measured on this machine.
    // CPU-only SwiftShader frames are slow, so the ≤100 ms target itself is checked on real GPUs (pnpm bench);
    // here we only guard the input path itself. Samples here are bimodal: an input either lands before the
    // next frame (a few ms) or waits behind a multi-hundred-ms CPU-rendered frame (an effect, a scene cut), and
    // which one the median falls on changes run to run (D31). So the guard uses the lower quartile: when the
    // renderer is not in the way, the input must show on the next frame.
    const sorted = lat.ms.slice().sort((x, y) => x - y);
    const median = sorted[Math.floor(sorted.length / 2)] as number;
    const p25 = sorted[Math.floor(sorted.length / 4)] as number;
    console.info(
      `[latency:${stage}] p25 ${p25.toFixed(0)} ms, median ${median.toFixed(0)} ms, max ${(sorted[sorted.length - 1] as number).toFixed(0)} ms`,
    );
    // the sync that shows an input runs on the next rendered frame: compare with this machine's own frame
    // interval (CPU-rendered frames here take hundreds of ms; real devices are measured by pnpm bench)
    const frame = Math.max(stageFrame, await frameInterval(page));
    console.info(
      `[latency:${stage}] frame interval median ${frame.toFixed(0)} ms (in play ${stageFrame.toFixed(0)})`,
    );
    expect(p25).toBeLessThanOrEqual(Math.max(300, frame * 1.5));
    // G2: input → the sync that shows it, within 100 ms at the median in every game (measured 2–31 ms here)
    expect(median).toBeLessThanOrEqual(100);
    await page.screenshot({ path: `docs/review/m4/e2e-${stage}-result-${info.project.name}.png` });
    // the round was saved: back on the island the stage shows its stars
    await page.getByTestId('to-hub').click();
    await expect(page.getByTestId('hub')).toBeVisible();
    expect(
      errors.filter((e) => !/Device Lost|Instance|popErrorScope|\[render\]|experimental/.test(e)),
    ).toEqual([]);
  });
}

test('[G7] exit is always available mid-round (P10)', async ({ page }, info) => {
  await startFresh(page, url(info, STAGE_PATH));
  await throughPlacement(page);
  await page.getByTestId('start').click();
  await page.getByTestId('go').click();
  await page.getByTestId('skip-tutorial').click();
  await page.getByTestId('exit').click();
  await expect(page.getByTestId('hub')).toBeVisible();
});

test('[G7] tutorial plays to the end by itself and unlocks input (no skip)', async ({ page }, info) => {
  test.setTimeout(180_000);
  await startFresh(page, url(info, STAGE_PATH));
  await throughPlacement(page);
  await page.getByTestId('start').click();
  await page.getByTestId('go').click();
  await expect(page.getByTestId('tutorial')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('tutorial')).toHaveCount(0, { timeout: 60_000 });
  const locked = await page.evaluate(
    () => (globalThis as { __stage?: { runtime: { locked: boolean } } }).__stage?.runtime.locked,
  );
  expect(locked).toBe(false);
});

test('[G7] keyboard H opens the hint panel; Escape closes it, then leaves the stage', async ({
  page,
}, info) => {
  await startFresh(page, url(info, STAGE_PATH));
  await throughPlacement(page);
  await page.getByTestId('start').click();
  await page.getByTestId('go').click();
  await page.getByTestId('skip-tutorial').click();
  // keys count once the demo has let go of the stage and its picture is up (until then the clock stands still)
  await page.waitForFunction(
    () => {
      const g = globalThis as {
        __stage?: { runtime: { locked: boolean }; info(): { acceptsInput: boolean } };
        __world?: { ready: boolean };
      };
      return !!g.__stage && !g.__stage.runtime.locked && g.__stage.info().acceptsInput && !!g.__world?.ready;
    },
    null,
    { timeout: 60_000 },
  );
  await page.locator('body').press('KeyH');
  // the first frames of a stage are slow in this CPU-only browser; the key is handled on the next frame
  await expect(page.getByTestId('hint-panel')).toBeVisible({ timeout: 15_000 });
  await page.locator('body').press('Escape');
  await expect(page.getByTestId('hint-panel')).toHaveCount(0);
  await page.locator('body').press('Escape');
  await expect(page.getByTestId('hub')).toBeVisible();
});

test('[E4] after hint 4 the new-numbers retry updates the goal shown to the child', async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  await startFresh(page, url(info, STAGE_PATH));
  await throughPlacement(page);
  await page.getByTestId('start').click(); // fishing is the default selection
  await page.getByTestId('go').click();
  await page.getByTestId('skip-tutorial').click();
  await page.getByTestId('hint').click();
  for (let i = 0; i < 3; i++) await page.getByTestId('hint-more').click();
  await expect(page.getByTestId('hint-panel')).toHaveAttribute('data-level', '4');
  const before = await page.getByTestId('goal').innerText();
  await page.getByText('알았어!').click();
  await expect(page.getByTestId('goal')).not.toHaveText(before);
  const target = await page.evaluate(
    () =>
      (globalThis as { __stage?: { runtime: { state: { puzzle: { target: number } } } } }).__stage?.runtime
        .state.puzzle.target,
  );
  await expect(page.getByTestId('goal')).toContainText(String(target));
});

test("[G7] tapping a wire's number badge selects that wire; undo puts it back", async ({ page }, info) => {
  test.setTimeout(240_000);
  await startFresh(page, url(info, STAGE_PATH));
  await throughPlacement(page);
  await page.evaluate(() => {
    const st = (
      globalThis as { __store?: { getState(): { select(s: string): void; go(s: string): void } } }
    ).__store?.getState();
    st?.select('bomb');
    st?.go('intro');
  });
  await page.getByTestId('go').click();
  await expect(page.getByTestId('stage')).toHaveAttribute('data-stage', 'bomb');
  const skip = page.getByTestId('skip-tutorial');
  if (await skip.isVisible().catch(() => false)) await skip.click();
  await page.waitForTimeout(1200);
  type Rt = {
    state: { cut: number[]; puzzle: { wires: { id: number }[] } };
    screenPos(id: number): { x: number; y: number } | null;
  };
  const ids = await page.evaluate(() =>
    (globalThis as unknown as { __stage: { runtime: Rt } }).__stage.runtime.state.puzzle.wires.map(
      (w) => w.id,
    ),
  );
  const box = await page.getByTestId('world-canvas').boundingBox();
  if (!box) throw new Error('no canvas');
  for (const id of ids) {
    const p = await page.evaluate(
      (i) => (globalThis as unknown as { __stage: { runtime: Rt } }).__stage.runtime.screenPos(i),
      id,
    );
    if (!p) throw new Error('no screen pos');
    await page.mouse.click(box.x + ((p.x + 1) / 2) * box.width, box.y + ((1 - p.y) / 2) * box.height);
    await expect
      .poll(() =>
        page.evaluate(
          () => (globalThis as unknown as { __stage: { runtime: Rt } }).__stage.runtime.state.cut,
        ),
      )
      .toEqual([id]);
    await page.getByTestId('undo').click();
    await expect
      .poll(() =>
        page.evaluate(
          () => (globalThis as unknown as { __stage: { runtime: Rt } }).__stage.runtime.state.cut,
        ),
      )
      .toEqual([]);
  }
});

test('[fishing] tapping a fish puts its number into the goal sentence (user report)', async ({
  page,
}, info) => {
  test.setTimeout(300_000);
  await startFresh(page, url(info, STAGE_PATH));
  await throughPlacement(page);
  await page.evaluate(() => {
    const st = (
      globalThis as { __store?: { getState(): { select(s: string): void; go(s: string): void } } }
    ).__store?.getState();
    st?.select('fishing');
    st?.go('intro');
  });
  await page.getByTestId('go').click();
  await page
    .getByTestId('skip-tutorial')
    .click({ timeout: 20_000 })
    .catch(() => {});
  type Rt = {
    __stage: {
      info(): { acceptsInput: boolean };
      runtime: {
        state: { puzzle: { mode: string; fish: { id: number; value: number; caught?: boolean }[] } };
        screenPos(id: number): { x: number; y: number };
      };
    };
  };
  await page.waitForFunction(() => (globalThis as unknown as Rt).__stage?.info().acceptsInput, null, {
    timeout: 120_000,
  });
  // the fish are on screen (on a busy machine the first frame can come after the rules are ready)
  await page.waitForFunction(() => {
    const rt = (globalThis as unknown as Rt).__stage.runtime;
    return rt.state.puzzle.fish.every((f) => f.caught || rt.screenPos(f.id));
  });
  const t = await page.evaluate(() => {
    const st = (globalThis as unknown as Rt).__stage;
    const state = st.runtime.state as unknown as {
      puzzle: { mode: string; fish: { id: number; value: number; caught?: boolean }[] };
      core: { asked: { question: { answer: number } } };
    };
    // a □ puzzle judges a single tap at once (a wrong one splashes back to □): tap its right fish there
    const free = state.puzzle.fish.filter((x) => !x.caught);
    const f = (
      state.puzzle.mode === 'missing'
        ? free.find((x) => x.value === state.core.asked.question.answer)
        : free[0]
    ) as { id: number; value: number };
    const p = st.runtime.screenPos(f.id);
    return { value: f.value, x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight };
  });
  const same = page.getByTestId('goal').locator('.gt-num', { hasText: new RegExp(`^${t.value}$`) });
  const before = await same.count();
  await page.mouse.click(t.x, t.y);
  // one more box now shows that number (the ? / □ it filled), and it is visible once it has landed
  await expect.poll(() => same.count(), { timeout: 10_000 }).toBeGreaterThan(before);
  await expect(same.last()).toBeVisible({ timeout: 3_000 });
});

test('[V2 1.3] closing the tab mid-round keeps the gems earned so far (P2)', async ({ page }, info) => {
  test.setTimeout(240_000);
  await startFresh(page, url(info, '/'));
  await throughPlacement(page);
  const coins = () =>
    page.evaluate(
      () =>
        (
          globalThis as unknown as { __store: { getState(): { profile: { economy: { coins: number } } } } }
        ).__store.getState().profile.economy.coins,
    );
  const before = await coins();
  await page.evaluate(() => {
    // biome-ignore lint/suspicious/noExplicitAny: test hook
    const st = (globalThis as any).__store.getState();
    const p = structuredClone(st.profile);
    p.tutorialSeen.bubble = true;
    p.settings.allIslands = true;
    st.setProfile(p);
    st.sail(2);
    st.select('bubble');
    st.go('intro');
  });
  await page.getByTestId('go').click();
  await expect(page.getByTestId('stage')).toHaveAttribute('data-stage', 'bubble', { timeout: 30_000 });
  // two right answers, then the page is hidden (tab closed / phone locked) and reloaded
  for (let k = 0; k < 2; k++) {
    await expect
      .poll(
        () =>
          page.evaluate(
            () =>
              (globalThis as unknown as { __stage: { info(): { acceptsInput: boolean } } }).__stage.info()
                .acceptsInput,
          ),
        { timeout: 30_000 },
      )
      .toBe(true);
    await page.evaluate(() =>
      (globalThis as unknown as { __stage: { solveOne(): void } }).__stage.solveOne(),
    );
  }
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (globalThis as unknown as { __stage: { runtime: { state: { core: { coins: number } } } } }).__stage
            .runtime.state.core.coins,
      ),
    )
    .toBeGreaterThan(0);
  const earned = await page.evaluate(
    () =>
      (globalThis as unknown as { __stage: { runtime: { state: { core: { coins: number } } } } }).__stage
        .runtime.state.core.coins,
  );
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(coins).toBe(before + earned);
  // wait for the save to reach IndexedDB, then reload
  await page.waitForTimeout(1500);
  await page.reload();
  await expect(page.getByTestId('hub')).toBeVisible({ timeout: 30_000 });
  expect(await coins()).toBe(before + earned);
});
