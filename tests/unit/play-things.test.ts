import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene } from 'three/webgpu';
import { expect, it, vi } from 'vitest';
import { POKE_S, playThings, toysIn } from '../../src/stages/_shared/play-things';

const toy = (x: number, size = 1) => {
  const g = new Group();
  g.add(new Mesh(new BoxGeometry(size, size, size), new MeshBasicMaterial()));
  g.position.set(x, 0, 0);
  return g;
};

function setup(calm = false) {
  const root = new Scene();
  const camera = new PerspectiveCamera(50, 1.6, 0.1, 100);
  camera.position.set(0, 0, 10);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const a = toy(-2);
  const b = toy(2);
  root.add(a, b);
  root.updateMatrixWorld(true);
  const onPoke = vi.fn();
  const onEmpty = vi.fn();
  return { root, a, b, onPoke, onEmpty, toys: playThings({ root, camera, calm, onPoke, onEmpty }) };
}

it('[v3.2] leaves out numbers, crumbs and buildings: only toys can be touched', () => {
  const { root, a, b } = setup();
  const numbered = toy(0);
  const label = new Group();
  label.name = 'number-label';
  numbered.add(label);
  root.add(numbered, toy(4, 0.05), toy(5, 9));
  root.updateMatrixWorld(true);
  expect(toysIn(root).map((t) => t.o)).toEqual([a, b]);
});

it('[v3.2] a touched toy moves and then stands exactly where it stood', () => {
  const { toys, a, b, onPoke } = setup();
  expect(toys.poke(-0.27, 0)).toBe(true);
  expect(onPoke.mock.calls[0]?.[0]).toBe(a);
  toys.poke(-0.27, 0); // still hopping: not twice
  expect(toys.busy).toBe(1);
  let top = 0;
  for (let t = 0; t < POKE_S + 0.1; t += 1 / 60) {
    toys.before();
    expect(a.position.y).toBe(0);
    toys.after(1 / 60);
    top = Math.max(top, a.position.y);
  }
  toys.before();
  expect(top).toBeGreaterThan(0.2);
  expect([a.position.y, a.scale.x, a.scale.y, a.quaternion.w]).toEqual([0, 1, 1, 1]);
  expect(b.position.y).toBe(0);
  expect(toys.busy).toBe(0);
});

it('[v3.2] empty ground answers small, the key goes round the toys, calm motion never leaves the ground', () => {
  const { toys, a, b, onPoke, onEmpty } = setup(true);
  expect(toys.poke(0, 0.9)).toBe(false);
  expect(onEmpty).toHaveBeenCalledTimes(1);
  toys.next();
  toys.next();
  expect(onPoke.mock.calls.map((c) => c[0])).toEqual([a, b]);
  for (let t = 0; t < POKE_S; t += 1 / 60) {
    toys.before();
    toys.after(1 / 60);
    expect(a.position.y).toBe(0);
    expect(a.quaternion.w).toBe(1);
  }
});
