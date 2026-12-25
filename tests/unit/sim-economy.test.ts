import { describe, expect, it } from 'vitest';
import { checkTargets, simulate } from '../../tools/sim-economy';

/** QUALITY96 P2 / SPEC §12.1 (V2 R5, D81): 7·30·60 days of 15-minute play at 70 % and 85 %. */
describe('[P2] 경제 시뮬', () => {
  it('every 7/30/60-day number is inside its design range, and nothing ever goes down', () => {
    const runs = { 0.7: simulate(60, 0.7), 0.85: simulate(60, 0.85) };
    const bad = checkTargets(runs).filter((c) => !c.ok);
    expect(bad).toEqual([]);
    for (const snaps of Object.values(runs)) {
      for (let i = 1; i < snaps.length; i++) {
        const [a, b] = [snaps[i - 1], snaps[i]];
        if (!a || !b) continue;
        for (const k of [
          'coins',
          'decor',
          'toys',
          'dex',
          'keyrings',
          'badges',
          'maps',
          'rank',
          'friend',
        ] as const)
          expect(b[k], `${k} day ${b.day}`).toBeGreaterThanOrEqual(a[k]);
      }
    }
  }, 60_000);
});
