/**
 * ⚖️ 시소 저울 diorama (D64): a toy balance on a post. The left pan carries the left side (6 + 3: two
 * weights; 9 − 4: a weight with a balloon pulling −4 up), the right pan carries one weight and an empty
 * spot. The beam leans to the heavier side and swings on a spring. A picked weight flies onto the spot (a light
 * one stays when a second one can finish the job: the pan makes room and shows a new spot);
 * the right one swings the beam flat with a "같다!" sparkle, a wrong one tips it and the weight hops back.
 */

import { CylinderGeometry, Group, Mesh, RingGeometry, Vector3 } from 'three/webgpu';
import { ball, disc, roundedBox } from '../../engine/geo/shapes';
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
import { dressScale, SCALE_LOOKS, SCALE_MOODS } from './maps';
import {
  LEVEL_TICKS,
  leftValue,
  rightValue,
  type ScaleAction,
  type ScalePuzzle,
  type ScaleState,
  TIP_TICKS,
} from './rules';

const WEIGHT_COLORS = ['#ff9fc5', '#ffd23f', '#b9a6f2', '#7fe0c0'];
const PIVOT = new Vector3(0, 3.1, -1.2);
const ARM = 3.1;
const HANG = 1.5;
/** Two weights on one pan: how far apart, and how much wider the plate is for them. */
const PAIR_GAP = 1.24;
const PAIR_WIDE = 1.2;
const SHELF_Z = 3.6;
/** Seconds a picked weight takes to fly onto the pan. */
const FLY = 0.5;

/** A toy weight: a coloured drum with a knob, a little bigger for bigger numbers; number on a badge. */
function weightModel(value: number, color: string) {
  const g = new Group();
  const r = 0.34 + Math.min(0.14, value * 0.01);
  const drum = new Mesh(new CylinderGeometry(r, r * 1.05, 0.5, 20), toyMaterial(color));
  drum.position.y = 0.25;
  drum.castShadow = true;
  const knob = new Mesh(ball(0.12, 10), toyMaterial(color));
  knob.position.y = 0.58;
  g.add(drum, knob);
  const label = new NumberLabel(value, { size: 0.56, placeColors: true });
  // a little below the middle: the plate is as big as the drum, so centred it hid the whole weight
  label.centreOn(0, 0.08, 0, r + 0.25);
  g.add(label);
  return { g, label, r };
}

/** One pan on three strings (stays level; it is placed at the beam end every frame). */
function panModel(color: string) {
  const g = new Group();
  const plate = new Mesh(disc(1.05, 0.12, 28), toyMaterial(color));
  plate.receiveShadow = true;
  plate.castShadow = true;
  g.add(plate);
  // strings at the left, right and back of the plate — none in front, where the numbers are (D67)
  for (const a of [0, Math.PI, -Math.PI / 2]) {
    // from the plate's rim up to the hook above its middle
    const from = new Vector3(Math.cos(a) * 0.85, 0.06, Math.sin(a) * 0.85);
    const dir = new Vector3(0, HANG, 0).sub(from);
    const str = new Mesh(new CylinderGeometry(0.015, 0.015, dir.length(), 4), toyMaterial('#fffaf0'));
    str.position.copy(from).addScaledVector(dir, 0.5);
    str.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize());
    g.add(str);
  }
  return g;
}

interface WeightView {
  id: number;
  value: number;
  g: Group;
  label: NumberLabel;
  proxy: Mesh;
  home: Vector3;
  /** 0 on the shelf … 1 on the pan. */
  up: number;
  /** Its place on the pan now (slides over when another weight comes). */
  x: number;
}

