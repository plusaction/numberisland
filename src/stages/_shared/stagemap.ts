/**
 * Per-stage map setup (D62): applies the map's mood (sky, sun, fog), owns its living things, and puts the
 * island's mood back when the stage ends. Scenes call `env.update(dt)` every frame and `env.dispose()`.
 */

import type { Fog, Group } from 'three/webgpu';
import { clampMap } from '../../domain/maps';
import { type Point3, SightFade } from '../../engine/fx/occlusion';
import { Life } from '../../engine/life/life';
import { rainbowDress } from '../../engine/rainbow/dress';
import { type Grade, type Mood, OPEN_SKY_GRADE, type RenderWorld } from '../../engine/world';
import { framedPoints } from './diorama';
import type { StageCtx } from './module';

const ORIGIN: readonly Point3[] = [{ x: 0, y: 0.5, z: 0 }];

export interface StageMapEnv {
  /** Map index 0–4. */
  map: number;
  life: Life;
  update(dt: number): void;
  dispose(): void;
}

export function startStageMap(
  world: RenderWorld,
  root: Group,
  ctx: StageCtx,
  moods: readonly Mood[],
  /** Rainbow-island stages: the shared dress around the island (V2 Phase 4), given the island top's radius. */
  rainbow?: { radius: number; seed: string } | null,
  /**
   * Under a bright open sky (the rainbow sea, the cloud city) pastels wash out: these get a deeper look (V3).
   * A place with its own light (under the sea) passes its grade.
   */
  graded: boolean | Readonly<Grade> = !!rainbow,
): StageMapEnv {
  const map = clampMap(ctx.map ?? 0);
  const dress = rainbow
    ? rainbowDress({
        radius: rainbow.radius,
        low: world.tier === 'low',
        calm: ctx.reducedMotion,
        foam: false,
        meadowTier: world.tier,
        seed: `${rainbow.seed}:${map}`,
        emit: (at, n) => world.particles.emit('sparkle', at, n),
      })
    : null;
  if (dress) root.add(dress.group);
  if (graded) world.setGrade(graded === true ? OPEN_SKY_GRADE : graded);
  const mood = moods[map];
  if (mood) world.setMood(mood);
  const life = new Life({ low: world.tier === 'low', calm: ctx.reducedMotion });
  root.add(life.group);
  // floating props a map registered with `life.keepClear` fade while between the camera and the play area
  let fade: SightFade | null = null;
  return {
    map,
    life,
    update: (dt) => {
      life.update(dt);
      dress?.update(dt);
      // the play area is never in the fog (D69): a camera pulled far back to fit a wide layout used to
      // see everything through a milky haze. The map's own fog only starts past the play area.
      const fog = world.scene.fog as Fog | null;
      const d = world.camera.position.length();
      if (fog && fog.near < d + 6) {
        fog.near = d + 6;
        fog.far = Math.max(fog.far, fog.near + 50);
      }
      if (!fade && life.clear.length) fade = new SightFade(life.clear, { radius: 0.9, near: 3 });
      fade?.update(dt, world.camera.position, framedPoints(world) ?? ORIGIN);
    },
    dispose: () => {
      fade?.dispose();
      dress?.dispose();
      // grade first, so the mood's own values come back exactly
      if (graded) world.setGrade(null);
      world.clearMood();
    },
  };
}
