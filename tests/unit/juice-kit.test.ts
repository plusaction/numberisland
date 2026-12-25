import { Object3D, PerspectiveCamera } from 'three';
import type { Camera } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { juiceKit } from '../../src/stages/_shared/juice-kit';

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
