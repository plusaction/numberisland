/**
 * 🍎 과일 가게 10상자 diorama (D64): a shop counter with crates of ten on the left and a tray with two
 * ten-frames for loose fruit on the right, a big empty crate key in front ("10개 묶기 / 상자 열기"), price
 * tags to tap, and a cat customer. Every fruit is one instance of one mesh; each frame places it from the
 * counter state plus the current show (arrive, pack ten into a crate, open a crate, hand the order over).
 */

import { Group, InstancedMesh, Matrix4, Mesh, Quaternion, RingGeometry, Vector3 } from 'three/webgpu';
import { ball, roundedBox } from '../../engine/geo/shapes';
import { sittingCat } from '../../engine/life/critters';
import { NumberLabel } from '../../engine/numbers/number-label';
import { PALETTE } from '../../engine/palette';
import { toyMaterial, woodMaterial } from '../../engine/tsl/materials';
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
import { dressFruit, FRUIT_LOOKS, FRUIT_MOODS } from './maps';
import {
  ARRIVE_TICKS,
  type FruitAction,
  type FruitPuzzle,
  type FruitState,
  GIVE_TICKS,
  OOPS_TICKS,
  PACK_ID,
  PACK_TICKS,
  SOLD_TICKS,
} from './rules';

const TOP = 1.0;
const MAX_CRATES = 10;
const MAX_LOOSE = 20;
const FRUIT_R = 0.17;
const CUSTOMER = new Vector3(-5.7, 0, -0.4);
/** On tall phones the cat waits behind the counter's left end. */
const CUSTOMER_TALL = new Vector3(-3.9, 0, -3.6);
const KEY_POS = new Vector3(4.2, 0, 1.9);
const TAG_Z = 2.3;

/** Where crate i sits (two rows of five on the left of the counter). */
function crateSlot(i: number, out: Vector3) {
  return out.set(-4.0 + (i % 5) * 0.95, TOP, -2.2 + Math.floor(i / 5) * 0.95);
}
/** Fruit k (0..9) inside a crate at `c`: two rows of five. */
function crateFruit(c: Vector3, k: number, out: Vector3) {
  return out.set(c.x - 0.3 + (k % 5) * 0.15, c.y + 0.44, c.z - 0.1 + Math.floor(k / 5) * 0.2);
}
/** Loose fruit j on the tray: two ten-frames, each two rows of five. */
function looseSlot(j: number, out: Vector3) {
  const frame = Math.floor(j / 10);
  const k = j % 10;
  return out.set(1.25 + (k % 5) * 0.44, TOP + 0.24, -2.35 + frame * 1.05 + Math.floor(k / 5) * 0.44);
}

