import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STAGE_IDS } from '../../src/domain/stage/types';

/** V2 R6: every stage answers a right / wrong try with motion (hit-stop, shake or springs), not only colour. */
describe('[F3] 손맛 — 20놀이 전부', () => {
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

/** SPEC §14 photosensitivity: a scene that flickers a light asks the FlashGuard (≤ 3 bright flashes a second). */
describe('[S2] 번쩍임 보호', () => {
  for (const id of STAGE_IDS)
    it(`${id}: any flicker goes through FlashGuard`, () => {
      const src = readFileSync(`src/stages/${id}/scene.ts`, 'utf8');
      // a light whose brightness flickers (flame sizes that wobble are not flashes)
      if (/intensity\s*=[^;\n]*flick/.test(src)) expect(src).toMatch(/flashGuard\.allow\(/);
    });
});
