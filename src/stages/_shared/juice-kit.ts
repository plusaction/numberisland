/**
 * Shared "손맛" for stages that had none of their own (V2 R6): a right answer gives a tiny hit-stop and a
 * small camera nudge, a wrong one a slightly bigger wobble. Driven only by the round's counters (correct /
 * wrong went up), so every stage gets it the same way. Respects reduced motion and the shake slider.
 */
import type { Camera } from 'three/webgpu';
import { HitStop, Shake } from '../../engine/fx/juice';
import type { StageCtx } from './module';

interface Counted {
  core: { correct: number; wrong: number };
}

export interface JuiceKit {
  /** Call once per frame with the stage state: returns the visual dt (0 during a hit-stop). */
  step(state: Counted, prev: Counted | null, dt: number): number;
}

export function juiceKit(
  ctx: StageCtx,
  camera: Camera,
  opts: { goodMs?: number; good?: number; bad?: number } = {},
): JuiceKit {
  const hit = new HitStop();
  const shake = new Shake(!ctx.reducedMotion && ctx.shakeIntensity > 0);
  let off = { x: 0, y: 0 };
  let setX = Number.NaN;
  let setY = Number.NaN;
  return {
    step(state, prev, dt) {
      if (prev) {
        if (state.core.correct > prev.core.correct) {
          hit.trigger(opts.goodMs ?? 45);
          shake.add((opts.good ?? 0.18) * ctx.shakeIntensity);
        }
        if (state.core.wrong > prev.core.wrong) shake.add((opts.bad ?? 0.4) * ctx.shakeIntensity);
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
      return hit.filter(dt);
    },
  };
}
