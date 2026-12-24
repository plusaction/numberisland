import { Scene } from 'three/webgpu';
import { afterEach, expect, it, vi } from 'vitest';
import { smileAll } from '../../src/engine/life/eyes';
import { octopus } from '../../src/engine/life/sea';

afterEach(() => vi.useRealTimers());

it('[F5] a friend laughs for a moment after a right answer, and its own face comes back', () => {
  vi.useFakeTimers();
  const scene = new Scene();
  const friend = octopus(2);
  scene.add(friend);
  scene.updateMatrixWorld(true);
  const count = () => {
    let n = 0;
    scene.traverse(() => {
      n++;
    });
    return n;
  };
  const before = count();
  smileAll(scene);
  // on the skin, not inside the head
  const mouths: number[] = [];
  scene.traverse((o) => {
    if (o.userData.smiling) mouths.push(o.children.at(-1)?.position.z ?? 0);
  });
  expect(mouths[0]).toBeGreaterThan(0.3);
  smileAll(scene); // twice in a row: still one smile
  expect(count()).toBe(before + 3);
  vi.runAllTimers();
  expect(count()).toBe(before);
});
