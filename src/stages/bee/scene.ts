/**
 * 🐝 꿀벌 꽃길 diorama (D74): a round beehive at the back carries the number the bees want; five or six big
 * flowers in front carry the parts. A tapped flower opens wide and the bee hops onto it (tap again: it closes).
 * When the set is full the bee flies the nectar to the hive — right: the hive glows, honey drops and
 * confetti; wrong: the picked flowers shake and close, the bee buzzes back to the hive.
 */

import { CylinderGeometry, Group, Mesh, MeshBasicNodeMaterial, Vector3 } from 'three/webgpu';
import { bakeParts } from '../../engine/geo/merge';
import { ball, ring } from '../../engine/geo/shapes';
import { NumberLabel } from '../../engine/numbers/number-label';
import { toyMaterial } from '../../engine/tsl/materials';
import type { RenderWorld } from '../../engine/world';
import { audio } from '../../infra/audio/audio';
import type { PointerInfo } from '../../scenes/common/controller';
import {
  boxPoints,
  disposeTree,
  fitCameraToPoints,
  hitCylinder,
  hitId,
  mapDiorama,
  stageCamera,
} from '../_shared/diorama';
import { celebrate } from '../_shared/fx';
import { juiceKit } from '../_shared/juice-kit';
import type { StageCtx, StageScene } from '../_shared/module';
import { startStageMap } from '../_shared/stagemap';
import { BEE_LOOKS, BEE_MOODS, dressBee } from './maps';
import { type BeeAction, type BeePuzzle, type BeeState, BUZZ_TICKS, FLY_TICKS } from './rules';

const HIVE = new Vector3(0, 0, -2.6);
const PETAL_COLORS = ['#ff9fc5', '#ffd23f', '#b9a6f2', '#7fc8ff', '#ff9a6b', '#7fe0c0'];

function hiveModel() {
  const g = new Group();
  const tiers = [1.35, 1.2, 0.98, 0.7];
  tiers.forEach((r, i) => {
    const t = new Mesh(ball(r, 28), toyMaterial(i % 2 ? '#ffc83d' : '#ffd86a'));
    t.scale.set(1, 0.55, 1);
    t.position.y = 0.55 + i * 0.62;
    t.castShadow = true;
    g.add(t);
  });
  const door = new Mesh(ball(0.32, 16), toyMaterial('#c98a3c', { finish: 'matte' }));
  door.scale.set(1, 0.8, 0.4);
  door.position.set(0, 0.62, 1.25);
  g.add(door);
  bakeParts(g); // four tiers + door: 5 draws → 1
  const label = new NumberLabel('', { size: 0.9, placeColors: true });
  label.centreOn(0, 1.6, 0, 1.8);
  g.add(label);
  return { g, label };
}

function flowerModel(color: string, value: number) {
  const g = new Group();
  const stem = new Mesh(new CylinderGeometry(0.06, 0.07, 1.0, 8), toyMaterial('#5fcf6a'));
  stem.position.y = 0.5;
  const leaf = new Mesh(ball(0.2, 10), toyMaterial('#6fd87a'));
  leaf.scale.set(1.4, 0.3, 0.7);
  leaf.position.set(0.2, 0.35, 0);
  leaf.rotation.z = 0.5;
  g.add(stem, leaf);
  bakeParts(g);
  // the head tilts toward the child; its petals open wider when the bee visits
  const head = new Group();
  head.position.y = 1.05;
  head.rotation.x = 0.9;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const p = new Mesh(ball(0.3, 12), toyMaterial(color));
    p.scale.set(1, 0.35, 0.65);
    p.position.set(Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42);
    p.rotation.y = -a;
    p.castShadow = true;
    head.add(p);
  }
  const mid = new Mesh(ball(0.3, 14), toyMaterial('#fff2b0'));
  mid.scale.set(1, 0.45, 1);
  head.add(mid);
  bakeParts(head); // six petals + middle open together (the head scales): 7 draws → 1
  g.add(head);
  const label = new NumberLabel(value, { size: 0.62, placeColors: true });
  label.centreOn(0, 1.05, 0, 0.6);
  g.add(label);
  const halo = new Mesh(ring(0.75, 0.05), toyMaterial('#ffffff'));
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.04;
  halo.visible = false;
  g.add(halo);
  return { g, head, label, halo };
}

