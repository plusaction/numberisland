/**
 * 🤝 둘이 동시에 (V3 2.2): runs one stage for two children at once. Each child has a lane (left P1, right
 * P2) with their own puzzles and level; the pure `coopRules` steps both lanes at 60 Hz with each child's own
 * actions. Keys: P1 WASD + Space (Q hint), P2 arrows + Enter (right Shift hint), pads by connection order;
 * touch: one finger per half of the screen. Nothing races and nothing counts down: a lane that is through
 * waits for the other one.
 */
import { type Object3D, Raycaster, Vector2 } from 'three/webgpu';
import { type CoopAction, type CoopState, coopRules, laneOf, SEATS } from '../../domain/stage/coop';
import type { Seat } from '../../domain/stage/turns';
import type { InputFrame } from '../../domain/stage/types';
import { pruneShadowCasters } from '../../engine/geo/budget';
import { keepReadable } from '../../engine/numbers/keep-readable';
import type { RenderWorld } from '../../engine/world';
import { forPlayer } from '../../infra/input/actions';
import type { ActionSnapshot } from '../../infra/input/input';
import { buzz } from '../../infra/platform/haptics';
import type { PointerInfo, SceneController } from '../../scenes/common/controller';
import type { CoopScene, StageCtx, StageModule } from './module';
import type { RoundCore } from './round';
import { DOUBLE_PRESS_MS, PRESS_S } from './runtime';

export interface CoopRuntime<S, A> extends SceneController {
  readonly state: CoopState<S>;
  dispatch(seat: Seat, a: A): void;
  subscribe(fn: (s: CoopState<S>) => void): () => void;
  readonly frames: InputFrame<CoopAction<A>>[];
  screenPos(seat: Seat, targetId: number): { x: number; y: number } | null;
  /** Where a child's keyboard cursor is (index into the stage's keyboard targets). */
  cursorOf(seat: Seat): number;
  locked: boolean;
}

const PLAYER = { 1: 'p1', 2: 'p2' } as const;

