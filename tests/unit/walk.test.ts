/** Walking the monster friend (v4.0): it goes where it is sent, slides round things and never walks through them. */
import { describe, expect, it } from 'vitest';
import { createRng } from '../../src/domain/rng/rng';
import type { Action } from '../../src/infra/input/actions';
import { type Ground, girth, isFree, type Obstacle, openSpot } from '../../src/scenes/island/paths';
import {
  besideSpot,
  glide,
  glideAt,
  JUMP,
  keyWay,
  onGround,
  standAt,
  stepJump,
  stepWalk,
  WALK,
  walkTo,
} from '../../src/scenes/island/walk';

const PORTALS = [200, 230, 280, 315, 350, 50, 95, 140];
/** Roughly the hub island: tree, four houses, eight portals, a few decorations. */
function island(body = 0.36): Ground {
  const obstacles: Obstacle[] = [{ x: 0, z: 0, r: 1.15, solid: 0.95 }];
  const put = (deg: number, r: number, size: number) => {
    const a = (deg * Math.PI) / 180;
    obstacles.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, r: size });
  };
  for (const deg of PORTALS) put(deg, 4.7, 0.88);
  for (const [deg, size] of [
    [20, 0.65],
    [-25, 0.54],
    [170, 0.5],
    [255, 0.58],
  ] as const)
    put(deg, 2.6, size);
  for (const [deg, r] of [
    [25, 3.4],
    [165, 3.6],
    [300, 2.6],
  ] as const)
    put(deg, r, 0.45);
  return { obstacles, edge: 6.9, body };
}
const clear = (w: Ground, s: { x: number; z: number }) => {
  expect(Math.hypot(s.x, s.z)).toBeLessThanOrEqual(w.edge + 1e-6);
  for (const o of w.obstacles)
    expect(Math.hypot(s.x - o.x, s.z - o.z)).toBeGreaterThanOrEqual(girth(o) + w.body - 0.011);
};
const keys = (...a: Action[]) => new Set<Action>(a);

describe('[G7] 걸어 다니기', () => {
  it('any keys for any time: never inside a thing, never off the island', () => {
    const w = island();
    const all: Action[] = ['up', 'down', 'left', 'right'];
    for (let seed = 1; seed <= 8; seed++) {
      const rng = createRng(`walk-${seed}`);
      const at = openSpot(w, 0, 6);
      const s = standAt(at.x, at.z, 0);
      let held = keys();
      let far = 0;
      for (let i = 0; i < 6000; i++) {
        if (i % 40 === 0) held = keys(...all.filter(() => rng.float() < 0.4));
        far += stepWalk(s, w, keyWay(s, held, Math.atan2(s.z, s.x)), 1 / 60);
        clear(w, s);
      }
      expect(far).toBeGreaterThan(60);
    }
  });

  it('a press takes it to every portal and the tree, from every other one', () => {
    const w = island();
    const goals = [0, ...PORTALS.map((_, i) => i + 1)].map((i) => w.obstacles[i] as Obstacle);
    for (const from of goals)
      for (const to of goals) {
        const a = besideSpot(w, from);
        const b = besideSpot(w, to);
        expect(isFree(w, b.x, b.z, 0)).toBe(true);
        const s = standAt(a.x, a.z, 0);
        expect(walkTo(s, w, b, to)).toBe(true);
        let t = 0;
        for (; s.path.length && t < 12; t += 1 / 60) {
          stepWalk(s, w, null, 1 / 60);
          clear(w, s);
        }
        expect(Math.hypot(s.x - b.x, s.z - b.z)).toBeLessThan(WALK.arrive + 0.05);
        expect(t, 'never a long wait').toBeLessThan(7);
        for (let i = 0; i < 60; i++) stepWalk(s, w, null, 1 / 60);
        // and it turns to what it came for
        const face = Math.atan2(to.x - s.x, to.z - s.z);
        expect(Math.cos(s.heading - face)).toBeGreaterThan(0.95);
      }
  });

  it('every portal opens onto the big stretch of open ground, and a way starts even in a tight corner', () => {
    const w = island();
    for (const deg of PORTALS) {
      const a = (deg * Math.PI) / 180;
      const p = besideSpot(w, { x: Math.cos(a) * 4.7, z: Math.sin(a) * 4.7, r: 0.88 });
      const open = openSpot(w, p.x, p.z);
      expect(Math.hypot(open.x - p.x, open.z - p.z)).toBeLessThan(0.45);
    }
    // a pocket just big enough to stand in, with a gap too narrow for the grid but not for the friend
    const ring = [0, 1, 2, 3, 4].map((k) => ({
      x: 3 + Math.cos(k * 1.2) * 1.2,
      z: Math.sin(k * 1.2) * 1.2,
      r: 0.5,
    }));
    const tight: Ground = { obstacles: ring, edge: 6, body: 0.3 };
    const s = standAt(3, 0, 0);
    expect(walkTo(s, tight, { x: -4, z: 0 })).toBe(true);
  });

  it('↑ goes away from the child, → to the right of the screen, whichever side the view is on', () => {
    for (const view of [0, 1, 2.5, -2]) {
      const s = standAt(0, 0, 0);
      const cam = { x: Math.cos(view), z: Math.sin(view) };
      const up = keyWay(s, keys('up'), view);
      expect((up?.x ?? 0) * cam.x + (up?.z ?? 0) * cam.z).toBeCloseTo(-1);
      s.line = null;
      // looking along f with y up, the screen's right is f × y
      const right = keyWay(s, keys('right'), view);
      expect(right?.x).toBeCloseTo(cam.z);
      expect(right?.z).toBeCloseTo(-cam.x);
    }
    expect(keyWay(standAt(0, 0, 0), keys('up', 'down'), 0)).toBeNull();
  });

  it('↑ held keeps its line while the view swings round behind it; a new press looks again', () => {
    const s = standAt(0, 0, 0);
    const a = keyWay(s, keys('up'), 0);
    const b = keyWay(s, keys('up'), 1.2);
    expect(b).toEqual(a);
    keyWay(s, keys(), 1.2);
    expect(keyWay(s, keys('up'), 1.2)).not.toEqual(a);
  });

  it('a soft thing is walked through', () => {
    const s = standAt(0, 3, 0);
    const w: Ground = { obstacles: [{ x: 0, z: 0, r: 1, solid: 0 }], edge: 6, body: 0.4 };
    for (let i = 0; i < 60; i++) stepWalk(s, w, { x: 0, z: -1 }, 1 / 60);
    expect(s.x).toBe(0);
    expect(s.z).toBeLessThan(0.3);
  });

  it('walking straight at a thing slips round it', () => {
    const w: Ground = { obstacles: [{ x: 0, z: 0, r: 1 }], edge: 6, body: 0.4 };
    const s = standAt(0.05, 4, 0);
    for (let i = 0; i < 240; i++) stepWalk(s, w, { x: 0, z: -1 }, 1 / 60);
    expect(s.z).toBeLessThan(-2);
  });

  it('the keys take over from a route at once', () => {
    const w = island();
    const at = openSpot(w, 0, 6.2);
    const s = standAt(at.x, at.z, 0);
    walkTo(s, w, openSpot(w, 0, -6.2));
    stepWalk(s, w, null, 1 / 60);
    expect(s.path.length).toBeGreaterThan(0);
    stepWalk(s, w, { x: 1, z: 0 }, 1 / 60);
    expect(s.path).toHaveLength(0);
  });
});

