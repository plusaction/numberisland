/**
 * 🚂 무지개 기차, 🤝 둘이 동시에 (V3 2.2): two tracks side by side on one island — P1 on the left hooks cars
 * into trains that count UP (addition), P2 on the right into trains that count DOWN (subtraction). Each yard
 * is the solo yard, smaller, with its own trains and level. A yard that is through gets floating stars.
 */

import { Group, Mesh } from 'three/webgpu';
import { type CoopState, laneOf, SEATS } from '../../domain/stage/coop';
import type { Seat } from '../../domain/stage/turns';
import { starGeo } from '../../engine/geo/shapes';
import { toyMaterial } from '../../engine/tsl/materials';
import type { RenderWorld } from '../../engine/world';
import type { PointerInfo } from '../../scenes/common/controller';
import { disposeTree, fitCameraToPoints, mapDiorama, stageCamera } from '../_shared/diorama';
import { juiceKit } from '../_shared/juice-kit';
import type { CoopScene, StageCtx } from '../_shared/module';
import { startStageMap } from '../_shared/stagemap';
import { TRAIN_LOOKS, TRAIN_MOODS } from './maps';
import type { TrainAction, TrainState } from './rules';
import { createTrainYard } from './scene';

export function createTrainCoopScene(world: RenderWorld, ctx: StageCtx): CoopScene<TrainState, TrainAction> {
  const root = new Group();
  root.name = 'stage-train-coop';
  world.scene.add(root);
  stageCamera(world, 12.5, 7, 40, 0.8);
  const env = startStageMap(world, root, ctx, TRAIN_MOODS, { radius: 7.6, seed: 'train' });
  const look = TRAIN_LOOKS[env.map] as (typeof TRAIN_LOOKS)[number];
  root.add(mapDiorama(look.shape, look.ground, 7.6, undefined, 'sea'));
  const yards = SEATS.map((seat) => {
    const yard = createTrainYard(world, ctx, look, true);
    yard.group.name = `yard-p${seat}`;
    root.add(yard.group);
    return yard;
  });
  const yardAt = (seat: Seat) => yards[seat - 1] as (typeof yards)[number];

  /** Stars that float round a yard that is through (it waits for the friend). */
  const stars = SEATS.map(() => {
    const g = new Group();
    const mat = toyMaterial('#ffd25a', { finish: 'satin' });
    for (let i = 0; i < 6; i++) g.add(new Mesh(starGeo(0.3, 0.12), mat));
    g.visible = false;
    root.add(g);
    return g;
  });

  let fitKey = '';
  const fitView = () => {
    const key = `${world.camera.aspect.toFixed(3)}|${world.camera.zoom.toFixed(3)}|${yards.map((y) => y.fitKey()).join()}`;
    if (key === fitKey) return;
    fitKey = key;
    const tall = world.camera.aspect < 0.8;
    const k = tall ? 0.42 : 0.52;
    const gap = tall ? 2.7 : 3.5;
    const pts: { x: number; y: number; z: number }[] = [];
    yards.forEach((yard, i) => {
      const x = i === 0 ? -gap : gap;
      yard.group.position.set(x, 0, 0);
      yard.group.scale.setScalar(k);
      for (const p of yard.layout(tall)) pts.push({ x: x + p.x * k, y: p.y * k, z: p.z * k });
      (stars[i] as Group).position.set(x, 0, 0);
    });
    fitCameraToPoints(
      world,
      pts,
      tall ? 36 : 30,
      tall ? { top: 0.3, bottom: 0.08, side: 0.02 } : { top: 0.26, bottom: 0.06, side: 0.02 },
    );
  };

  let t = 0;
  const juice = juiceKit(ctx, world.camera, { squash: yards.map((y) => y.train) });
  return {
    sync(state: CoopState<TrainState>, prev, dt) {
      env.update(dt);
      // the hit-stop follows whichever yard just had a right/wrong answer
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
      for (const seat of SEATS) yardAt(seat).sync(laneOf(state, seat), dt, t);
      fitView();
      stars.forEach((g, i) => {
        if (!g.visible) return;
        g.children.forEach((h, j) => {
          const a = (j / g.children.length) * Math.PI * 2 + (ctx.reducedMotion ? 0 : t * 0.8);
          const bob = ctx.reducedMotion ? 0 : Math.sin(t * 2 + j + i) * 0.25;
          h.position.set(Math.cos(a) * 3, 2.2 + bob, 0.6 + Math.sin(a) * 1.4);
        });
      });
    },
    pointer(info: PointerInfo, state, emit) {
      for (const seat of SEATS) {
        let hit = false;
        yardAt(seat).pointer(info, laneOf(state, seat), (a) => {
          hit = true;
          emit(seat, a);
        });
        if (hit) return;
      }
    },
    screenPos: (_s, seat, id) => yardAt(seat).screenPos(id, world.camera),
    setCursor: (seat, id) => yardAt(seat).setCursor(id),
    setGlow: (seat, id) => yardAt(seat).setGlow(id),
    setWaiting(seat, waiting) {
      const g = stars[seat - 1];
      if (g) g.visible = waiting;
    },
    dispose() {
      env.dispose();
      disposeTree(root);
    },
  };
}
