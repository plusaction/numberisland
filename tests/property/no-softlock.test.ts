import { describe, expect, it } from 'vitest';
import { createRng } from '../../src/domain/rng/rng';
import { type Any, MODULES, noise } from '../replay/stage-noise';

/**
 * [V2 1.1] No dead ends: from any state a child can reach by pressing things at random (any number step),
 * (a) a show that takes no input always hands control back within a bounded time, without any input, and
 * (b) from a state that takes input, the stage's own solution finishes the round — so a hint or a calm
 * correct move can always get the child out. Thousands of reachable states per stage.
 */
const SHOW_LIMIT = 3_000; // ticks (50 s at 60 Hz) — longer than any show
const FINISH_LIMIT = 150_000;

function idleUntilInput(m: Any, s: Any, from: number): { s: Any; tick: number } {
  let tick = from;
  const table = m.phases as Record<string, { input: boolean }>;
  while (s.phase !== 'done' && !table[s.phase]?.input && tick - from < SHOW_LIMIT)
    s = m.rules.step(s, { tick: ++tick, actions: [] });
  return { s, tick };
}

describe('[V2 1.1] no soft-locks', () => {
  for (const mod of MODULES) {
    it(`${mod.id}: every reachable state can still finish`, () => {
      const m = mod as Any;
      const table = m.phases as Record<string, { input: boolean }>;
      let checked = 0;
      for (let seed = 0; seed < 9; seed++) {
        const r = createRng(`softlock-${mod.id}-${seed}`);
        const step = ((seed % 3) + 1) as 1 | 2 | 3;
        let s = m.rules.init(`sl-${mod.id}-${seed}`, 'A2', { step, shift: 0 });
        let tick = 0;
        // a long noisy walk; every so often fork the state and prove it can finish
        for (let k = 0; k < 2_500 && s.phase !== 'done'; k++) {
          const acts = table[s.phase]?.input && r.chance(0.7) ? (noise[mod.id] as Any)(s, r, m) : [];
          s = m.rules.step(s, { tick: ++tick, actions: acts });
          if (k % 25 !== 0) continue;
          checked++;
          // (a) a show ends on its own
          const idle = idleUntilInput(m, s, tick);
          expect(
            idle.s.phase === 'done' || table[idle.s.phase]?.input,
            `${mod.id} seed ${seed}: stuck in "${idle.s.phase}" with no input`,
          ).toBe(true);
          // (b) the solution finishes from here
          let f = idle.s;
          let t = idle.tick;
          while (f.phase !== 'done' && t - idle.tick < FINISH_LIMIT) {
            const acts2 = table[f.phase]?.input ? m.solution(f) : [];
            f = m.rules.step(f, { tick: ++t, actions: acts2 });
          }
          expect(f.phase, `${mod.id} seed ${seed} step ${step}: cannot finish from "${s.phase}"`).toBe(
            'done',
          );
        }
      }
      expect(checked).toBeGreaterThan(200);
    }, 120_000);
  }
});