export function createFruitScene(world: RenderWorld, ctx: StageCtx): StageScene<FruitState, FruitAction> {
  const root = new Group();
  root.name = 'stage-fruit';
  world.scene.add(root);
  stageCamera(world, 11.6, 8.2, 40, 0.8);
  const env = startStageMap(world, root, ctx, FRUIT_MOODS, { radius: 7.2, seed: 'fruit' });
  const look = FRUIT_LOOKS[env.map] as (typeof FRUIT_LOOKS)[number];
  root.add(mapDiorama(look.shape, look.ground, 7.2, undefined, 'sea')); // in the rainbow island's sea (D67)
  dressFruit(env.map, root, env.life);

  const counter = new Mesh(roundedBox(9.6, TOP, 2.6, 0.18), woodMaterial(look.counter));
  counter.position.set(0, TOP / 2, -1.7);
  counter.receiveShadow = true;
  counter.castShadow = true;
  root.add(counter);
  // the tray's two ten-frames (light plates with five-and-five wells)
  for (let f = 0; f < 2; f++) {
    const plate = new Mesh(roundedBox(2.3, 0.06, 0.95, 0.05), toyMaterial('#fffaf0'));
    plate.position.set(2.13, TOP + 0.03, -2.13 + f * 1.05);
    plate.receiveShadow = true;
    root.add(plate);
    const mid = new Mesh(roundedBox(0.04, 0.07, 0.9, 0.02), toyMaterial('#ffc4e1'));
    mid.position.set(2.13, TOP + 0.05, -2.13 + f * 1.05);
    root.add(mid);
  }
  // ten wells per frame (D67): children see the 2×5 places a fruit fills, not a blank grey plate
  {
    const wells = new InstancedMesh(
      new RingGeometry(0.12, 0.18, 20).rotateX(-Math.PI / 2),
      toyMaterial('#ffb3d1'),
      20,
    );
    const w = new Vector3();
    for (let j = 0; j < 20; j++) {
      looseSlot(j, w);
      w.y = TOP + 0.065;
      wells.setMatrixAt(j, new Matrix4().makeTranslation(w.x, w.y, w.z));
    }
    wells.receiveShadow = true;
    root.add(wells);
  }
  // the counter's front: a striped skirt in the shop's colours and a scalloped edge on top (D67)
  {
    const stripeA = toyMaterial('#fffaf0', { finish: 'satin' });
    const stripeB = toyMaterial(look.fruit, { finish: 'satin' }); // the shop's own fruit colour
    const front = -1.7 + 1.3;
    for (let k = 0; k < 12; k++) {
      const band = new Mesh(roundedBox(0.78, TOP * 0.72, 0.04, 0.02), k % 2 === 0 ? stripeA : stripeB);
      band.position.set(-4.4 + k * 0.8, TOP * 0.42, front + 0.02);
      root.add(band);
    }
    for (let k = 0; k < 22; k++) {
      const bump = new Mesh(ball(0.22, 12), stripeB);
      bump.scale.set(1, 0.42, 0.25);
      bump.position.set(-4.62 + k * 0.44, TOP - 0.05, front + 0.03);
      root.add(bump);
    }
  }

  // crates (a pool, shown as the counter needs)
  const crateMat = woodMaterial(look.crate);
  const crates: Mesh[] = [];
  for (let i = 0; i < MAX_CRATES; i++) {
    const c = new Mesh(roundedBox(0.86, 0.42, 0.56, 0.06), crateMat);
    c.castShadow = true;
    c.visible = false;
    root.add(c);
    crates.push(c);
  }
  // every fruit is an instance
  const FRUIT_CAP = MAX_CRATES * 10 + MAX_LOOSE;
  const fruitMesh = new InstancedMesh(
    ball(FRUIT_R, 12),
    toyMaterial(look.fruit, { rimStrength: 0.3 }),
    FRUIT_CAP,
  );
  fruitMesh.castShadow = true;
  fruitMesh.frustumCulled = false;
  root.add(fruitMesh);
  const smallScale = 0.42; // fruit inside a crate is drawn smaller (two rows of five fit the box)

  // the cat customer with a basket
  const cust = CUSTOMER.clone();
  const customer = sittingCat(1.5);
  customer.position.copy(cust);
  customer.rotation.y = 0.55;
  root.add(customer);
  // the cat's reactions (D65): hearts float up when it gets its fruit; a puzzled "?" over its head on a miss
  const hearts: Group[] = [];
  const heartMat = toyMaterial('#ff6fa8');
  for (let k = 0; k < 3; k++) {
    const h = new Group();
    for (const sx of [-1, 1]) {
      const lobe = new Mesh(ball(0.13, 12), heartMat);
      lobe.position.set(sx * 0.09, 0.06, 0);
      h.add(lobe);
    }
    const tip = new Mesh(ball(0.13, 12), heartMat);
    tip.scale.set(0.9, 1.2, 0.8);
    tip.rotation.z = Math.PI / 4;
    tip.position.y = -0.06;
    h.add(tip);
    h.visible = false;
    hearts.push(h);
    root.add(h);
  }
  const puzzled = new NumberLabel('?', { size: 0.7, tint: PALETTE.berry });
  puzzled.visible = false;
  root.add(puzzled);

  // the big crate key: tap it to pack ten (+) or open one (−)
  const key = new Group();
  const keyBox = new Mesh(roundedBox(1.3, 0.7, 0.9, 0.1), crateMat);
  keyBox.position.y = 0.35;
  keyBox.castShadow = true;
  const keyLabel = new NumberLabel('10', { size: 0.5, placeColors: true });
  keyLabel.position.set(0, 1.1, 0.2);
  const keyProxy = hitCylinder(0.9, 1.6, PACK_ID);
  keyProxy.position.y = 0.6;
  key.add(keyBox, keyLabel, keyProxy);
  key.position.copy(KEY_POS);
  root.add(key);

  const tagsG = new Group();
  root.add(tagsG);
  const tags = new Map<number, { g: Group; board: Group; label: NumberLabel; home: Vector3 }>();
  const proxies: Mesh[] = [];
  let puzzleRef: FruitPuzzle | null = null;
  let cursorId: number | null = null;
  let glowId: number | null = null;
  let t = 0;
  let lastPhase = '';
  const tmp = new Vector3();
  const a = new Vector3();
  const b = new Vector3();
  const m4 = new Matrix4();
  const q = new Quaternion();
  const sc = new Vector3();

  const build = (p: FruitPuzzle) => {
    for (const c of [...tagsG.children]) disposeTree(c);
    tags.clear();
    proxies.length = 0;
    proxies.push(keyProxy);
    const n = p.tags.length;
    p.tags.forEach((tg, i) => {
      const g = new Group();
      // a bigger price board, leaning back toward the child so its number reads from above (D67)
      const board = new Group();
      const back = new Mesh(roundedBox(1.36, 0.98, 0.08, 0.1), toyMaterial('#ff8fb8'));
      const face = new Mesh(roundedBox(1.18, 0.82, 0.1, 0.08), toyMaterial('#fffaf0'));
      face.position.z = 0.02;
      board.add(back, face);
      board.position.y = 0.9;
      board.rotation.x = -0.42;
      const stick = new Mesh(roundedBox(0.09, 0.5, 0.09, 0.03), toyMaterial('#e8b884'));
      stick.position.y = 0.25;
      back.castShadow = true;
      const label = new NumberLabel(tg.value, { size: 0.56, placeColors: true, badge: false });
      label.centreOn(0, 0.9, 0, 0.35); // the middle of the board
      const proxy = hitCylinder(0.65, 1.4, tg.id);
      proxy.position.y = 0.6;
      g.add(board, stick, label, proxy);
      const home = new Vector3((i - (n - 1) / 2) * tagGap - 0.8, 0, TAG_Z);
      g.position.copy(home);
      tagsG.add(g);
      tags.set(tg.id, { g, board, label, home });
      proxies.push(proxy);
    });
  };

  /** Place one fruit instance (scale 0 hides it). */
  let used = 0;
  const put = (pos: Vector3, s: number) => {
    if (used >= FRUIT_CAP) return;
    m4.compose(pos, q, sc.setScalar(Math.max(0.0001, s)));
    fruitMesh.setMatrixAt(used++, m4);
  };
  const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  const arc = (from: Vector3, to: Vector3, f: number, h: number, out: Vector3) => {
    out.lerpVectors(from, to, ease(f));
    out.y += Math.sin(Math.PI * Math.min(1, Math.max(0, f))) * h;
    return out;
  };

  /**
   * Fit the shop to the screen (D65): the counter, crate key, tags and the cat fill the free band between the
   * HUD bars. On tall phones the cat waits behind the counter (so the counter can span the width) and every
   * number grows.
   */
  let fitKey = '';
  let boost = 1;
  /** Tags stand wider apart (and bigger) on a phone, so their numbers never run together (D71). */
  let tagGap = 1.6;
  const applyBoost = () => {
    root.traverse((o) => {
      if (o instanceof NumberLabel && o !== puzzled) o.scale.setScalar(boost);
    });
    const n = tags.size;
    let i = 0;
    for (const tg of tags.values()) {
      tg.home.x = (i++ - (n - 1) / 2) * tagGap - 0.8;
      // the board grows with its number (the pose below multiplies this; it used to overwrite it)
      tg.label.scale.setScalar(tagGap > 1.6 ? 1.3 : boost);
      // a phone looks down steeply: the board leans further back there, or it would look like a thin strip
      tg.board.rotation.x = tagGap > 1.6 ? -0.95 : -0.42;
    }
  };
  const fitCamera = () => {
    const key = `${world.camera.aspect.toFixed(3)}|${world.camera.zoom.toFixed(3)}`;
    if (key === fitKey) return;
    fitKey = key;
    const tall = world.camera.aspect < 0.8;
    cust.copy(tall ? CUSTOMER_TALL : CUSTOMER);
    customer.position.copy(cust);
    customer.rotation.y = tall ? 0.15 : 0.55;
    fitCameraToPoints(
      world,
      [
        // counter + crates (+ the cat beside it on wide screens, behind it on tall ones)
        ...boxPoints(tall ? { x: -4.9, y: 0, z: -4.3 } : { x: -6.6, y: 0, z: -3.1 }, {
          x: 4.9,
          y: 1.9,
          z: -0.3,
        }),
        // the tags and the crate key in front
        ...boxPoints({ x: -3.6, y: 0, z: 1.3 }, { x: 4.9, y: 1.4, z: 2.9 }),
      ],
      tall ? 52 : 38,
      tall ? { top: 0.15, bottom: 0.06, side: 0.02 } : { top: 0.18, bottom: 0.06, side: 0.02 },
    );
    boost = tall ? 1.9 : world.camera.aspect < 1.2 ? 1.35 : 1.3;
    tagGap = tall ? 2.6 : 1.6;
    applyBoost();
  };

  const juice = juiceKit(ctx, world.camera, { squash: [customer] });

  return {
    sync(state, prev, dt) {
      env.update(dt);
      fitCamera();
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
      if (!p) return;
      const total =
        state.phase === 'arrive'
          ? ARRIVE_TICKS
          : state.phase === 'packing'
            ? PACK_TICKS
            : state.phase === 'give'
              ? GIVE_TICKS
              : state.phase === 'sold'
                ? SOLD_TICKS
                : state.phase === 'oops'
                  ? OOPS_TICKS
                  : 1;
      const f = state.phaseLeft > 0 ? 1 - state.phaseLeft / total : 1;
      if (state.phase !== lastPhase) {
        if (state.phase === 'packing') audio.play('whoosh');
        if (state.phase === 'give') audio.play('pop');
        if (state.phase === 'sold') {
          audio.play('pizza.ding');
          audio.play('correct.big', { delay: 0.2 });
          const tg = state.picked === null ? undefined : tags.get(state.picked);
          if (tg) celebrate(world, tmp.copy(tg.home).setY(1.2), state.core.streak, false);
        }
        if (state.phase === 'oops') {
          audio.play('wrong.boing');
          audio.play('slide', { delay: 0.3, pitch: 1.3 });
        }
        if (lastPhase === 'packing') {
          audio.play('pizza.box');
          crateSlot(state.crates - (p.op === '+' ? 1 : 0), tmp);
          world.particles.emit('sparkle', tmp.setY(tmp.y + 0.6), 20);
        }
        lastPhase = state.phase;
      }

      used = 0;
      const packing = state.phase === 'packing';
      const giving = state.phase === 'give';
      const giveCrates = giving ? Math.floor(p.b / 10) : 0;
      const giveLoose = giving ? p.b % 10 : 0;
      const pop = state.phase === 'arrive' ? ease(f * 1.4) : 1;
      // crates (and their ten fruits)
      const shown = state.crates + (packing && p.op === '+' ? 1 : 0);
      for (let i = 0; i < MAX_CRATES; i++) {
        const c = crates[i] as Mesh;
        c.visible = i < shown;
        if (!c.visible) continue;
        crateSlot(i, a);
        let s = pop;
        const leaving = giving && i >= state.crates - giveCrates;
        if (leaving) {
          arc(a, b.copy(cust).setY(1.4), Math.min(1, f * 1.3), 1.6, a);
          s *= 1 - ease((f - 0.75) * 4);
        }
        // the new crate pops in while ten fruits hop into it; an opened crate shrinks away
        const isNew = packing && p.op === '+' && i === state.crates;
        const opening = packing && p.op === '-' && i === state.crates - 1;
        if (isNew) s *= ease(f * 3);
        if (opening) s *= 1 - ease((f - 0.7) * 3.3);
        c.position.set(a.x, a.y + 0.21, a.z);
        c.scale.setScalar(Math.max(0.001, s));
        if (isNew) continue; // its fruits come from the tray below
        for (let k = 0; k < 10; k++) {
          crateFruit(a, k, b);
          if (opening) {
            looseSlot(state.loose + k, tmp);
            arc(b, tmp, f * 1.2 - k * 0.03, 1.2, b);
            put(b, ease(f * 1.2 - k * 0.03) * (1 - smallScale) + smallScale);
          } else put(b, smallScale * s);
        }
      }
      // loose fruits on the tray
      for (let j = 0; j < state.loose && j < MAX_LOOSE; j++) {
        looseSlot(j, a);
        let s = state.phase === 'arrive' ? ease(f * 1.6 - j * 0.04) : 1;
        if (packing && p.op === '+' && j < 10) {
          // ten hop into the new crate, one after another
          crateSlot(state.crates, tmp);
          crateFruit(tmp, j, b);
          const g = f * 1.5 - j * 0.05;
          arc(a, b, g, 1.1, a);
          s = 1 - (1 - smallScale) * ease(g);
        } else if (packing && p.op === '+' && j >= 10) {
          looseSlot(j - 10, b);
          a.lerp(b, ease((f - 0.6) * 2.5));
        }
        if (giving && j >= state.loose - giveLoose) {
          arc(a, b.copy(cust).setY(1.4), f * 1.3 - (j % 10) * 0.04, 1.4, a);
          s *= 1 - ease((f - 0.8) * 5);
        }
        put(a, s);
      }
      fruitMesh.count = used;
      fruitMesh.instanceMatrix.needsUpdate = true;

      // the crate key breathes and sparkles when it is the thing to press
      const want = state.phase === 'pack';
      key.visible = want || packing;
      const kGlow = want ? 1 + Math.abs(Math.sin(t * 3.5)) * (ctx.reducedMotion ? 0.04 : 0.1) : 1;
      key.scale.setScalar((cursorId === PACK_ID ? 1.1 : 1) * kGlow);
      keyLabel.set(p.op === '+' ? '+10' : '-10');
      if (want && Math.floor(t * 5) % 4 === 0)
        world.particles.emit('sparkle', tmp.copy(KEY_POS).setY(1.3), 1);

      // the customer bobs; happy hop when sold
      const hop = state.phase === 'sold' ? Math.abs(Math.sin(f * Math.PI * 4)) * 0.4 : 0;
      customer.position.y = cust.y + hop + (ctx.reducedMotion ? 0 : Math.abs(Math.sin(t * 1.8)) * 0.03);
      customer.rotation.z = state.phase === 'oops' ? Math.sin(f * Math.PI * 3) * 0.2 : 0;
      // sold: a happy wiggle-dance and three hearts drifting up; packed a crate of ten: a little clap-hop
      const dance = state.phase === 'sold' && !ctx.reducedMotion;
      customer.rotation.y =
        (world.camera.aspect < 0.8 ? 0.15 : 0.55) + (dance ? Math.sin(f * Math.PI * 6) * 0.35 : 0);
      if (state.phase === 'packing' && !ctx.reducedMotion)
        customer.position.y += Math.abs(Math.sin(f * Math.PI * 2)) * 0.15;
      hearts.forEach((h, k) => {
        const hf = state.phase === 'sold' ? Math.max(0, f * 1.3 - k * 0.15) : 0;
        h.visible = hf > 0 && hf < 1;
        h.position.set(
          cust.x + Math.sin(hf * 6 + k * 2) * 0.35 + (k - 1) * 0.3,
          cust.y + 2.2 + hf * 1.6,
          cust.z + 0.3,
        );
        h.scale.setScalar(0.6 + Math.sin(hf * Math.PI) * 0.6);
      });
      puzzled.visible = state.phase === 'oops';
      puzzled.position.set(
        cust.x + 0.2,
        cust.y + 2.6 + (ctx.reducedMotion ? 0 : Math.sin(t * 5) * 0.08),
        cust.z,
      );

      // price tags
      const tagsOn = state.phase === 'play' || state.phase === 'sold' || state.phase === 'oops';
      tagsG.visible = tagsOn;
      for (const [id, tg] of tags) {
        const picked = state.picked === id;
        let y = 0;
        let rz = 0;
        if (picked && state.phase === 'sold') y = Math.sin(Math.min(1, f * 2) * Math.PI) * 0.8;
        if (picked && state.phase === 'oops') rz = Math.sin(f * Math.PI * 6) * 0.25 * (1 - f);
        const lift = cursorId === id ? 0.15 + Math.sin(t * 6) * 0.05 : 0;
        tg.g.position.set(tg.home.x, y + lift, tg.home.z);
        tg.g.rotation.z = rz;
        const glow = glowId === id ? 1 + Math.abs(Math.sin(t * 4)) * 0.12 : 1;
        tg.g.scale.setScalar((tagGap > 1.6 ? 1.85 : 1) * (cursorId === id ? 1.08 : 1) * glow);
      }
    },
    pointer(ptr: PointerInfo, state, emit) {
      if (ptr.type !== 'down') return;
      if (state.phase === 'pack') {
        const id = hitId([keyProxy], ptr.raycaster);
        if (id === PACK_ID) emit({ t: 'pack' });
        return;
      }
      if (state.phase !== 'play') return;
      const id = hitId(proxies, ptr.raycaster, (x) => x !== PACK_ID);
      if (id !== null) emit({ t: 'pick', id });
    },
    screenPos(_s, id) {
      if (id === PACK_ID) {
        keyLabel.getWorldPosition(tmp);
      } else {
        const tg = tags.get(id);
        if (!tg) return null;
        tg.label.getWorldPosition(tmp);
      }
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
