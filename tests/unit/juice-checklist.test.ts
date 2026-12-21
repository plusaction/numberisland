import { existsSync, readFileSync } from 'node:fs';

/** A stage scene's source: scene.ts plus the lane it stages (V3 2.2 split a lane out for 🤝 둘이 동시에). */
const sceneSource = (id: string) =>
  ['scene.ts', 'lane.ts']
    .map((f) => `src/stages/${id}/${f}`)
    .filter((f) => existsSync(f))
    .map((f) => readFileSync(f, 'utf8'))
    .join('\n');

import { describe, expect, it } from 'vitest';
import { STAGE_IDS } from '../../src/domain/stage/types';
import { celebrationSize } from '../../src/stages/_shared/fx';

/**
 * F3 checklist per stage (static evidence: each scene wires the juice primitives; behaviour of the
 * primitives themselves is unit-tested in engine.test.ts and juice-kit.test.ts). Visual quality is judged
 * by art review. V3 0.3: all 20 stages — the shared `juiceKit` counts for hit-stop and a reduced-motion
 * gated shake, its `squash` heroes (or the stage's own spring / hand-made wobble) for squash & stretch.
 */
const usesKit = (src: string) => /juiceKit\(/.test(src) && /juice\.step\(/.test(src);
const CHECKS: [string, (src: string) => boolean][] = [
  [
    'squash & stretch',
    (src) =>
      // V3 V3: a spring alone is no evidence — it must drive a volume-keeping squash (squashScale), the kit's
      // squash heroes, or a hand-made squash where x/z shrink as y grows (or the bubble's own wobble)
      /squashScale\(/.test(src) ||
      /scale\.set\(\s*1 - (\w+) \* [\d.]+,\s*[\d.]+ \+ \1 \* [\d.]+,\s*[\d.]+ - \1 \* [\d.]+\)/.test(src) ||
      (usesKit(src) && /juiceKit\([^)]*squash: \[/.test(src)) ||
      /scale\.set\([^;]*\(1 \+ wob/.test(src),
  ],
  ['hit-stop', (src) => /hitStop\.trigger\(/.test(src) || (usesKit(src) && !/auto: false/.test(src))],
  ['particles', (src) => /particles\.emit\(/.test(src) || /celebrate\(/.test(src)],
  ['streak-escalating celebration', (src) => /celebrate\(/.test(src)],
  [
    'camera shake gated by reduced motion',
    (src) => /new Shake\(!(ctx\.reducedMotion|reduced)/.test(src) || usesKit(src),
  ],
  [
    'funny failure sound',
    (src) => /audio\.play\('(wrong\.(boing|duck|pfft)|boom|race\.slip|zombie\.nope|slime\.split)'/.test(src),
  ],
];

for (const stage of STAGE_IDS) {
  describe(`[F3:${stage}] 모션·주스 체크리스트`, () => {
    const src = sceneSource(stage);
    for (const [name, ok] of CHECKS) it(name, () => expect(ok(src)).toBe(true));
  });
}

describe('celebration escalates with the streak', () => {
  it('more particles for longer streaks, capped', () => {
    const sizes = [1, 2, 3, 4, 9].map((s) => celebrationSize(s).confetti);
    expect(sizes[1]).toBeGreaterThan(sizes[0] as number);
    expect(sizes[2]).toBeGreaterThan(sizes[1] as number);
    expect(sizes[4]).toBe(sizes[3]);
    expect(celebrationSize(3).big).toBe(true);
  });
});
