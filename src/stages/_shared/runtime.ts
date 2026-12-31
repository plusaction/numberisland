/**
 * Runs a stage: queues actions from pointer/keyboard/HUD, steps the pure rules at 60 Hz,
 * syncs the 3D scene every frame and notifies the HUD when anything it shows changes.
 */
import { type Object3D, Raycaster, Vector2 } from 'three/webgpu';
import type { InputFrame } from '../../domain/stage/types';
import { pruneShadowCasters } from '../../engine/geo/budget';
import { smileAll } from '../../engine/life/eyes';
import { keepReadable } from '../../engine/numbers/keep-readable';
import type { RenderWorld } from '../../engine/world';
import { audio } from '../../infra/audio/audio';
import type { ActionSnapshot } from '../../infra/input/input';
import { buzz } from '../../infra/platform/haptics';
import type { PointerInfo, SceneController } from '../../scenes/common/controller';
import { viewLean } from './juice-kit';
import type { StageCtx, StageModule, StageScene } from './module';
import { type PlayThings, playThings } from './play-things';
import { setPreview } from './press-preview';
import type { RoundCore } from './round';
import { type StreakShow, showKind, showLevel, streakShow } from './streak-show';

/** Parts smaller than this (world radius) cast no shadow on a stage (V3 1.4). */
const STAGE_SHADOW_MIN_R = 0.2;

export interface StageRuntime<S, A> extends SceneController {
  readonly state: S;
  dispatch(a: A): void;
  subscribe(fn: (s: S) => void): () => void;
  /** Recorded input (replay/debug). */
  readonly frames: InputFrame<A>[];
  /** Freeze input (tutorial demo). */
  locked: boolean;
  /** Hold the simulation (real-time stages while a hint is being read); queued actions still go through. */
  paused: boolean;
  screenPos(targetId: number): { x: number; y: number } | null;
  /** Ticks between an input and the simulation step that consumed it. */
  readonly latencyTicks: number[];
  /**
   * Wall-clock ms from an input to the scene sync that shows/plays its reaction (G2: input → visual/audio).
   * Measured with performance.now() on the real frame loop.
   */
  readonly latencyMs: number[];
  /** V2 2.2 / 0.4: ms from pointerdown to the frame where the pressed toy first squashes. */
  readonly pressMs: number[];
  /** v3.2: the scenery's own reactions (tests and debug look at them; the rules never do). */
  readonly fun: { toys: PlayThings; show: StreakShow };
}

/** How far (CSS px) beside a target a tap still counts as that target (V2 2.1). */
export const MAGNET_PX = 36;
/** How long a press squash lasts (V2 2.2). */
export const PRESS_S = 0.16;
/** A repeat of the very same press within this many ms is a bouncing finger, not a second press (V2 2.3). */
export const DOUBLE_PRESS_MS = 250;

