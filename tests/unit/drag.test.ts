import { Mesh, Raycaster, SphereGeometry, Vector3 } from 'three/webgpu';
import { describe, expect, it, vi } from 'vitest';
import { dragKit, dropKind } from '../../src/stages/_shared/drag';
import { pullLevel } from '../../src/stages/kangaroo/scene';

const ray = (x: number, y: number) => {
  const r = new Raycaster(new Vector3(x, y, 10), new Vector3(0, 0, -1));
  r.layers.enableAll();
  return r;
};

function setup() {
  const toy = new Mesh(new SphereGeometry(0.5));
  toy.userData.hit = 7;
  toy.updateMatrixWorld();
  const grabbed = vi.fn();
  const kit = dragKit({
    proxies: [toy],
    plane: () => ({ normal: new Vector3(0, 0, 1), point: new Vector3() }),
    goal: () => new Vector3(4, 0, 0),
    reach: 1,
    onGrab: grabbed,
  });
  // world x/y → a pointer event (10 units = the whole screen width in NDC)
  const ev = (type: 'down' | 'move' | 'up', x: number, y: number) =>
    kit.pointer({ type, x: x / 5, y: y / 5, raycaster: ray(x, y) }, true);
  return { kit, ev, grabbed };
}

describe('[V3.1 2.1] dragging a toy', () => {
  it('a press without a drag is a click, a tremble too', () => {
    expect(dropKind(0, 9, 1)).toBe('click');
    const { ev, grabbed } = setup();
    ev('down', 0, 0);
    ev('move', 0.02, 0);
    ev('move', 0.04, 0.02);
    expect(ev('up', 0.04, 0.02)).toEqual({ id: 7, how: 'click' });
    expect(grabbed).toHaveBeenCalledTimes(1);
  });
  it('let go near its place it is played, anywhere else it goes home', () => {
    const { kit, ev } = setup();
    ev('down', 0, 0);
    ev('move', 0.1, 0);
    ev('move', 3.5, 0);
    expect(kit.moved).toBe(true);
    expect(kit.near).toBe(true);
    expect(ev('up', 3.5, 0)).toEqual({ id: 7, how: 'drop' });
    ev('down', 0, 0);
    ev('move', 0.1, 0);
    ev('move', 2, 2);
    expect(kit.near).toBe(false);
    expect(ev('up', 2, 2)).toEqual({ id: 7, how: 'miss' });
    expect(kit.held).toBeNull();
  });
  it('a press on nothing, or a phase that takes no input, holds nothing', () => {
    const { kit, ev } = setup();
    ev('down', 3, 3);
    expect(kit.held).toBeNull();
    expect(ev('up', 3, 3)).toBeNull();
    ev('down', 0, 0);
    kit.pointer({ type: 'move', x: 0, y: 0, raycaster: ray(0, 0) }, false);
    expect(kit.held).toBeNull();
    expect(ev('up', 4, 0)).toBeNull();
  });
});

describe('[V3.1 2.4] 캥거루 새총 당기기', () => {
  it('a longer pull is a bigger hop, a short one is none, and the hop goes against the pull', () => {
    expect(pullLevel(-0.1, -0.1, 2)).toBe(0);
    expect(pullLevel(-0.6, 0, 2)).toBe(1);
    expect(pullLevel(-1.4, 0, 2)).toBe(2);
    expect(pullLevel(-9, 0, 2)).toBe(2); // never past the biggest size
    expect(pullLevel(0.6, 0, 2)).toBe(-1);
    expect(pullLevel(1.4, -0.2, 3)).toBe(-2);
    expect(pullLevel(0, -0.7, 2)).toBe(1); // straight down: forward
  });
});
