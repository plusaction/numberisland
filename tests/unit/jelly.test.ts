import { type BufferGeometry, Mesh, Vector3 } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { ball } from '../../src/engine/geo/shapes';
import { createJelly } from '../../src/engine/physics/jelly';

const ZERO = new Vector3();
const wear = async (stuff: 'slime' | 'bubble') => {
  const j = createJelly(stuff);
  const mesh = new Mesh(ball(1, 12));
  j.wear(mesh);
  await j.loading;
  const at = mesh.geometry.getAttribute('position');
  const reach = (axis: 'x' | 'y' | 'z', sign: 1 | -1) => {
    let best = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < at.count; i++)
      best = Math.max(best, sign * (axis === 'x' ? at.getX(i) : axis === 'y' ? at.getY(i) : at.getZ(i)));
    return best;
  };
  const run = (secs: number, accel = ZERO) => {
    for (let i = 0; i < secs * 60; i++) j.step(1 / 60, accel, 0);
  };
  return { j, mesh, reach, run, geometry: mesh.geometry as BufferGeometry };
};

describe('[D114] living jelly skins (Rust)', () => {
  it('the mesh wears the 642-point skin once the solver runs', async () => {
    const { j, geometry } = await wear('slime');
    expect(j.ready).toBe(true);
    expect(geometry.getAttribute('position').count).toBe(642);
    expect(geometry.getIndex()?.count).toBe(3840);
    j.dispose();
  });

  it('a slime spreads on its tray: lower, wider, never below it', async () => {
    const { j, reach, run } = await wear('slime');
    run(5);
    expect(reach('y', 1)).toBeLessThan(0.85);
    expect(reach('x', 1)).toBeGreaterThan(1.02);
    expect(reach('y', -1)).toBeLessThanOrEqual(1 + 1e-5);
    j.dispose();
  });

  it('a poked bubble bulges sideways, its front goes in, and it comes back to a ball', async () => {
    const { j, reach, run } = await wear('bubble');
    run(1);
    j.poke({ x: 0, y: 0, z: 1 }, 6.5);
    let wide = 0;
    let dent = 0;
    const f = new Vector3();
    for (let i = 0; i < 40; i++) {
      j.step(1 / 60, ZERO, 0);
      wide = Math.max(wide, reach('x', 1) - 1);
      dent = Math.min(dent, j.front(f).z);
    }
    expect(wide).toBeGreaterThan(0.04);
    expect(dent).toBeLessThan(-0.08);
    run(8);
    expect(Math.abs(reach('x', 1) - 1)).toBeLessThan(0.01);
    j.dispose();
  });

  it('without the solver (low tier) it stays the plain ball it was given', async () => {
    const j = createJelly('slime', false);
    const g = ball(1, 12);
    const mesh = new Mesh(g);
    j.wear(mesh);
    await j.loading;
    j.step(1 / 60, ZERO, 0);
    expect(j.ready).toBe(false);
    expect(mesh.geometry).toBe(g);
    j.dispose();
  });
});
