import { Object3D, PerspectiveCamera, Vector3 } from 'three';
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
    cam.updateProjectionMatrix();
    const wide = cam.projectionMatrix.elements[0];
    const view = viewLean(ctx(calm) as never, cam as never);
    const now = { core: { correct: right, wrong, streak } };
    const sizes: number[] = [];
    for (let i = 0; i < 240; i++) {
      view.rest();
      // whoever measures by the camera in between (seven games fit theirs to it) never sees the lean
      expect(cam.projectionMatrix.elements[0]).toBe(wide);
      expect(cam.zoom).toBe(0.8);
      view.lean(now, i ? now : counted(0, 0), 1 / 60);
      sizes.push(cam.projectionMatrix.elements[0] / wide);
      if (i === 5 && !calm) {
        // a press is aimed with the picture that is shown
        const p = new Vector3(0.4, 0.3, 0.5).unproject(cam).project(cam);
        expect(p.x).toBeCloseTo(0.4, 5);
        expect(p.y).toBeCloseTo(0.3, 5);
      }
    }
    return { low: Math.min(...sizes), high: Math.max(...sizes), end: sizes.at(-1) as number };
  };

  it('leaving a game in the middle of it leaves nothing behind', () => {
    const cam = new PerspectiveCamera();
    const wide = cam.projectionMatrix.elements[0];
    for (let game = 0; game < 6; game++) {
      const view = viewLean(ctx() as never, cam as never);
      view.lean({ core: { correct: 1, wrong: 0, streak: 4 } } as never, counted(0, 0), 1 / 60);
      for (let i = 0; i < 6; i++) view.lean(counted(1, 0), counted(1, 0), 1 / 60);
      view.rest();
    }
    expect(cam.zoom).toBe(1);
    expect(cam.projectionMatrix.elements[0]).toBe(wide);
  });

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
