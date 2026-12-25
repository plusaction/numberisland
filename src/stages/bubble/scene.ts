/**
 * 🫧 비눗방울 공방 diorama (D72): two big soap bubbles float over soap dishes, each carrying a number or a
 * sum on its front. Both bubbles are the SAME size (the size never gives the answer away); between them,
 * lower down, a little pair of twin bubbles with "=" is the choice for "the same". The right bubble pops into
 * sparkles and confetti; a wrong one boings, both bubbles wobble and show what they are really worth.
 */

import { Group } from 'three/webgpu';
import type { RenderWorld } from '../../engine/world';
import type { PointerInfo } from '../../scenes/common/controller';
import { disposeTree, fitCameraToPoints, mapDiorama, stageCamera } from '../_shared/diorama';
import { juiceKit } from '../_shared/juice-kit';
import type { StageCtx, StageScene } from '../_shared/module';
import { startStageMap } from '../_shared/stagemap';
import { createBubbleLane } from './lane';
import { BUBBLE_LOOKS, BUBBLE_MOODS, dressBubble } from './maps';
import type { BubbleAction, BubbleState } from './rules';

export function createBubbleScene(world: RenderWorld, ctx: StageCtx): StageScene<BubbleState, BubbleAction> {
  const root = new Group();
  root.name = 'stage-bubble';
  world.scene.add(root);
  stageCamera(world, 12, 5.5, 40, 2.2);
  const env = startStageMap(world, root, ctx, BUBBLE_MOODS, { radius: 7.2, seed: 'bubble' });
  const look = BUBBLE_LOOKS[env.map] as (typeof BUBBLE_LOOKS)[number];
  root.add(mapDiorama(look.shape, look.ground, 7.2, undefined, 'sea'));
  dressBubble(env.map, root, env.life);
  const lane = createBubbleLane(world, ctx, look);
  root.add(lane.group);

  /** Layout per screen shape: on a tall phone the bubbles sit closer and the numbers grow. */
  let fitKey = '';
  const fitView = () => {
    const key = `${world.camera.aspect.toFixed(3)}|${world.camera.zoom.toFixed(3)}`;
    if (key === fitKey) return;
    fitKey = key;
    const tall = world.camera.aspect < 0.8;
    fitCameraToPoints(
      world,
      lane.layout(tall),
      tall ? 14 : 16,
      tall ? { top: 0.18, bottom: 0.1, side: 0.04 } : { top: 0.2, bottom: 0.08, side: 0.04 },
    );
  };

  let t = 0;
  const juice = juiceKit(ctx, world.camera);

  return {
    sync(state, prev, dt) {
      env.update(dt);
      // V2 R6: a tiny hit-stop + camera nudge on right / wrong answers
      t += juice.step(state, prev, dt);
      fitView();
      lane.sync(state, dt, t);
    },
    pointer(info: PointerInfo, state, emit) {
      if (info.type !== 'down' || state.phase !== 'play') return;
      const id = lane.hit(info.raycaster);
      if (id !== null) emit({ t: 'pick', id });
    },
    screenPos: (_s, id) => lane.screenPos(id, world.camera),
    setCursor: (id) => lane.setCursor(id),
    setGlow: (id) => lane.setGlow(id),
    dispose() {
      env.dispose();
      lane.dispose();
      disposeTree(root);
    },
  };
}
