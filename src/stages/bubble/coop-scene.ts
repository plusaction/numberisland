/**
 * 🫧 비눗방울 공방, 🤝 둘이 동시에 (V3 2.2): the same workshop with two lanes side by side — P1's bubbles on
 * the left, P2's on the right, a row of little soap dishes between them. Each lane is the solo lane, just
 * smaller; each child pops their own bubbles at their own level. A lane that is through gets a ring of
 * floating stars while it waits for the friend (no clock, nothing to compare).
 */

import { Group, Mesh } from 'three/webgpu';
import { type CoopState, laneOf, SEATS } from '../../domain/stage/coop';
import type { Seat } from '../../domain/stage/turns';
import { disc, starGeo } from '../../engine/geo/shapes';
import { toyMaterial } from '../../engine/tsl/materials';
import type { RenderWorld } from '../../engine/world';
import type { PointerInfo } from '../../scenes/common/controller';
import { disposeTree, fitCameraToPoints, mapDiorama, stageCamera } from '../_shared/diorama';
import { juiceKit } from '../_shared/juice-kit';
import type { CoopScene, StageCtx } from '../_shared/module';
import { startStageMap } from '../_shared/stagemap';
import { createBubbleLane } from './lane';
import { BUBBLE_LOOKS, BUBBLE_MOODS } from './maps';
import type { BubbleAction, BubbleState } from './rules';

export function createBubbleCoopScene(
  world: RenderWorld,
  ctx: StageCtx,
): CoopScene<BubbleState, BubbleAction> {
  const root = new Group();
  root.name = 'stage-bubble-coop';
  world.scene.add(root);
  stageCamera(world, 12, 5.5, 40, 2.2);
  const env = startStageMap(world, root, ctx, BUBBLE_MOODS, { radius: 7.2, seed: 'bubble' });
  const look = BUBBLE_LOOKS[env.map] as (typeof BUBBLE_LOOKS)[number];
  root.add(mapDiorama(look.shape, look.ground, 7.2, undefined, 'sea'));
  const lanes = SEATS.map((seat) => {
    const lane = createBubbleLane(world, ctx, look, seat);
    lane.group.name = `lane-p${seat}`;
    root.add(lane.group);
    return lane;
  });
  const laneAt = (seat: Seat) => lanes[seat - 1] as (typeof lanes)[number];

  // the line between the two workshops: little soap dishes in a row, front to back
  const divider = new Group();
  const dishMat = toyMaterial(look.stand, { finish: 'matte' });
  for (let i = 0; i < 5; i++) {
    const d = new Mesh(disc(0.22, 0.08, 14), dishMat);
    d.position.set(0, 0.04, -1.6 + i * 0.9);
    divider.add(d);
  }
  root.add(divider);

  /** Stars that float round a lane that is through (it waits for the friend). */
  const hearts = SEATS.map(() => {
    const g = new Group();
    const mat = toyMaterial('#ffd25a', { finish: 'satin' });
    for (let i = 0; i < 6; i++) g.add(new Mesh(starGeo(0.34, 0.14), mat));
    g.visible = false;
    root.add(g);
    return g;
  });

  let fitKey = '';
  const fitView = () => {
    const key = `${world.camera.aspect.toFixed(3)}|${world.camera.zoom.toFixed(3)}`;
    if (key === fitKey) return;
    fitKey = key;
    const tall = world.camera.aspect < 0.8;
    // two lanes share the island: each is the solo lane, smaller, moved to its side
    const k = tall ? 0.56 : 0.7;
    const off = tall ? 2.05 : 3.75;
    const pts: { x: number; y: number; z: number }[] = [];
    lanes.forEach((lane, i) => {
      const x = i === 0 ? -off : off;
      lane.group.position.set(x, 0, 0);
      lane.group.scale.setScalar(k);
      for (const p of lane.layout(tall)) pts.push({ x: x + p.x * k, y: p.y * k, z: p.z * k });
    });
    hearts.forEach((h, i) => {
      h.position.set(i === 0 ? -off : off, 0, 0);
    });
    fitCameraToPoints(
      world,
      pts,
      tall ? 14 : 16,
      // a phone keeps its top third for the two goal cards
      tall ? { top: 0.3, bottom: 0.12, side: 0.03 } : { top: 0.22, bottom: 0.1, side: 0.03 },
    );
  };

  let t = 0;
  const juice = juiceKit(ctx, world.camera);

  return {
    sync(state: CoopState<BubbleState>, prev, dt) {
      env.update(dt);
      // the hit-stop follows whichever lane just had a right/wrong answer
      let step = dt;
      for (const seat of SEATS) {
        const s = laneOf(state, seat);
        const p = prev ? laneOf(prev, seat) : null;
        if (p && (s.core.correct !== p.core.correct || s.core.wrong !== p.core.wrong)) {
          step = juice.step(s, p, dt);
          break;
        }
      }
      if (step === dt) step = juice.step(state.lanes[0], prev?.lanes[0] ?? null, dt);
      t += step;
      fitView();
      for (const seat of SEATS) laneAt(seat).sync(laneOf(state, seat), dt, t);
      hearts.forEach((g, i) => {
        if (!g.visible) return;
        g.children.forEach((h, j) => {
          const a = (j / g.children.length) * Math.PI * 2 + (ctx.reducedMotion ? 0 : t * 0.8);
          h.position.set(
            Math.cos(a) * 3.2,
            2.2 + (ctx.reducedMotion ? 0 : Math.sin(t * 2 + j + i) * 0.3),
            Math.sin(a) * 1.2,
          );
        });
      });
    },
    pointer(info: PointerInfo, state, emit) {
      if (info.type !== 'down') return;
      for (const seat of SEATS) {
        if (laneOf(state, seat).phase !== 'play') continue;
        const id = laneAt(seat).hit(info.raycaster);
        if (id !== null) {
          emit(seat, { t: 'pick', id });
          return;
        }
      }
    },
    screenPos: (_s, seat, id) => laneAt(seat).screenPos(id, world.camera),
    setCursor: (seat, id) => laneAt(seat).setCursor(id),
    setGlow: (seat, id) => laneAt(seat).setGlow(id),
    setWaiting(seat, waiting) {
      const g = hearts[seat - 1];
      if (g) g.visible = waiting;
    },
    dispose() {
      env.dispose();
      disposeTree(root);
    },
  };
}
