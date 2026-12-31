import { Object3D, PerspectiveCamera } from 'three';
import type { Camera } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { juiceKit, viewLean } from '../../src/stages/_shared/juice-kit';

const counted = (correct: number, wrong: number) => ({ core: { correct, wrong } });
const ctx = (reducedMotion = false) => ({ reducedMotion, shakeIntensity: 1 });

function run(kit: ReturnType<typeof juiceKit>, frames: number, state = counted(0, 0)) {
  for (let i = 0; i < frames; i++) kit.step(state, state, 1 / 60);
}

describe('[F3] 공용 손맛 — 주인공 장난감이 통 튀고 찌그러짐 (V3 0.3)', () => {
  it('a right answer stretches the hero up, then it settles back to its own size', () => {
    const hero = new Object3D();
    hero.scale.set(1.45, 1.45, 1.45);
    const kit = juiceKit(ctx(), new PerspectiveCamera() as unknown as Camera, { squash: [hero] });
    kit.step(counted(0, 0), null, 1 / 60);
    kit.step(counted(1, 0), counted(0, 0), 1 / 60);
    let peak = 0;
    for (let i = 0; i < 20; i++) {
      kit.step(counted(1, 0), counted(1, 0), 1 / 60);
      peak = Math.max(peak, hero.scale.y);
    }
    expect(peak).toBeGreaterThan(1.45 * 1.02);
    run(kit, 240, counted(1, 0));
    expect(hero.scale.y).toBeCloseTo(1.45, 3);
    expect(hero.scale.x).toBeCloseTo(1.45, 3);
  });

  it('a wrong answer squashes it flat (volume kept: wider while lower)', () => {
    const hero = new Object3D();
    const kit = juiceKit(ctx(), new PerspectiveCamera() as unknown as Camera, { squash: [hero] });
    kit.step(counted(0, 0), null, 1 / 60);
    kit.step(counted(0, 1), counted(0, 0), 1 / 60);
    let low = 1;
    let wideAtLow = 1;
    for (let i = 0; i < 20; i++) {
      kit.step(counted(0, 1), counted(0, 1), 1 / 60);
      if (hero.scale.y < low) {
        low = hero.scale.y;
        wideAtLow = hero.scale.x;
      }
    }
    expect(low).toBeLessThan(0.97);
    expect(wideAtLow).toBeGreaterThan(1);
    expect(low * wideAtLow * wideAtLow).toBeCloseTo(1, 2);
  });

  it('reduced motion: heroes never move and the camera never shakes', () => {
    const hero = new Object3D();
    const cam = new PerspectiveCamera();
    cam.position.set(0, 5, 9);
    const kit = juiceKit(ctx(true), cam as unknown as Camera, { squash: [hero] });
    kit.step(counted(0, 0), null, 1 / 60);
    kit.step(counted(1, 1), counted(0, 0), 1 / 60);
    for (let i = 0; i < 30; i++) {
      kit.step(counted(1, 1), counted(1, 1), 1 / 60);
      expect(hero.scale.y).toBe(1);
      expect(cam.position.x).toBe(0);
      expect(cam.position.y).toBe(5);
    }
  });

  it('auto off: the counters do nothing, the stage times wobble() itself', () => {
    const cam = new PerspectiveCamera();
    const kit = juiceKit(ctx(), cam as unknown as Camera, { auto: false });
    kit.step(counted(0, 0), null, 1 / 60);
    kit.step(counted(0, 1), counted(0, 0), 1 / 60);
    run(kit, 5, counted(0, 1));
    expect(cam.position.x).toBe(0);
    kit.wobble();
    let moved = 0;
    for (let i = 0; i < 10; i++) {
      kit.step(counted(0, 1), counted(0, 1), 1 / 60);
      moved = Math.max(moved, Math.abs(cam.position.x) + Math.abs(cam.position.y));
    }
    expect(moved).toBeGreaterThan(0);
  });
});

describe('[E] the view leans in on a right answer, in every game (v4.1)', () => {
  const lean = (calm: boolean, right: number, wrong: number, streak = 1) => {
    const cam = new PerspectiveCamera();
    cam.zoom = 0.8; // a narrow screen's own zoom
    const step = viewLean(ctx(calm) as never, cam as never);
    const now = { core: { correct: right, wrong, streak } };
    step(now, counted(0, 0), 1 / 60);
    let low = 1;
    let high = 0;
    for (let i = 0; i < 240; i++) {
      step(now, now, 1 / 60);
      low = Math.min(low, cam.zoom / 0.8);
      high = Math.max(high, cam.zoom / 0.8);
    }
    return { low, high, end: cam.zoom / 0.8 };
  };

  it('in by one to four percent, more in a streak, back on a wrong one, and ends exactly where it was', () => {
    const one = lean(false, 1, 0);
    expect(one.high).toBeGreaterThan(1.008);
    const four = lean(false, 1, 0, 4);
    expect(four.high).toBeGreaterThan(one.high);
    expect(four.high).toBeLessThan(1.04);
    expect(lean(false, 0, 1).low).toBeLessThan(0.995);
    for (const l of [one, four]) expect(l.end).toBeCloseTo(1, 6);
  });

  it('stays still with reduced motion', () => {
    expect(lean(true, 1, 0)).toEqual({ low: 1, high: 1, end: 1 });
  });
});