function beeModel() {
  const g = new Group();
  const body = new Mesh(ball(0.3, 16), toyMaterial('#ffd23f'));
  body.scale.set(1.25, 1, 1);
  const stripe = (x: number) => {
    const s = new Mesh(new CylinderGeometry(0.305, 0.305, 0.08, 16), toyMaterial('#b07a44'));
    s.rotation.z = Math.PI / 2;
    s.position.x = x;
    s.scale.set(1, 1, 1);
    return s;
  };
  const wingMat = new MeshBasicNodeMaterial({ color: '#ffffff', transparent: true, opacity: 0.75 });
  const wings: Mesh[] = [];
  for (const z of [-0.18, 0.18]) {
    const w = new Mesh(ball(0.2, 10), wingMat);
    w.scale.set(1, 0.2, 0.6);
    w.position.set(-0.05, 0.3, z);
    wings.push(w);
  }
  const eye = (z: number) => {
    const e = new Mesh(ball(0.05, 8), toyMaterial('#3b3355'));
    e.position.set(0.33, 0.08, z);
    return e;
  };
  g.add(body, stripe(-0.06), stripe(0.14), ...wings, eye(-0.1), eye(0.1));
  return { g, wings };
}

/** Seconds the last flower breathes in before it sneezes (a wrong sum). */
const SNEEZE = 0.45;

interface FlowerView {
  id: number;
  value: number;
  g: Group;
  head: Group;
  label: NumberLabel;
  halo: Mesh;
  home: Vector3;
  open: number;
}

