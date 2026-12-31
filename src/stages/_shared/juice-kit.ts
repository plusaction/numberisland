/**
 * Shared "손맛" for stages that had none of their own (V2 R6): a right answer gives a tiny hit-stop and a
 * small camera nudge, a wrong one a slightly bigger wobble. Driven only by the round's counters (correct /
 * wrong went up), so every stage gets it the same way. Respects reduced motion and the shake slider.
 *
 * V3 0.3: the stage's hero toys (`squash`) also spring — a right answer stretches them up and lets them
 * bounce, a wrong one squashes them flat for a moment (volume-preserving, F3). Hero toys must be objects
 * whose scale the scene does not animate every frame (their scale at the first frame is their rest size).
 * Stages that time their own wrong moment (the frog lands on a pad later) call `wobble()` themselves.
 */
import type { Camera, Object3D, PerspectiveCamera } from 'three/webgpu';
import { HitStop, Shake, Spring, squashScale } from '../../engine/fx/juice';
import type { StageCtx } from './module';

interface Counted {
  core: { correct: number; wrong: number; streak?: number };
}

export interface JuiceKitOptions {
  goodMs?: number;
  good?: number;
  bad?: number;
  /** Hero toys that bounce on a right answer and squash on a wrong one. */
  squash?: readonly Object3D[];
  /** React to the round counters (default true). Off: only `wobble()` / `cheer()` move things. */
  auto?: boolean;
}

export interface JuiceKit {
  /** Call once per frame with the stage state: returns the visual dt (0 during a hit-stop). */
  step(state: Counted, prev: Counted | null, dt: number): number;
  /** A wrong moment the stage times itself: camera wobble + hero squash. */
  wobble(): void;
  /** A right moment the stage times itself: tiny hit-stop, nudge + hero stretch. */
  cheer(): void;
}

/** Spring kicks (value units per second; peak ≈ kick / sqrt(stiffness)), scaled by SQUASH_AMP: about +8% / −10%. */
const KICK_GOOD = 2.6;
const KICK_BAD = -3.2;
const SQUASH_AMP = 0.5;
/** The view leans in on a right answer (a little more in a streak) and back on a wrong one (v4.1): 1–3 % of zoom. */
const LEAN_GOOD = 0.32;
const LEAN_STREAK = 0.09;
const LEAN_BAD = -0.2;

export function juiceKit(ctx: StageCtx, camera: Camera, opts: JuiceKitOptions = {}): JuiceKit {
  const hit = new HitStop();
  const shake = new Shake(!ctx.reducedMotion && ctx.shakeIntensity > 0);
  const heroes = (opts.squash ?? []).map((o) => ({
    o,
    base: null as null | { x: number; y: number; z: number },
  }));
  const spring = new Spring(0, 260, 11);
  const squashing = heroes.length > 0 && !ctx.reducedMotion;
  const auto = opts.auto ?? true;
  let off = { x: 0, y: 0 };
  let setX = Number.NaN;
  let setY = Number.NaN;
  const cheer = () => {
    hit.trigger(opts.goodMs ?? 45);
    shake.add((opts.good ?? 0.18) * ctx.shakeIntensity);
    if (squashing) spring.impulse(KICK_GOOD);
  };
  const wobble = () => {
    shake.add((opts.bad ?? 0.4) * ctx.shakeIntensity);
    if (squashing) spring.impulse(KICK_BAD);
  };
  return {
    step(state, prev, dt) {
      if (prev && auto) {
        if (state.core.correct > prev.core.correct) cheer();
        if (state.core.wrong > prev.core.wrong) wobble();
      }
      // the stage may have re-aimed the camera (a resize): then that is the new rest position
      const p = camera.position;
      const baseX = p.x === setX ? p.x - off.x : p.x;
      const baseY = p.y === setY ? p.y - off.y : p.y;
      off = shake.update(dt);
      p.x = baseX + off.x;
      p.y = baseY + off.y;
      setX = p.x;
      setY = p.y;
      const vdt = hit.filter(dt);
      if (squashing) {
        const s = squashScale(spring.update(Math.min(vdt, 1 / 30)) * SQUASH_AMP);
        for (const h of heroes) {
          h.base ??= { x: h.o.scale.x, y: h.o.scale.y, z: h.o.scale.z };
          h.o.scale.set(h.base.x * s.x, h.base.y * s.y, h.base.z * s.z);
        }
      }
      return vdt;
    },
    wobble,
    cheer,
  };
}

/**
 * The view answers too, in every game (v4.1): it leans in a little on a right answer — a little more in a streak —
 * and back on a wrong one, then settles. Off with reduced motion and with the shake slider at 0.
 */
export function viewLean(ctx: StageCtx, cam: PerspectiveCamera) {
  const spring = new Spring(0, 150, 15);
  const on = !ctx.reducedMotion && ctx.shakeIntensity > 0;
  let off = 1;
  /**
   * Only the finished projection is scaled, never `cam.zoom`: seven games fit their camera to the zoom and pulled
   * back against every lean, and a zoom left behind by leaving mid-lean added up from game to game.
   */
  const rest = () => {
    if (off === 1) return;
    off = 1;
    cam.updateProjectionMatrix();
  };
  return {
    /** Before the scene is moved: the camera as it stands, for everything that measures by it. */
    rest,
    /** After it: this picture's lean. */
    lean(state: Counted, prev: Counted | null, dt: number) {
      if (!on) return;
      if (prev && state.core.correct > prev.core.correct)
        spring.impulse((LEAN_GOOD + LEAN_STREAK * Math.min(4, state.core.streak ?? 0)) * ctx.shakeIntensity);
      if (prev && state.core.wrong > prev.core.wrong) spring.impulse(LEAN_BAD * ctx.shakeIntensity);
      if (spring.settled) return;
      off = 1 + spring.update(Math.min(dt, 1 / 30));
      const m = cam.projectionMatrix.elements;
      m[0] *= off;
      m[5] *= off;
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    },
  };
}
