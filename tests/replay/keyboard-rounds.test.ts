import { Group, PerspectiveCamera } from 'three/webgpu';
import { describe, expect, it, vi } from 'vitest';
import type { Action } from '../../src/infra/input/actions';
import { createStageRuntime } from '../../src/stages/_shared/runtime';
import { type Any, MODULES } from './stage-noise';

vi.mock('../../src/engine/numbers/keep-readable', () => ({ keepReadable: () => {} }));

/**
 * [V3.1 5.3] P9: a whole round of every stage with the keys alone. The real runtime takes the key actions the
 * input manager would give it (arrows, Enter, Space, Backspace); only the 3D scene is an empty stand-in that
 * remembers where the cursor is. Nothing is dispatched past the keyboard.
 */
const same = (a: Any, b: Any) => {
  // an `id` beside the value (race), or on a key with only one meaning (fruit's "pack"), only says what glows
  const clean = ({ t, id, ...rest }: Any) =>
    JSON.stringify([t, rest.value !== undefined || t === 'pack' ? null : id, rest]);
  return !!a && !!b && clean(a) === clean(b);
};
const DIRS = ['up', 'left', 'right', 'down'] as const;

function playByKeys(mod: Any, seed: string, opts: Any) {
  let cursor: number | null = null;
  const world = {
    scene: new Group(),
    camera: new PerspectiveCamera(),
    renderer: { domElement: { clientWidth: 1280, clientHeight: 800 } },
  } as Any;
  const scene = {
    sync() {},
    pointer() {},
    screenPos: () => null,
    setCursor(id: number | null) {
      cursor = id;
    },
    dispose() {},
  };
  let done = false;
  const rt = createStageRuntime(
    { ...mod, createScene: () => scene },
    world,
    mod.rules.init(seed, 'A3', opts),
    { reducedMotion: true } as Any,
    () => {
      done = true;
    },
  ) as Any;
  let presses = 0;
  const tick = (...keys: Action[]) => {
    if (keys.length) presses++;
    rt.update(1 / 60, { pressed: new Set(keys), held: new Set() }, 1 / 144);
    // a fast screen draws once more before the next step: that never touches the rules (D155)
    const before = rt.state;
    rt.between(1 / 144);
    expect(rt.state).toBe(before);
  };
  /** Arrow to a target, then Enter. */
  const choose = (id: number) => {
    for (let k = 0; k <= mod.keyboard.targets(rt.state).length; k++) {
      tick('right');
      if (cursor === id) return tick('confirm');
    }
    throw new Error(`${mod.id}: no way to target ${id}`);
  };
  const act = (a: Any) => {
    const s = rt.state;
    const big = mod.hud(s).primary;
    if (mod.primaryAction && big && !big.off && same(a, mod.primaryAction)) return tick('primary');
    const dir = DIRS.find((d) => same(mod.keyboard.direct?.(s, d), a));
    if (dir) return tick(dir);
    if (mod.undoAction && same(a, mod.undoAction)) return tick('undo');
    const targets: number[] = mod.keyboard.targets(s);
    const id = targets.find((x) => same(mod.keyboard.confirm(s, x, null).action, a));
    if (id !== undefined) return choose(id);
    if (a.from !== undefined) {
      choose(a.from); // pick it up …
      return choose(a.to); // … and drop it
    }
    if (same(mod.keyboard.confirm(s, targets[0], null).action, a)) return tick('confirm');
    throw new Error(`${mod.id}: no key for ${JSON.stringify(a)} in ${s.phase}`);
  };
  /** An action that changes nothing (choosing the only box) needs no key. */
  const idle = (a: Any) => {
    const tick = rt.state.core.tick + 1;
    const after = (actions: Any[]) => JSON.stringify(mod.rules.step(rt.state, { tick, actions }));
    return after([a]) === after([]);
  };
  for (let i = 0; i < 40_000 && !done; i++) {
    const { phase, core } = rt.state;
    const plan: Any[] = mod.phases[phase]?.input ? mod.solution(rt.state) : [];
    for (const a of plan) {
      if (rt.state.phase !== phase || rt.state.core.index !== core.index) break;
      if (!idle(a)) act(a);
    }
    tick();
  }
  return { state: rt.state, done, presses };
}

for (const mod of MODULES)
  describe(`[V3.1 5.3] ${mod.id}: 키보드만으로 한 판`, () => {
    it('every puzzle is solved with arrows, Enter, Space and Backspace, with no wrong try', () => {
      for (const [seed, opts] of [
        ['keys-1', { step: 1, term: '2-2' }],
        ['keys-2', { step: 3, term: '2-2' }],
        ['keys-3', {}],
      ] as const) {
        const r = playByKeys(mod, seed, opts);
        expect(r.done, `${seed} ${r.state.phase}`).toBe(true);
        expect(r.state.core.wrong).toBe(0);
        expect(r.presses).toBeGreaterThan(0);
      }
    });
  });