export function createBeeScene(world: RenderWorld, ctx: StageCtx): StageScene<BeeState, BeeAction> {
  const root = new Group();
  root.name = 'stage-bee';
  world.scene.add(root);
  stageCamera(world, 12, 7, 40, 1);
  const env = startStageMap(world, root, ctx, BEE_MOODS, { radius: 7.2, seed: 'bee' });
  const look = BEE_LOOKS[env.map] as (typeof BEE_LOOKS)[number];
  root.add(mapDiorama(look.shape, look.ground, 7.2, undefined, 'sea'));
  dressBee(env.map, root, env.life);
  const hive = hiveModel();
  hive.g.position.copy(HIVE);
  root.add(hive.g);
  const bee = beeModel();
  root.add(bee.g);
  const field = new Group();
  root.add(field);

  const flowers = new Map<number, FlowerView>();
  const proxies: Mesh[] = [];
  let puzzleRef: BeePuzzle | null = null;
  let cursorId: number | null = null;
  let glowId: number | null = null;
  let t = 0;
  let lastPhase = 'play';
  let tall = false;
  let boost = 1;
  let sneezed = true;
  const beePos = new Vector3(HIVE.x + 1.6, 2.6, HIVE.z + 0.8);
  const beeWant = new Vector3();
  const tmp = new Vector3();

  /** Where flower i of n stands: an arc in front of the hive (two rows on a tall phone). */
  const homeOf = (i: number, n: number, out: Vector3) => {
    if (tall) {
      const perRow = Math.ceil(n / 2);
      const row = i < perRow ? 0 : 1;
      const k = row === 0 ? i : i - perRow;
      const m = row === 0 ? perRow : n - perRow;
      return out.set((k - (m - 1) / 2) * 2.3, 0, row === 0 ? 0.2 : 2.5);
    }
    const u = n === 1 ? 0 : i / (n - 1) - 0.5;
    // the outer ones stand further back: the help card after a miss has the corner in front (V3 7.3)
    return out.set(u * 9.2, 0, 0.85 + Math.cos(u * Math.PI) ** 4 * 0.95);
  };
  const layout = () => {
    const n = flowers.size;
    let i = 0;
    for (const f of flowers.values()) homeOf(i++, n, f.home);
  };

  const build = (p: BeePuzzle) => {
    for (const c of [...field.children]) disposeTree(c);
    flowers.clear();
    proxies.length = 0;
    p.flowers.forEach((f, i) => {
      const m = flowerModel(PETAL_COLORS[i % PETAL_COLORS.length] as string, f.value);
      const proxy = hitCylinder(0.8, 1.9, f.id);
      proxy.position.y = 0.95;
      m.g.add(proxy);
      proxies.push(proxy);
      field.add(m.g);
      flowers.set(f.id, { id: f.id, value: f.value, ...m, home: new Vector3(), open: 0 });
    });
    layout();
    hive.label.set(p.target);
    applyBoost();
  };

  let fitKey = '';
  const applyBoost = () => {
    for (const f of flowers.values()) f.label.scale.setScalar(boost);
    hive.label.scale.setScalar(boost);
  };
  const fitView = () => {
    const key = `${world.camera.aspect.toFixed(3)}|${world.camera.zoom.toFixed(3)}`;
    if (key === fitKey) return;
    fitKey = key;
    tall = world.camera.aspect < 0.8;
    boost = tall ? 1.5 : 1.2;
    layout();
    fitCameraToPoints(
      world,
      [
        ...boxPoints({ x: -1.6, y: 0, z: HIVE.z - 1.4 }, { x: 1.6, y: 3.2, z: HIVE.z + 1.4 }),
        ...(tall
          ? boxPoints({ x: -3.6, y: 0, z: -0.5 }, { x: 3.6, y: 2.0, z: 3.2 })
          : boxPoints({ x: -5.4, y: 0, z: 0.2 }, { x: 5.4, y: 2.0, z: 2.8 })),
      ],
      tall ? 34 : 30,
      tall ? { top: 0.2, bottom: 0.06, side: 0.03 } : { top: 0.22, bottom: 0.06, side: 0.03 },
    );
    applyBoost();
  };

  const juice = juiceKit(ctx, world.camera, { squash: [bee.g] });

  return {
    sync(state, prev, dt) {
      env.update(dt);
      // V2 R6: a tiny hit-stop + camera nudge on right / wrong answers
      t += juice.step(state, prev, dt);
      fitView();
      const p = state.puzzle;
      if (p !== puzzleRef) {
        puzzleRef = p;
        if (p) build(p);
      }
      if (!p) return;
      const phase = state.phase;
      const total = phase === 'fly' ? FLY_TICKS : BUZZ_TICKS;
      const e = phase === 'fly' || phase === 'buzz' ? (total - state.phaseLeft) / 60 : 0;
      if (phase !== lastPhase) {
        if (phase === 'fly') {
          audio.play('tada', { delay: 0.6 });
          tmp.copy(HIVE).setY(2.4);
          celebrate(world, tmp, state.core.streak, false);
          world.particles.emit('droplet', tmp, 24);
        } else if (phase === 'buzz') {
          // the flower breathes in… and sneezes the bee away in a cloud of pollen (V3 7.3)
          audio.play('slide', { pitch: 1.5 });
          audio.play('wrong.pfft', { delay: SNEEZE });
          audio.play('wrong.boing', { delay: SNEEZE + 0.1 });
          sneezed = false;
        }
        lastPhase = phase;
      }
      // the bee: on the last visited flower, home to the hive after a full set, hovering by the hive otherwise
      const last = state.picked[state.picked.length - 1];
      const lastF = last === undefined ? undefined : flowers.get(last);
      if ((phase === 'fly' && e > 0.35) || phase === 'buzz' || !lastF) {
        beeWant.set(HIVE.x + 1.6, 2.6 + Math.sin(t * 2) * 0.2, HIVE.z + 0.8);
        if (phase === 'fly') beeWant.set(HIVE.x, 1.2, HIVE.z + 1.3);
      } else {
        lastF.g.getWorldPosition(beeWant);
        beeWant.y += 1.25;
        beeWant.z += 0.1;
      }
      const nose = phase === 'buzz' ? lastF : undefined;
      if (nose) {
        nose.g.getWorldPosition(tmp);
        if (e < SNEEZE) beeWant.set(tmp.x, tmp.y + 1.5, tmp.z + 0.1);
        else if (!sneezed) {
          sneezed = true;
          tmp.y += 1.1;
          world.particles.emit('sparkle', tmp, 40);
          world.particles.emit('dust', tmp, 24);
        }
      }
      const k = Math.min(1, dt * (ctx.reducedMotion ? 20 : 5));
      beePos.lerp(beeWant, k);
      bee.g.position.copy(beePos);
      bee.g.position.y += ctx.reducedMotion ? 0 : Math.sin(t * 7) * 0.06;
      bee.g.rotation.y = beeWant.x < beePos.x - 0.05 ? Math.PI : 0;
      // tumbling head over heels on the way home
      const roll = nose && e >= SNEEZE && !ctx.reducedMotion ? Math.min(1, (e - SNEEZE) / 0.8) : 0;
      bee.g.rotation.z = roll > 0 && roll < 1 ? roll * Math.PI * 4 : 0;
      const flap = ctx.reducedMotion ? 0 : Math.sin(t * 50) * 0.6;
      for (const w of bee.wings) w.rotation.x = flap * Math.sign(w.position.z);
      // the hive glows a little brighter while the honey comes home
      hive.g.scale.setScalar(phase === 'fly' && e > 0.6 ? 1 + Math.sin((e - 0.6) * 10) * 0.04 : 1);

      for (const f of flowers.values()) {
        const on = state.picked.includes(f.id);
        f.open += ((on ? 1 : 0) - f.open) * Math.min(1, dt * 8);
        const shake =
          phase === 'buzz' && on && !ctx.reducedMotion ? Math.sin(e * 30) * 0.12 * Math.max(0, 1 - e) : 0;
        const lift = cursorId === f.id ? 0.15 : 0;
        f.g.position.set(f.home.x, f.home.y + lift, f.home.z);
        f.g.rotation.z = shake + (ctx.reducedMotion ? 0 : Math.sin(t * 1.3 + f.id) * 0.03);
        // breathing in for the sneeze, then a snap back
        const puff =
          nose === f && !ctx.reducedMotion
            ? e < SNEEZE
              ? (e / SNEEZE) * 0.4
              : -0.3 * Math.max(0, 1 - (e - SNEEZE) * 4)
            : 0;
        f.head.scale.setScalar(1 + f.open * 0.25 + puff);
        f.halo.visible = on;
        const glow = glowId === f.id && phase === 'play' ? 1 + Math.abs(Math.sin(t * 4)) * 0.1 : 1;
        f.g.scale.setScalar((cursorId === f.id ? 1.06 : 1) * glow);
        if (glow > 1 && Math.floor(t * 6) % 4 === 0) {
          f.label.getWorldPosition(tmp);
          world.particles.emit('sparkle', tmp, 2);
        }
      }
    },
    pointer(info: PointerInfo, state, emit) {
      if (info.type !== 'down' || state.phase !== 'play') return;
      const id = hitId(proxies, info.raycaster);
      if (id !== null) {
        audio.play(state.picked.includes(id) ? 'slide' : 'pop', { pitch: 1.3 });
        emit({ t: 'tap', id });
      }
    },
    screenPos(_s, id) {
      const f = flowers.get(id);
      if (!f) return null;
      f.label.getWorldPosition(tmp);
      const v = tmp.project(world.camera);
      return { x: v.x, y: v.y };
    },
    setCursor(id) {
      cursorId = id;
    },
    setGlow(id) {
      glowId = id;
    },
    dispose() {
      env.dispose();
      disposeTree(root);
    },
  };
}
