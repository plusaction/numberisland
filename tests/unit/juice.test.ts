import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STAGE_IDS } from '../../src/domain/stage/types';

/** V2 R6: every stage answers a right / wrong try with motion (hit-stop, shake or springs), not only colour. */
describe('[F4] 손맛 — 16놀이 전부', () => {
  for (const id of STAGE_IDS) {
    it(`${id} scene uses hit-stop / shake / springs`, () => {
      const src = readFileSync(`src/stages/${id}/scene.ts`, 'utf8');
      const own = /\bnew (HitStop|Shake|Spring)\(/.test(src);
      const kit = /juiceKit\(/.test(src) && /juice\.step\(/.test(src);
      expect(own || kit).toBe(true);
    });
    it(`${id}: a wrong try is funny, not a buzzer (a comic sound in the scene, V2 5.2)`, () => {
      const src = readFileSync(`src/stages/${id}/scene.ts`, 'utf8');
      expect(
        /audio\.play\('(wrong\.(boing|duck|pfft)|boom|race\.slip|zombie\.nope|slime\.split)'/.test(src),
      ).toBe(true);
    });
  }
});
