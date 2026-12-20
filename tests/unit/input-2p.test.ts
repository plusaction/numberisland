/**
 * V3 2.1 — two players at once: a split keyboard, two pads by connection order, and the touch halves.
 * The input manager runs on a bare EventTarget (node), with a stubbed `navigator.getGamepads`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Action, forPlayer, KEYMAP_2P_SPLIT, playerOf, sideOf } from '../../src/infra/input/actions';
import { InputManager } from '../../src/infra/input/input';

class FakeEl {}

function key(target: EventTarget, type: 'keydown' | 'keyup', code: string) {
  const e = Object.assign(new Event(type, { cancelable: true }), { code, repeat: false });
  target.dispatchEvent(e);
}

interface FakePad {
  index: number;
  connected: boolean;
  buttons: { pressed: boolean }[];
  axes: number[];
}
const pad = (index: number): FakePad => ({
  index,
  connected: true,
  buttons: Array.from({ length: 17 }, () => ({ pressed: false })),
  axes: [0, 0],
});

let pads: (FakePad | null)[] = [];

beforeEach(() => {
  vi.stubGlobal('HTMLInputElement', FakeEl);
  vi.stubGlobal('HTMLTextAreaElement', FakeEl);
  vi.stubGlobal('HTMLButtonElement', FakeEl);
  pads = [];
  vi.stubGlobal('navigator', { getGamepads: () => pads });
});
afterEach(() => vi.unstubAllGlobals());

describe('[G6] 2인 입력 틀 (V3 2.1)', () => {
  it('split keyboard: WASD + Space is P1, arrows + Enter is P2, both in one tick', () => {
    const t = new EventTarget();
    const input = new InputManager(t as unknown as Window);
    input.setKeymap(KEYMAP_2P_SPLIT);
    key(t, 'keydown', 'KeyD');
    key(t, 'keydown', 'Space');
    key(t, 'keydown', 'ArrowLeft');
    key(t, 'keydown', 'Enter');
    const snap = input.snapshot();
    expect([...forPlayer(snap.pressed, 'p1')].sort()).toEqual(['confirm', 'right']);
    expect([...forPlayer(snap.pressed, 'p2')].sort()).toEqual(['confirm', 'left']);
    // held until released, per player
    key(t, 'keyup', 'KeyD');
    const next = input.snapshot();
    expect(next.pressed.size).toBe(0);
    expect(forPlayer(next.held, 'p1').has('right')).toBe(false);
    expect(forPlayer(next.held, 'p2').has('left')).toBe(true);
    input.dispose();
  });

  it('every action of the split map belongs to exactly one player (no shared answer keys)', () => {
    const answer = new Set(['up', 'down', 'left', 'right', 'confirm']);
    const byBase = new Map<string, Set<string>>();
    for (const a of Object.values(KEYMAP_2P_SPLIT)) {
      const base = a.replace('p2.', '');
      if (!answer.has(base)) continue;
      byBase.set(base, (byBase.get(base) ?? new Set()).add(playerOf(a as Action)));
    }
    for (const base of answer) expect(byBase.get(base)).toEqual(new Set(['p1', 'p2']));
  });

  it('two pads: the first connected is P1, the second P2, whatever their browser index', () => {
    const t = new EventTarget();
    const input = new InputManager(t as unknown as Window);
    const a = pad(2);
    const b = pad(5);
    pads = [null, null, a, null, null, b];
    input.snapshot();
    (a.buttons[0] as { pressed: boolean }).pressed = true; // A → confirm
    (b.buttons[12] as { pressed: boolean }).pressed = true; // d-pad up
    b.axes = [0.9, 0]; // stick right
    const snap = input.snapshot();
    expect([...snap.pressed].sort()).toEqual(['confirm', 'p2.right', 'p2.up']);
    expect(input.recent.slice(-3).sort()).toEqual(['confirm', 'p2.right', 'p2.up']);
    // held, not pressed again
    expect(input.snapshot().pressed.size).toBe(0);
    // P1 unplugs: the remaining pad becomes P1
    pads = [null, null, null, null, null, b];
    (b.buttons[12] as { pressed: boolean }).pressed = false;
    b.axes = [0, 0];
    input.snapshot();
    (b.buttons[0] as { pressed: boolean }).pressed = true;
    expect([...input.snapshot().pressed]).toEqual(['confirm']);
    input.dispose();
  });

  it('a third pad is ignored (two players only)', () => {
    const t = new EventTarget();
    const input = new InputManager(t as unknown as Window);
    const c = pad(2);
    pads = [pad(0), pad(1), c];
    input.snapshot();
    (c.buttons[0] as { pressed: boolean }).pressed = true;
    expect(input.snapshot().pressed.size).toBe(0);
    input.dispose();
  });

  it('touch halves: left is P1, right is P2', () => {
    expect(sideOf(0)).toBe('p1');
    expect(sideOf(0.49)).toBe('p1');
    expect(sideOf(0.5)).toBe('p2');
    expect(sideOf(1)).toBe('p2');
  });
});