export function createStageRuntime<S extends { phase: string; core: RoundCore }, A>(
  mod: StageModule<S, A>,
  world: RenderWorld,
  init: S,
  ctx: StageCtx,
  onDone: (s: S) => void,
): StageRuntime<S, A> {
  let state = init;
  let prev: S | null = null;
  const queue: A[] = [];
  const subs = new Set<(s: S) => void>();
  const frames: InputFrame<A>[] = [];
  const latency: number[] = [];
  const latencyMs: number[] = [];
  const pressMs: number[] = [];
  let pendingAt: number | null = null;
  let consumedAt: number | null = null;
  const scene: StageScene<S, A> = mod.createScene(world, ctx);
  const toys = playThings({
    root: world.scene,
    camera: world.camera,
    calm: ctx.reducedMotion,
    onPoke(o, at, r) {
      audio.play('pop', { pitch: 1.5 - Math.min(0.7, r * 0.35) });
      world.particles.emit('sparkle', { x: at.x, y: at.y + r * 0.8, z: at.z }, 10);
      smileAll(o);
    },
    onEmpty(at) {
      audio.play('ui.tap', { pitch: 1.3 });
      world.particles.emit('sparkle', { x: at.x, y: at.y + 0.15, z: at.z }, 5);
    },
  });
  const view = viewLean(ctx, world.camera);
  const show = streakShow({
    root: world.scene,
    camera: world.camera,
    island: showKind(mod.id),
    low: world.tier === 'low',
    calm: ctx.reducedMotion,
  });
  let cursor = 0;
  let held: number | null = null;
  let heldPuzzle = init.core.index;
  let finished = false;
  /** A lever at rest: the keys have not moved it yet (`keyboard.rests`). */
  let resting = mod.keyboard.rests === true;
  let pendingSince: number | null = null;

  let lastPress = { key: '', at: Number.NEGATIVE_INFINITY };
  const magnetRay = new Raycaster();
  const magnetNdc = new Vector2();
  /** Screen position (NDC) of the tappable target nearest to (x, y), if within MAGNET_PX. */
  const nearestTarget = (x: number, y: number): { x: number; y: number } | null => {
    const ids = mod.keyboard?.targets(state) ?? [];
    const el = world.renderer.domElement;
    const w = el.clientWidth || 1;
    const h = el.clientHeight || 1;
    let best: { x: number; y: number } | null = null;
    let bestD = MAGNET_PX;
    for (const id of ids) {
      const at = scene.screenPos(state, id);
      if (!at) continue;
      const d = Math.hypot(((at.x - x) / 2) * w, ((at.y - y) / 2) * h);
      if (d < bestD) {
        bestD = d;
        best = at;
      }
    }
    return best;
  };
  /** Does the press land on a shown hit proxy? Then the scene already handled it (drag start, cursor…). */
  const proxyRay = new Raycaster();
  proxyRay.layers.set(1);
  const shown = (o: { visible: boolean; parent: unknown } | null): boolean => {
    for (let n = o; n; n = n.parent as typeof o) if (!n.visible) return false;
    return true;
  };
  const proxyAt = (x: number, y: number): Object3D | null => {
    proxyRay.setFromCamera(magnetNdc.set(x, y), world.camera);
    return (
      proxyRay
        .intersectObjects(world.scene.children, true)
        .find((h) => h.object.userData.hit !== undefined && shown(h.object))?.object ?? null
    );
  };
  /**
   * Does the press land on the hit shape of something that can be chosen right now? Then the scene had its
   * say (a drag start, a cursor…). A shape that is not a target now (fruit's crate key during picking) does
   * not stop the magnet from finding the target just beside it.
   */
  const onTarget = (x: number, y: number): boolean => {
    const hit = proxyAt(x, y);
    if (!hit) return false;
    const ids = mod.keyboard?.targets(state);
    return !ids || ids.includes(hit.userData.hit as number);
  };
  /**
   * V2 2.2 — every toy answers the finger at once: the thing a press lands on squashes a little and springs
   * back (≈ 0.16 s), in the same frame as the press, whatever the stage does next. The pulse is put on after
   * the scene has posed the toy and taken off before it poses it again, so it never adds up.
   */
  let pulse: { obj: Object3D; t: number; k: number; at: number } | null = null;
  const press = (x: number, y: number) => {
    const hit = proxyAt(x, y);
    // a proxy may name its toy (`userData.press`) when it does not sit inside it
    const named = hit?.userData.press as Object3D | undefined;
    const toy = named ?? hit?.parent;
    // a proxy sitting straight on a stage root (or the scene) has no toy of its own to squash
    if (!toy || toy === world.scene || (!named && toy.parent === world.scene)) return;
    if (pulse) pulse.obj.scale.divideScalar(pulse.k);
    pulse = { obj: toy, t: -1, k: 1, at: performance.now() };
    // V2 2.4: the number on the pressed toy, shown big above the finger while it is held
    let text: string | null = null;
    // a badge that floats beside its toy (so it never turns with it) is named by the proxy: `userData.label`
    const badge = hit?.userData.label as (Object3D & { value?: number | string }) | undefined;
    if (badge && shown(badge) && badge.value !== undefined && String(badge.value) !== '')
      text = String(badge.value);
    toy.traverse((o) => {
      if (text === null && o.name === 'number-label' && shown(o)) {
        const v = (o as { value?: number | string }).value;
        if (v !== undefined && String(v) !== '') text = String(v);
      }
    });
    if (text !== null) setPreview({ text, x, y });
  };
  const notify = () => {
    for (const fn of subs) fn(state);
  };
  const rt: StageRuntime<S, A> = {
    waitsForPicture: true,
    get state() {
      return state;
    },
    frames,
    latencyTicks: latency,
    latencyMs,
    pressMs,
    fun: { toys, show },
    locked: false,
    paused: false,
    dispatch(a) {
      if (rt.locked || finished) return;
      queue.push(a);
      pendingSince ??= state.core.tick;
      pendingAt ??= performance.now();
    },
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    screenPos: (id) => scene.screenPos(state, id),
    update(_dt: number, input: ActionSnapshot) {
      if (state.core.index !== heldPuzzle) {
        // a slime held by keyboard never carries over into the next puzzle
        held = null;
        heldPuzzle = state.core.index;
        if (mod.keyboard.rests) {
          resting = true;
          scene.setCursor(null, null);
        }
      }
      if (!rt.locked && !finished) {
        const targets = mod.keyboard.targets(state);
        const move = (d: number) => {
          if (!targets.length) return;
          if (resting) cursor = d > 0 ? targets.length - 1 : 0; // the step below lands on the first (or last)
          resting = false;
          cursor = (cursor + d + targets.length) % targets.length;
          scene.setCursor(targets[cursor] ?? null, held);
        };
        const direct = mod.keyboard.direct;
        if (direct) {
          // each direction is an answer: picked in this very step (no cursor to move first)
          for (const dir of ['up', 'left', 'right', 'down'] as const) {
            if (!input.pressed.has(dir)) continue;
            const a = direct(state, dir);
            if (a === null) move(dir === 'left' || dir === 'up' ? -1 : 1);
            else if (a !== undefined) rt.dispatch(a);
          }
        } else {
          if (input.pressed.has('left') || input.pressed.has('up')) move(-1);
          if (input.pressed.has('right') || input.pressed.has('down')) move(1);
        }
        const big = input.pressed.has('primary') ? mod.hud(state).primary : undefined;
        if (big && !big.off && mod.primaryAction) rt.dispatch(mod.primaryAction);
        else if (
          (input.pressed.has('confirm') || input.pressed.has('primary')) &&
          targets.length &&
          !resting
        ) {
          const id = targets[Math.min(cursor, targets.length - 1)] as number;
          const r = mod.keyboard.confirm(state, id, held);
          held = r.hold ?? null;
          if (r.action) rt.dispatch(r.action);
          scene.setCursor(id, held);
        }
        if (input.pressed.has('toy')) toys.next();
        if (input.pressed.has('hint')) rt.dispatch(mod.hintAction);
        if (input.pressed.has('undo') && mod.undoAction) rt.dispatch(mod.undoAction);
      }
      // paused: nothing moves until the child does something (e.g. asks for the next hint step)
      if (rt.paused && queue.length === 0) return;
      const actions = queue.splice(0, queue.length);
      if (actions.length && pendingAt !== null) {
        consumedAt = pendingAt;
        pendingAt = null;
      }
      const frame: InputFrame<A> = { tick: state.core.tick + 1, actions };
      if (actions.length) frames.push(frame);
      const before = state;
      state = mod.rules.step(state, frame);
      if (pendingSince !== null && actions.length) {
        latency.push(state.core.tick - pendingSince);
        pendingSince = null;
      }
      if (state !== before) notify();
      if (mod.rules.isDone(state) && !finished) {
        finished = true;
        onDone(state);
      }
    },
    pointer(p: PointerInfo) {
      if (p.type === 'up') setPreview(null);
      if (rt.locked || finished) return;
      if (p.type === 'down') press(p.x, p.y);
      let emitted = false;
      const emit = (a: A) => {
        emitted = true;
        // V2 2.3: the same press twice in a blink (a bouncing finger) counts once — a double tap must not
        // cut and reconnect the same wire
        const key = JSON.stringify(a);
        const now = performance.now();
        if (p.type !== 'move' && key === lastPress.key && now - lastPress.at < DOUBLE_PRESS_MS) return;
        lastPress = { key, at: now };
        buzz('tap'); // V2 2.5: the hand feels the toy being pressed, like a button
        rt.dispatch(a);
      };
      scene.pointer(p, state, emit);
      if (emitted || p.type === 'move' || scene.holding?.() || onTarget(p.x, p.y)) return;
      // V2 2.1 magnet: a finger that lands just beside a target still means that target — the nearest
      // tappable thing within MAGNET_PX on screen gets the press (small toys, small fingers)
      const near = nearestTarget(p.x, p.y);
      if (near) {
        magnetRay.layers.enable(1); // hit proxies live on layer 1
        magnetRay.setFromCamera(magnetNdc.set(near.x, near.y), world.camera);
        scene.pointer({ ...p, raycaster: magnetRay, x: near.x, y: near.y }, state, emit);
      } else if (p.type === 'down') toys.poke(p.x, p.y); // nothing to answer here: the scenery plays along
    },
    dispose() {
      setPreview(null);
      toys.before();
      show.dispose();
      view.rest();
      scene.dispose();
      subs.clear();
    },
  };
  // the rules step 60 times a second; what is seen moves with the pictures (D155)
  const origUpdate = rt.update;
  let pruneAge = 1;
  const draw = (dt: number) => {
    toys.before();
    view.rest();
    if (pulse) pulse.obj.scale.divideScalar(pulse.k);
    scene.sync(state, prev, dt);
    view.lean(state, prev, dt);
    const level = prev ? showLevel(prev.core.streak, state.core.streak) : 0;
    if (level) show.start(level);
    show.update(dt);
    if (pulse) {
      // the first frame after the press shows the deepest squash at once
      if (pulse.t < 0) {
        pressMs.push(performance.now() - pulse.at);
        pulse.t = 0;
      } else pulse.t += dt;
      // 0.86 at once, back through 1.06 to 1 — a press, not a wobble (gentler with reduced motion)
      const u = Math.min(1, pulse.t / PRESS_S);
      const dip = ctx.reducedMotion ? 0.06 : 0.14;
      pulse.k = u >= 1 ? 1 : 1 - dip * Math.cos(u * Math.PI * 1.5) * (1 - u);
      pulse.obj.scale.multiplyScalar(pulse.k);
      if (u >= 1) pulse = null;
    }
    toys.after(dt);
    // every number stays readable on this screen size (V2 3.1)
    const el = world.renderer.domElement;
    keepReadable(world.scene, world.camera, el.clientWidth, el.clientHeight, dt);
    // draw budget (V3 1.4): tiny parts (eyes, beads, rivets) cast no shadow — each caster is one more draw
    // in the shadow pass. Puzzles add pieces as they go, so this looks again twice a second.
    pruneAge += dt;
    if (pruneAge > 0.5) {
      pruneAge = 0;
      pruneShadowCasters(world.scene, STAGE_SHADOW_MIN_R);
    }
    if (consumedAt !== null) {
      latencyMs.push(performance.now() - consumedAt);
      consumedAt = null;
    }
    if (scene.setGlow)
      scene.setGlow(state.core.puzzleHints >= 3 && mod.glowTarget ? mod.glowTarget(state) : null);
    prev = state;
  };
  rt.update = (dt, input, shown = dt) => {
    origUpdate(dt, input);
    draw(shown);
  };
  rt.between = draw;
  return rt;
}
