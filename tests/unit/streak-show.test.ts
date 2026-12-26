import { PerspectiveCamera, Scene } from 'three/webgpu';
import { expect, it } from 'vitest';
import {
  COUNTS,
  SHOW_S,
  type Spot,
  showKind,
  showLevel,
  spotAt,
  streakShow,
} from '../../src/stages/_shared/streak-show';

const ISLANDS = [1, 2, 3, 4, 'pearls'] as const;
const blank = (): Spot => ({ x: 0, y: 0, size: 0, yaw: 0, roll: 0 });

it('[v3.2] comes at 3, 5 and 8 in a row, only when just reached, never for a miss', () => {
  const at = Array.from({ length: 13 }, (_, n) => showLevel(n, n + 1));
  expect(at).toEqual([0, 0, 1, 0, 2, 0, 0, 3, 0, 0, 0, 0, 0]);
  expect(showLevel(3, 3)).toBe(0);
  expect(showLevel(8, 0)).toBe(0);
  expect(showLevel(4, 3)).toBe(0);
});

it('[v3.2] nothing is drawn by chance, nothing jumps, and a longer row never shows less', () => {
  for (const isl of ISLANDS) {
    const [a, b, c] = COUNTS[isl];
    expect(a <= b && b <= c).toBe(true);
    for (let i = 0; i < c; i++) {
      let was = spotAt(isl, i, c, 0, blank());
      expect(spotAt(isl, i, c, 1.7, blank())).toEqual(spotAt(isl, i, c, 1.7, blank()));
      for (let t = 1 / 60; t <= SHOW_S; t += 1 / 60) {
        const now = spotAt(isl, i, c, t, blank());
        expect(Math.hypot(now.x - was.x, now.y - was.y)).toBeLessThan(0.05);
        expect(Math.abs(now.size - was.size)).toBeLessThan(0.02);
        was = now;
      }
    }
  }
});

it('[v3.2] where the puzzle counts fish, no other fish swim by', () => {
  expect(showKind('shoal')).toBe('pearls');
  expect(showKind('octopus')).toBe(4);
});

it('[v3.2] one show is at most a few draws and hides itself at the end', () => {
  for (const island of ISLANDS) {
    const root = new Scene();
    const camera = new PerspectiveCamera(36, 1.6, 0.1, 200);
    camera.position.set(0, 7, 11);
    camera.lookAt(0, 0, 0);
    const show = streakShow({ root, camera, island, low: false, calm: false });
    expect(root.children).toHaveLength(0); // nothing is built before it is needed
    show.start(3);
    const g = root.children[0];
    expect(g?.children.length).toBeGreaterThan(0);
    expect(g?.children.length).toBeLessThanOrEqual(3);
    for (let t = 0; t < SHOW_S + 0.1; t += 1 / 30) show.update(1 / 30);
    expect(show.playing).toBe(false);
    expect(g?.visible).toBe(false);
    show.dispose();
    expect(root.children).toHaveLength(0);
  }
});
