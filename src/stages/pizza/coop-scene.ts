/**
 * 🍕 피자 가게, 🤝 둘이 동시에 (V3 2.2): two little shops side by side on one island — P1 on the left always
 * BAKES (addition), P2 on the right always PACKS (subtraction). Each shop is the solo shop, smaller, with its
 * own customers and its own level. A shop that is through gets stars that float round it while it waits.
 */

import { Group, Mesh } from 'three/webgpu';
import { type CoopState, laneOf, SEATS } from '../../domain/stage/coop';
import type { Seat } from '../../domain/stage/turns';
import { starGeo } from '../../engine/geo/shapes';
import { toyMaterial } from '../../engine/tsl/materials';
import type { RenderWorld } from '../../engine/world';
import type { PointerInfo } from '../../scenes/common/controller';
import { boxPoints, disposeTree, fitCameraToPoints, mapDiorama, stageCamera } from '../_shared/diorama';
import type { CoopScene, StageCtx } from '../_shared/module';
import { startStageMap } from '../_shared/stagemap';
import { PIZZA_LOOKS, PIZZA_MOODS } from './maps';
import type { PizzaAction, PizzaState } from './rules';
import { createPizzaShop } from './scene';

/** The shop's box in its own coordinates: door on the left to 피자랑 on the right, wall to number keys. */
const SHOP_MIN = { x: -7.6, y: 0, z: -3.3 };
const SHOP_MAX = { x: 5.0, y: 4.6, z: 3.4 };
const SHOP_MID = (SHOP_MIN.x + SHOP_MAX.x) / 2;

export function createPizzaCoopScene(world: RenderWorld, ctx: StageCtx): CoopScene<PizzaState, PizzaAction> {
  const root = new Group();
  root.name = 'stage-pizza-coop';
  world.scene.add(root);
  stageCamera(world, 11.6, 6.6, 42, 1.3);
  const env = startStageMap(world, root, ctx, PIZZA_MOODS);
  const look = PIZZA_LOOKS[env.map] as (typeof PIZZA_LOOKS)[number];
  root.add(mapDiorama(look.shape, look.ground, 7.4));
  const shops = SEATS.map((seat) => {
    const shop = createPizzaShop(world, ctx, look);
    shop.group.name = `shop-p${seat}`;
    root.add(shop.group);
    return shop;
  });
  const shopAt = (seat: Seat) => shops[seat - 1] as (typeof shops)[number];

  /** Stars that float round a shop that is through (it waits for the friend). */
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
    const key = `${world.camera.aspect.toFixed(3)}|${world.camera.zoom.toFixed(3)}`;
    if (key === fitKey) return;
    fitKey = key;
    const tall = world.camera.aspect < 0.8;
    const k = tall ? 0.42 : 0.52;
    const gap = tall ? 2.8 : 3.4;
    const pts: { x: number; y: number; z: number }[] = [];
    shops.forEach((shop, i) => {
      // each shop's middle sits `gap` from the island's centre line
      const x = (i === 0 ? -gap : gap) - SHOP_MID * k;
      shop.group.position.set(x, 0, 0);
      shop.group.scale.setScalar(k);
      for (const p of boxPoints(SHOP_MIN, SHOP_MAX)) pts.push({ x: x + p.x * k, y: p.y * k, z: p.z * k });
      (stars[i] as Group).position.set(i === 0 ? -gap : gap, 0, 0);
    });
    fitCameraToPoints(
      world,
      pts,
      tall ? 18 : 22,
      tall ? { top: 0.3, bottom: 0.08, side: 0.02 } : { top: 0.24, bottom: 0.06, side: 0.02 },
    );
  };

  let t = 0;
  return {
    sync(state: CoopState<PizzaState>, prev, dt) {
      env.update(dt);
      t += dt;
      fitView();
      // the shops' own camera push-in and shake stay inside them: two children share one camera
      for (const seat of SEATS) shopAt(seat).sync(laneOf(state, seat), prev ? laneOf(prev, seat) : null, dt);
      stars.forEach((g, i) => {
        if (!g.visible) return;
        g.children.forEach((h, j) => {
          const a = (j / g.children.length) * Math.PI * 2 + (ctx.reducedMotion ? 0 : t * 0.8);
          const bob = ctx.reducedMotion ? 0 : Math.sin(t * 2 + j + i) * 0.25;
          h.position.set(Math.cos(a) * 3, 2.6 + bob, Math.sin(a) * 1.4);
        });
      });
    },
    pointer(info: PointerInfo, state, emit) {
      // one tap belongs to the shop it lands in (the left half is P1's, the right half P2's)
      for (const seat of SEATS) {
        let hit = false;
        shopAt(seat).pointer(info, laneOf(state, seat), (a) => {
          hit = true;
          emit(seat, a);
        });
        if (hit) return;
      }
    },
    screenPos: (_s, seat, id) => shopAt(seat).screenPos(id, world.camera),
    setCursor: (seat, id) => shopAt(seat).setCursor(id),
    setGlow: (seat, id) => shopAt(seat).setGlow(id),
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