export function createScaleScene(world: RenderWorld, ctx: StageCtx): StageScene<ScaleState, ScaleAction> {
  const root = new Group();
  root.name = 'stage-scale';
  world.scene.add(root);
  stageCamera(world, 12.8, 7.4, 40, 1.6);
  /** Fit the scale + weight shelf to the screen (D65); numbers grow on narrow screens. */
  let fitKey = '';
  let boost = 1;
  let arm = ARM;
  let shelfGap = 1.6;
  const applyBoost = () => {
    root.traverse((o) => {
      if (o instanceof NumberLabel) o.scale.setScalar(boost);
    });
  };
  const fitView = () => {
    const key = `${world.camera.aspect.toFixed(3)}|${world.camera.zoom.toFixed(3)}|${weights.size}`;
    if (key === fitKey) return;
    fitKey = key;
    const tall = world.camera.aspect < 0.8;
    // tall phones: a shorter beam, so the pans (and their numbers) can be drawn bigger
    arm = tall ? 2.2 : ARM;
    // the shelf weights spread wider on a phone, so their big numbers never touch
    const n = weights.size;
    shelfGap = !tall ? 1.6 : n > 3 ? 1.7 : 2.0;
    let i = 0;
    for (const w of weights.values()) w.home.x = (i++ - (n - 1) / 2) * shelfGap;
    beam.scale.x = arm / ARM;
    const shelfEnd = Math.max(2.3, ((n - 1) / 2) * shelfGap + 0.5);
    fitCameraToPoints(
      world,
      [
        // the beam, the pans and the pivot post (back), the weight shelf (front)
        ...boxPoints({ x: -(arm + 1.1), y: 0.6, z: -2.3 }, { x: arm + 1.1, y: 4.5, z: -0.1 }),
        ...boxPoints({ x: -shelfEnd, y: 0, z: 3.0 }, { x: shelfEnd, y: 1.5, z: 4.2 }),
      ],
      // a little steeper and tighter (D71): the scale fills the screen and the weights on the pans show
      tall ? 40 : 36,
      tall ? { top: 0.15, bottom: 0.1, side: 0.02 } : { top: 0.18, bottom: 0.06, side: 0.02 },
    );
    boost = tall ? 1.5 : 1.25;
    applyBoost();
  };
  const env = startStageMap(world, root, ctx, SCALE_MOODS, { radius: 7.2, seed: 'scale' });
  const look = SCALE_LOOKS[env.map] as (typeof SCALE_LOOKS)[number];
  root.add(mapDiorama(look.shape, look.ground, 7.2, undefined, 'sea')); // in the rainbow island's sea (D67)
  dressScale(env.map, root, env.life);

  // the stand: a post on a round foot, a cap on top
  const foot = new Mesh(disc(1.1, 0.25, 24), toyMaterial(look.post));
  foot.position.set(PIVOT.x, 0.12, PIVOT.z);
  const post = new Mesh(new CylinderGeometry(0.2, 0.28, PIVOT.y, 14), toyMaterial(look.post));
  post.position.set(PIVOT.x, PIVOT.y / 2, PIVOT.z);
  post.castShadow = true;
  const cap = new Mesh(ball(0.32, 16), toyMaterial(look.beam));
  cap.position.copy(PIVOT);
  root.add(foot, post, cap);
  const beam = new Group();
  beam.position.copy(PIVOT);
  const bar = new Mesh(roundedBox(ARM * 2 + 0.5, 0.26, 0.34, 0.1), toyMaterial(look.beam));
  bar.castShadow = true;
  beam.add(bar);
  for (const sx of [-1, 1]) {
    const hook = new Mesh(ball(0.14, 10), toyMaterial(look.post));
    hook.position.set(sx * ARM, -0.08, 0);
    beam.add(hook);
  }
  root.add(beam);
  const panL = panModel('#fff6e0');
  const panR = panModel('#fff6e0');
  root.add(panL, panR);
  const plateR = panR.children[0] as Mesh; // grows wider when a third weight is to stand on it
  // the empty spot on the right pan
  const spot = new Mesh(new RingGeometry(0.34, 0.46, 28).rotateX(-Math.PI / 2), toyMaterial('#ff6fa8'));
  spot.position.set(PAIR_GAP / 2, 0.08, 0);
  panR.add(spot);
  // the "=" / "≠" between them: a flat level bubble that turns green when level
  const levelDot = new Mesh(ball(0.16, 12), toyMaterial('#ffd23f'));
  levelDot.position.set(0, 0.24, 0.2);
  beam.add(levelDot);

  const leftG = new Group();
  const rightG = new Group();
  panL.add(leftG);
  panR.add(rightG);
  const shelf = new Group();
  root.add(shelf);
  const weights = new Map<number, WeightView>();
  const proxies: Mesh[] = [];
  let puzzleRef: ScalePuzzle | null = null;
  let cursorId: number | null = null;
  let glowId: number | null = null;
  let t = 0;
  let angle = 0;
  let angVel = 0;
  let wasOn = 0;
  let cWeight: ReturnType<typeof weightModel> | null = null;
  /** One-shot moments of this pick: landed on the pan, hopped back off. */
  let landedFx = false;
  let backFx = false;
  let balloon: Group | null = null;
  const tmp = new Vector3();
  const endL = new Vector3();
  const endR = new Vector3();

  const build = (p: ScalePuzzle) => {
    for (const c of [...leftG.children, ...rightG.children, ...shelf.children]) disposeTree(c);
    weights.clear();
    proxies.length = 0;
    balloon = null;
    // left pan: a and b as weights (+), or a with a balloon lifting b (−)
    const wa = weightModel(p.a, '#7fc8ff');
    // two numbers side by side: a wider plate, so they never touch
    const apart = PAIR_GAP / 2;
    (panL.children[0] as Mesh).scale.x = p.op === '+' ? PAIR_WIDE : 1;
    wa.g.position.set(p.op === '+' ? -apart : 0, 0.06, 0);
    leftG.add(wa.g);
    if (p.op === '+') {
      const wb = weightModel(p.b, '#ffb27a');
      wb.g.position.set(apart, 0.06, 0);
      leftG.add(wb.g);
    } else {
      const b = new Group();
      const orb = new Mesh(ball(0.42, 16), toyMaterial('#7fc8ff', { rimStrength: 0.4 }));
      orb.scale.set(1, 1.15, 1);
      orb.position.y = 2.1;
      const str = new Mesh(new CylinderGeometry(0.012, 0.012, 1.4, 4), toyMaterial('#fffaf0'));
      str.position.y = 1.1;
      const lab = new NumberLabel(`-${p.b}`, { size: 0.5, placeColors: true });
      lab.position.set(0, 2.15, 0.5);
      b.add(orb, str, lab);
      b.position.set(0.55, 0.3, 0);
      leftG.add(b);
      balloon = b;
    }
    const wc = weightModel(p.c, '#c9a6ff');
    wc.g.position.set(-apart, 0.06, 0);
    rightG.add(wc.g);
    const n = p.weights.length;
    p.weights.forEach((w, i) => {
      const m = weightModel(w.value, WEIGHT_COLORS[w.color] ?? '#ffd23f');
      const home = new Vector3((i - (n - 1) / 2) * shelfGap, 0.05, SHELF_Z);
      m.g.position.copy(home);
      const proxy = hitCylinder(0.7, 1.6, w.id);
      proxy.position.y = 0.6;
      m.g.add(proxy);
      proxies.push(proxy);
      shelf.add(m.g);
      weights.set(w.id, { id: w.id, value: w.value, g: m.g, label: m.label, proxy, home, up: 0, x: 0.5 });
    });
    wasOn = 0;
    cWeight = wc;
  };

  const juice = juiceKit(ctx, world.camera, { squash: [leftG, rightG] });

  return {
    sync(state, prev, dt) {
      env.update(dt);
      // V2 R6: a tiny hit-stop + camera nudge on right / wrong answers
      t += juice.step(state, prev, dt);
      const p = state.puzzle;
      if (p !== puzzleRef) {
        puzzleRef = p;
        if (p) {
          build(p);
          applyBoost();
        }
      }
      fitView();
      if (!p) return;
      const L = leftValue(p);
      const total = state.phase === 'level' ? LEVEL_TICKS : TIP_TICKS;
      const e = state.phase === 'play' ? 0 : (total - state.phaseLeft) / 60;
      // a picked weight flies to its place and stays; after a wrong one the last pick hops back
      const back = state.phase === 'tip' && e > 1.7;
      const on = back ? state.on.slice(0, -1) : state.on;
      if (state.on.length > wasOn) {
        landedFx = false;
        backFx = false;
        audio.play('whoosh');
      } else if (state.on.length < wasOn && state.phase === 'play' && !backFx) audio.play('pop');
      wasOn = state.on.length;
      // the known weight, the ones put on, and (in play) the place for the next
      const slots = 1 + on.length + (state.phase === 'play' ? 1 : 0);
      const full = slots > 2;
      const gap = full ? 0.92 : PAIR_GAP;
      const slotX = (i: number) => (i - (Math.max(2, slots) - 1) / 2) * gap;
      const ease = ctx.reducedMotion ? 1 : Math.min(1, dt * 10);
      if (cWeight) {
        cWeight.g.position.x += (slotX(0) - cWeight.g.position.x) * ease;
        cWeight.label.scale.setScalar(full ? Math.min(boost, 1.25) : boost);
      }
      const wide = plateR.scale.x + ((full ? 1.32 : PAIR_WIDE) - plateR.scale.x) * ease;
      plateR.scale.set(wide, 1, 1);
      for (const w of weights.values())
        w.up = Math.max(0, Math.min(1, w.up + (on.includes(w.id) ? dt : -dt) / FLY));
      const landed = on.filter((id) => weights.get(id)?.up === 1);
      const last = on[on.length - 1];
      const onPan = last !== undefined && landed.includes(last);
      const R = rightValue(p, landed);
      const diff = R - L;
      const lean = Math.max(-0.3, Math.min(0.3, (diff / Math.max(4, L)) * 0.9));
      const want = state.phase === 'level' && onPan ? 0 : -lean;
      // the beam swings on a spring (calm and short with reduced motion)
      const k = ctx.reducedMotion ? 60 : 22;
      const damp = ctx.reducedMotion ? 14 : 3.2;
      angVel += ((want - angle) * k - angVel * damp) * Math.min(dt, 1 / 30);
      angle += angVel * Math.min(dt, 1 / 30);
      beam.rotation.z = angle;
      endL.set(-arm, 0, 0).applyEuler(beam.rotation).add(PIVOT);
      endR.set(arm, 0, 0).applyEuler(beam.rotation).add(PIVOT);
      panL.position.set(endL.x, endL.y - HANG, endL.z);
      panR.position.set(endR.x, endR.y - HANG, endR.z);
      if (balloon) balloon.rotation.z = ctx.reducedMotion ? 0 : Math.sin(t * 1.3) * 0.08;
      const isLevel = Math.abs(diff) === 0 && onPan;
      levelDot.material = toyMaterial(isLevel ? '#5fd38a' : '#ffd23f');

      // one-shot moments
      if (onPan && !landedFx) {
        landedFx = true;
        audio.play('pizza.box');
        if (state.phase === 'level') {
          // "똑같다!": a fanfare and a puff of confetti from BOTH pans (the two sides are the same)
          audio.play('tada', { delay: 0.25 });
          panR.getWorldPosition(tmp);
          celebrate(world, tmp.setY(tmp.y + 0.8), state.core.streak, false);
          panL.getWorldPosition(tmp);
          world.particles.emit('confetti', tmp.setY(tmp.y + 0.8), 40);
          world.particles.emit('sparkle', PIVOT, 30);
        } else if (state.phase === 'tip') {
          // a funny miss: the beam bonks down hard and the weight boings off, tumbling home
          audio.play('wrong.boing', { delay: 0.2 });
          audio.play('slide', { delay: 0.45, pitch: Math.sign(-lean) > 0 ? 1.2 : 0.8 });
          angVel += ctx.reducedMotion ? 0 : -Math.sign(lean) * 1.4;
        }
      }
      if (back && !backFx) {
        backFx = true;
        audio.play('pop');
      }

      panR.updateMatrixWorld();
      for (const [id, w] of weights) {
        const i = on.indexOf(id);
        if (i >= 0) w.x = w.up === 0 ? slotX(i + 1) : w.x + (slotX(i + 1) - w.x) * ease;
        const lift = cursorId === id && w.up === 0 ? 0.18 + Math.sin(t * 6) * 0.05 : 0;
        // an arc from the shelf to its place on the right pan, and the same way back
        tmp.set(w.x, 0.06, 0).applyMatrix4(panR.matrixWorld);
        w.g.position.lerpVectors(w.home, tmp, w.up);
        w.g.position.y += lift + Math.sin(Math.PI * w.up) * 1.5;
        // on the shelf a bigger number hangs lower (the weight's knob stays in sight); on the pan all are in line
        const size = full && w.up > 0 ? Math.min(boost, 1.25) : boost;
        w.label.scale.setScalar(size);
        w.label.position.y = 0.08 - Math.max(0, size - 1) * 0.75 * (1 - w.up);
        const tumbling = back && id === state.on[state.on.length - 1] && w.up > 0;
        w.g.rotation.z = tumbling && !ctx.reducedMotion ? (1 - w.up) * Math.PI * 2 : 0;
        const glow = glowId === id && w.up === 0 ? 1 + Math.abs(Math.sin(t * 4)) * 0.12 : 1;
        w.g.scale.setScalar((cursorId === id ? 1.08 : 1) * glow);
        if (glow > 1 && Math.floor(t * 6) % 4 === 0) {
          w.label.getWorldPosition(tmp);
          world.particles.emit('sparkle', tmp, 2);
        }
      }
      spot.visible = state.phase === 'play' || !onPan;
      spot.position.x = slotX(state.phase === 'play' ? on.length + 1 : Math.max(1, on.length));
      spot.scale.setScalar(ctx.reducedMotion ? 1 : 1 + Math.sin(t * 3) * 0.08);
    },
    pointer(p: PointerInfo, state, emit) {
      if (p.type !== 'down' || state.phase !== 'play') return;
      const id = hitId(proxies, p.raycaster);
      if (id !== null) emit({ t: 'put', id });
    },
    screenPos(_s, id) {
      const w = weights.get(id);
      if (!w) return null;
      w.label.getWorldPosition(tmp);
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