export function createCoopRuntime<S extends { phase: string; core: RoundCore }, A>(
  mod: StageModule<S, A>,
  world: RenderWorld,
  init: CoopState<S>,
  ctx: StageCtx,
  onDone: (s: CoopState<S>) => void,
): CoopRuntime<S, A> {
  const spec = mod.coop;
  if (!spec) throw new Error(`${mod.id}: no coop scene`);
  const rules = coopRules(mod.rules);
  const scene: CoopScene<S, A> = spec.createScene(world, ctx);
  let state = init;
  let prev: CoopState<S> | null = null;
  let finished = false;
  const queue: CoopAction<A>[] = [];
  const frames: InputFrame<CoopAction<A>>[] = [];
  const subs = new Set<(s: CoopState<S>) => void>();
  const cursor: Record<Seat, number> = { 1: 0, 2: 0 };
  const lastPress: Record<Seat, { key: string; at: number }> = {
    1: { key: '', at: Number.NEGATIVE_INFINITY },
    2: { key: '', at: Number.NEGATIVE_INFINITY },
  };
  const waiting: Record<Seat, boolean> = { 1: false, 2: false };

  // the toy a finger lands on squashes at once (V2 2.2), in either lane
  const ray = new Raycaster();
  ray.layers.set(1);
  const ndc = new Vector2();
  let pulse: { obj: Object3D; t: number; k: number } | null = null;
  const press = (x: number, y: number) => {
    ray.setFromCamera(ndc.set(x, y), world.camera);
    const hit = ray
      .intersectObjects(world.scene.children, true)
      .find((h) => h.object.userData.hit !== undefined)?.object;
    const named = hit?.userData.press as Object3D | undefined;
    const toy = named ?? hit?.parent;
    if (!toy || toy === world.scene || (!named && toy.parent === world.scene)) return;
    if (pulse) pulse.obj.scale.divideScalar(pulse.k);
    pulse = { obj: toy, t: 0, k: 1 };
  };

  const rt: CoopRuntime<S, A> = {
    waitsForPicture: true,
    splitTouch: true,
    locked: false,
    frames,
    get state() {
      return state;
    },
    dispatch(seat, a) {
      if (rt.locked || finished || rules.laneDone(state, seat)) return;
      queue.push({ seat, a });
    },
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    screenPos: (seat, id) => scene.screenPos(state, seat, id),
    cursorOf: (seat) => cursor[seat],
    update(dt: number, input: ActionSnapshot) {
      if (!rt.locked && !finished) {
        for (const seat of SEATS) {
          const keys = forPlayer(input.pressed, PLAYER[seat]);
          if (!keys.size) continue;
          const lane = laneOf(state, seat);
          const targets = mod.keyboard.targets(lane);
          const move = (d: number) => {
            if (!targets.length) return;
            cursor[seat] = (cursor[seat] + d + targets.length) % targets.length;
            scene.setCursor(seat, targets[cursor[seat]] ?? null);
          };
          if (keys.has('left') || keys.has('up')) move(-1);
          if (keys.has('right') || keys.has('down')) move(1);
          if (keys.has('confirm') && targets.length) {
            const id = targets[Math.min(cursor[seat], targets.length - 1)] as number;
            const r = mod.keyboard.confirm(lane, id, null);
            if (r.action !== undefined) rt.dispatch(seat, r.action);
            scene.setCursor(seat, id);
          }
          if (keys.has('hint')) rt.dispatch(seat, mod.hintAction);
          if (keys.has('undo') && mod.undoAction) rt.dispatch(seat, mod.undoAction);
        }
      }
      const actions = queue.splice(0, queue.length);
      const frame: InputFrame<CoopAction<A>> = { tick: state.tick + 1, actions };
      if (actions.length) frames.push(frame);
      const before = state;
      state = rules.step(state, frame);
      if (state !== before) for (const fn of subs) fn(state);
      for (const seat of SEATS) {
        const w = rules.laneDone(state, seat) && !rules.isDone(state);
        if (w !== waiting[seat]) {
          waiting[seat] = w;
          scene.setWaiting?.(seat, w);
          if (w) scene.setCursor(seat, null);
        }
      }
      if (rules.isDone(state) && !finished) {
        finished = true;
        onDone(state);
      }

      if (pulse) pulse.obj.scale.divideScalar(pulse.k);
      scene.sync(state, prev, dt);
      if (pulse) {
        pulse.t += dt;
        const u = Math.min(1, pulse.t / PRESS_S);
        const dip = ctx.reducedMotion ? 0.06 : 0.14;
        pulse.k = u >= 1 ? 1 : 1 - dip * Math.cos(u * Math.PI * 1.5) * (1 - u);
        pulse.obj.scale.multiplyScalar(pulse.k);
        if (u >= 1) pulse = null;
      }
      const el = world.renderer.domElement;
      keepReadable(world.scene, world.camera, el.clientWidth, el.clientHeight, dt);
      pruneAge += dt;
      if (pruneAge > 0.5) {
        pruneAge = 0;
        pruneShadowCasters(world.scene, 0.2);
      }
      // a child who asked for a hint sees one right toy glow in their own lane
      if (scene.setGlow)
        for (const seat of SEATS) {
          const lane = laneOf(state, seat);
          scene.setGlow(seat, lane.core.puzzleHints >= 1 && mod.glowTarget ? mod.glowTarget(lane) : null);
        }
      prev = state;
    },
    pointer(p: PointerInfo) {
      if (rt.locked || finished) return;
      if (p.type === 'down') press(p.x, p.y);
      scene.pointer(p, state, (seat, a) => {
        // the same press twice in a blink (a bouncing finger) counts once (V2 2.3)
        const key = JSON.stringify(a);
        const now = performance.now();
        const last = lastPress[seat];
        if (key === last.key && now - last.at < DOUBLE_PRESS_MS) return;
        lastPress[seat] = { key, at: now };
        buzz('tap');
        rt.dispatch(seat, a);
      });
    },
    dispose() {
      scene.dispose();
      subs.clear();
    },
  };
  let pruneAge = 1;
  return rt;
}