describe('[v4.1] the view glides', () => {
  it('starts and stops softly, never passes its target, and the frame rate does not matter', () => {
    const run = (hz: number) => {
      const g = glideAt(0);
      const path = [0];
      for (let i = 0; i < hz * 3; i++) path.push(glide(g, 1, 0.5, 1 / hz));
      return path;
    };
    const p = run(60);
    // the first frame hardly moves (easing towards it took its biggest step first), the last ones rest
    const steps = p.slice(1).map((v, i) => v - (p[i] as number));
    const most = Math.max(...steps);
    expect(steps[0]).toBeLessThan(most * 0.2);
    expect(steps.at(-1)).toBeLessThan(1e-4);
    for (const v of p) expect(v).toBeLessThanOrEqual(1 + 1e-9);
    expect(p.at(-1)).toBeCloseTo(1, 3);
    for (const hz of [30, 75, 144])
      for (const s of [0.2, 0.5, 1])
        expect(run(hz)[Math.round(hz * s)]).toBeCloseTo(p[Math.round(60 * s)] as number, 1);
  });

  it('a new target half-way makes no jerk', () => {
    const g = glideAt(0);
    const at: number[] = [];
    for (let i = 0; i < 90; i++) at.push(glide(g, i < 20 ? 3 : -2, i < 45 ? 0.26 : 0.6, 1 / 60));
    const v = at.slice(1).map((x, i) => x - (at[i] as number));
    const jerk = v.slice(1).map((x, i) => Math.abs(x - (v[i] as number)));
    // easing towards the target changed the speed by 0.58 in one frame here (5 units × 7 a second ÷ 60)
    expect(Math.max(...jerk)).toBeLessThan(0.3);
  });
});

describe('the friend jumps with the space bar (D153)', () => {
  const leap = (dt: number, held = true, calm = false) => {
    const a = onGround();
    const seen = { top: 0, time: 0, offs: 0, downs: 0 };
    for (let t = 0; t < 2; t += dt) {
      const r = stepJump(a, t === 0, held, dt, calm);
      if (r.off) seen.offs++;
      if (r.down) seen.downs++;
      if (a.y > 0) seen.time += dt;
      seen.top = Math.max(seen.top, a.y);
    }
    return { ...seen, a };
  };

  it('one press is one jump: up over its own height and down on the ground again, on any screen', () => {
    for (const hz of [30, 60, 75, 144]) {
      const j = leap(1 / hz, false);
      expect([j.offs, j.downs]).toEqual([1, 1]);
      expect(j.a.y).toBe(0);
      expect(j.top).toBeGreaterThan(1.1);
      expect(j.top).toBeLessThan(1.35);
      expect(j.time).toBeLessThan(0.85);
    }
  });

  it('holding the key jumps higher; reduced motion makes it a small hop', () => {
    expect(leap(1 / 60, true).top).toBeGreaterThan(leap(1 / 60, false).top + 0.2);
    expect(leap(1 / 60, true, true).top).toBeLessThan(0.45);
  });

  it('a press just before landing jumps again, one high in the air does not', () => {
    const again = (left: number) => {
      const a = onGround();
      stepJump(a, true, false, 1 / 60);
      let offs = 0;
      const land = (2 * JUMP.up) / JUMP.pull;
      let asked = false;
      for (let t = 1 / 60; t < land + 0.3; t += 1 / 60) {
        const press: boolean = !asked && t >= land - left;
        asked ||= press;
        if (stepJump(a, press, false, 1 / 60).off) offs++;
      }
      return offs;
    };
    expect(again(0.08)).toBe(1);
    expect(again(0.45)).toBe(0);
  });
});
