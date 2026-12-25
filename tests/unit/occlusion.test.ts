import { describe, expect, it } from 'vitest';
import { blockWeight, nearEye, sightBlock } from '../../src/engine/fx/occlusion';
import { CLOUD_R } from '../../src/scenes/island/lands/rainbow';

const eye = { x: 0, y: 8, z: 13 };
const portal = { x: 0, y: 1, z: 4.7 };

describe('[D68] sight-line fade: floating decor never blocks the view', () => {
  it('a balloon right on the line between camera and portal blocks fully', () => {
    const mid = { x: 0, y: 4.5, z: 8.85 };
    expect(sightBlock(eye, portal, mid, 1)).toBe(1);
  });
  it('off to the side, behind the camera or beyond the portal it does not block', () => {
    expect(sightBlock(eye, portal, { x: 3, y: 4.5, z: 8.85 }, 1)).toBe(0);
    expect(sightBlock(eye, portal, { x: 0, y: 9, z: 15 }, 1)).toBe(0);
    expect(sightBlock(eye, portal, { x: 0, y: 0, z: 2 }, 1)).toBe(0);
  });
  it('eases between in-the-way and clear (no pop)', () => {
    const w = sightBlock(eye, portal, { x: 1.3, y: 4.5, z: 8.85 }, 1);
    expect(w).toBeGreaterThan(0);
    expect(w).toBeLessThan(1);
  });
  it('anything right in front of the lens fades', () => {
    expect(nearEye(eye, { x: 0, y: 8, z: 12 }, 3.5)).toBe(1);
    expect(nearEye(eye, { x: 0, y: 8, z: 5 }, 3.5)).toBe(0);
  });
  it('the far cloud banks can never come between any hub camera and any portal', () => {
    // every camera spot on the hub orbit (r ≤ 13) × every portal (r 4.7) × every cloud spot (r ≥ CLOUD_R)
    for (let ca = 0; ca < 360; ca += 15) {
      const c = (ca * Math.PI) / 180;
      const cam = { x: Math.cos(c) * 13, y: 8.2, z: Math.sin(c) * 13 };
      for (let pa = 0; pa < 360; pa += 45) {
        const p = (pa * Math.PI) / 180;
        const tg = { x: Math.cos(p) * 4.7, y: 1.2, z: Math.sin(p) * 4.7 };
        for (let ka = 0; ka < 360; ka += 10) {
          const k = (ka * Math.PI) / 180;
          for (const y of [4, 7]) {
            const cloud = { x: Math.cos(k) * CLOUD_R, y, z: Math.sin(k) * CLOUD_R };
            expect(blockWeight(cam, [tg, { x: 0, y: 2.2, z: 0 }], cloud, 8, 3.5)).toBe(0);
          }
        }
      }
    }
  });
});
