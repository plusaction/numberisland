/**
 * 🚂 무지개 기차 diorama (D73): a toy train on a track — rainbow cars with their numbers on the side, read
 * left to right, the engine in front on the right. One car is missing: a yellow place on the rails with a "?". Three loose
 * cars wait on a siding in front. The child drags one into the gap (V3.1 2.2; a click makes it hop there by
 * itself); the right one makes the engine toot and the whole train roll away (a new one rolls in), a wrong one
 * clunks back to the siding.
 */

import { BoxGeometry, CylinderGeometry, Group, Mesh, Vector3 } from 'three/webgpu';
import { bakeParts } from '../../engine/geo/merge';
import { ball, roundedBox } from '../../engine/geo/shapes';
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
  mapDiorama,
  stageCamera,
} from '../_shared/diorama';
import { dragKit } from '../_shared/drag';
import { celebrate } from '../_shared/fx';
import { juiceKit } from '../_shared/juice-kit';
import type { StageCtx, StageScene } from '../_shared/module';
import { startStageMap } from '../_shared/stagemap';
import { dressTrain, TRAIN_LOOKS, TRAIN_MOODS } from './maps';
import { CLUNK_TICKS, carText, GO_TICKS, type TrainAction, type TrainPuzzle, type TrainState } from './rules';

const CAR_COLORS = ['#ff9fc5', '#ffd23f', '#7fe0c0', '#7fc8ff', '#b9a6f2'];
const SIDING_COLORS = ['#ffb27a', '#9fd8ff', '#c9a6ff'];
const TRACK_Z = -0.8;
const SIDING_Z = 2.8;
/** Seconds a picked car takes to hop onto the flatbed. */
const HOP = 0.5;
/** …and one let go right over it: it only drops in. */
const DROP_IN = 0.16;
/** `screenPos` id of the empty place (the tutorial hand drags a car to it). */
export const GAP_SPOT = 900;
/** Middle of a car above the rails: the hand holds it there. */
const CAR_MID = 0.95;
const UP = new Vector3(0, 1, 0);
/** Seconds a new train takes to roll in. */
const ROLL_IN = 1.1;

function wheels(g: Group, half: number) {
  for (const x of [-half, half])
    for (const z of [-0.5, 0.5]) {
      const w = new Mesh(new CylinderGeometry(0.22, 0.22, 0.12, 14), toyMaterial('#9aa6c8'));
      w.rotation.x = Math.PI / 2;
      w.position.set(x, 0.24, z);
      g.add(w);
    }
}

/** One car: a chassis on wheels and a coloured box with its number on the side. No value: the empty place for it. */
function carModel(color: string, value: number | string | null) {
  const g = new Group();
  if (value === null) {
    // only a place on the rails: a flatbed here had a car with wheels standing on wheels (V3.1 2.2)
    const place = new Mesh(roundedBox(1.6, 0.1, 1.15, 0.05), toyMaterial('#ffe27a', { rimStrength: 0.5 }));
    place.position.y = 0.16;
    place.receiveShadow = true;
    const label = new NumberLabel('?', { size: 0.7 });
    label.centreOn(0, 0.8, 0, 0.9);
    g.add(place, label);
    return { g, label };
  }
  const chassis = new Mesh(roundedBox(1.7, 0.18, 1.1, 0.06), toyMaterial('#e6e9f5'));
  chassis.position.y = 0.42;
  chassis.castShadow = true;
  g.add(chassis);
  wheels(g, 0.55);
  const body = new Mesh(roundedBox(1.6, 0.85, 1.05, 0.16), toyMaterial(color));
  body.position.y = 0.95;
  body.castShadow = true;
  g.add(body);
  const sum = typeof value === 'string';
  // "27+15" is wider than the car's side: smaller, and it still stands clear of the next car
  const label = new NumberLabel(value, {
    size: !sum ? 0.66 : value.length > 4 ? 0.38 : 0.45,
    placeColors: true,
  });
  // well in front of the box: the camera looks down, and a sprite's depth is its centre's (the roof's
  // front edge would cut the top of the badge)
  label.centreOn(0, 0.95, 0, 1.1);
  bakeParts(g); // chassis + four wheels + box: 6 draws → 1 (V3 1.6)
  g.add(label);
  return { g, label };
}

function engineModel(color: string) {
  const g = new Group();
  const chassis = new Mesh(roundedBox(2.2, 0.2, 1.1, 0.06), toyMaterial('#e6e9f5'));
  chassis.position.y = 0.42;
  g.add(chassis);
  wheels(g, 0.75);
  const boiler = new Mesh(new CylinderGeometry(0.48, 0.48, 1.3, 20), toyMaterial(color));
  boiler.rotation.z = Math.PI / 2;
  boiler.position.set(0.35, 0.98, 0);
  const cab = new Mesh(roundedBox(0.9, 1.25, 1.1, 0.14), toyMaterial(color));
  cab.position.set(-0.6, 1.15, 0);
  const roof = new Mesh(roundedBox(1.1, 0.16, 1.25, 0.06), toyMaterial('#fffaf0'));
  roof.position.set(-0.6, 1.85, 0);
  const chimney = new Mesh(new CylinderGeometry(0.16, 0.12, 0.5, 12), toyMaterial('#fffaf0'));
  chimney.position.set(0.7, 1.6, 0);
  const nose = new Mesh(ball(0.22, 12), toyMaterial('#ffd23f'));
  nose.position.set(1.05, 0.98, 0);
  for (const c of [chassis, boiler, cab, roof, chimney]) c.castShadow = true;
  g.add(boiler, cab, roof, nose);
  bakeParts(g); // the chimney puffs (scales), so it stays its own mesh
  g.add(chimney);
  return { g, chimney };
}

/** A straight piece of track: two rails on sleepers. */
function track(length: number, rail: string, sleeper: string) {
  const g = new Group();
  for (const z of [-0.45, 0.45]) {
    const r = new Mesh(new BoxGeometry(length, 0.08, 0.08), toyMaterial(rail));
    r.position.set(0, 0.1, z);
    g.add(r);
  }
  const n = Math.round(length / 0.7);
  for (let i = 0; i < n; i++) {
    const s = new Mesh(roundedBox(0.3, 0.08, 1.3, 0.03), toyMaterial(sleeper));
    s.position.set(-length / 2 + (i + 0.5) * (length / n), 0.04, 0);
    s.receiveShadow = true;
    g.add(s);
  }
  return bakeParts(g); // rails + sleepers: ~24 draws → 1
}

interface SidingCar {
  id: number;
  value: number;
  g: Group;
  label: NumberLabel;
  /** Length of its sum when it is loaded in two parts, else 0. */
  parts: number;
  proxy: Mesh;
  home: Vector3;
}

/** The track with its siding, train and loose cars, in its own coordinates (the scene places and frames it). */
export interface TrainYard {
  group: Group;
  /** The rolling train (the juice squash pulls on it). */
  train: Group;
  /** Changes when the yard needs a new camera fit (a train with more or fewer cars). */
  fitKey(): string;
  /** Lay out for a tall or wide screen; returns the yard-space points the camera must see. */
  layout(tall: boolean): { x: number; y: number; z: number }[];
  sync(state: TrainState, dt: number, t: number): void;
  pointer(p: PointerInfo, state: TrainState, emit: (a: TrainAction) => void): void;
  screenPos(id: number, camera: RenderWorld['camera']): { x: number; y: number } | null;
  setCursor(id: number | null): void;
  setGlow(id: number | null): void;
}

export function createTrainScene(world: RenderWorld, ctx: StageCtx): StageScene<TrainState, TrainAction> {
  const root = new Group();
  root.name = 'stage-train';
  world.scene.add(root);
  stageCamera(world, 12.5, 7, 40, 0.8);
  const env = startStageMap(world, root, ctx, TRAIN_MOODS, { radius: 7.6, seed: 'train' });
  const look = TRAIN_LOOKS[env.map] as (typeof TRAIN_LOOKS)[number];
  root.add(mapDiorama(look.shape, look.ground, 7.6, undefined, 'sea'));
  dressTrain(env.map, root, env.life);
  const yard = createTrainYard(world, ctx, look);
  root.add(yard.group);

  let fitKey = '';
  const fitView = () => {
    const key = `${world.camera.aspect.toFixed(3)}|${world.camera.zoom.toFixed(3)}|${yard.fitKey()}`;
    if (key === fitKey) return;
    fitKey = key;
    const tall = world.camera.aspect < 0.8;
    fitCameraToPoints(
      world,
      yard.layout(tall),
      tall ? 40 : 32,
      tall ? { top: 0.2, bottom: 0.06, side: 0.02 } : { top: 0.22, bottom: 0.06, side: 0.03 },
    );
  };

  let t = 0;
  const juice = juiceKit(ctx, world.camera, { squash: [yard.train] });
  return {
    sync(state, prev, dt) {
      env.update(dt);
      // V2 R6: a tiny hit-stop + camera nudge on right / wrong answers
      t += juice.step(state, prev, dt);
      yard.sync(state, dt, t);
      fitView();
    },
    pointer: (info, state, emit) => yard.pointer(info, state, emit),
    screenPos: (_s, id) => yard.screenPos(id, world.camera),
    setCursor: (id) => yard.setCursor(id),
    setGlow: (id) => yard.setGlow(id),
    dispose() {
      env.dispose();
      disposeTree(root);
    },
  };
}

export function createTrainYard(
  world: RenderWorld,
  ctx: StageCtx,
  look: (typeof TRAIN_LOOKS)[number],
): TrainYard {
  const root = new Group();
  root.name = 'train-yard';
  const main = track(15, look.rail, look.sleeper);
  main.position.z = TRACK_Z;
  const side = track(8.4, look.rail, look.sleeper);
  side.position.z = SIDING_Z;
  root.add(main, side);

  const train = new Group();
  root.add(train);
  const siding = new Group();
  root.add(siding);
  const engine = engineModel(look.engine);
  const cars: { g: Group; label: NumberLabel }[] = [];
  const sidingCars = new Map<number, SidingCar>();
  const proxies: Mesh[] = [];
  let gapSlot = new Vector3();
  let puzzleRef: TrainPuzzle | null = null;
  let cursorId: number | null = null;
  let glowId: number | null = null;
  let t = 0;
  let rollT = ROLL_IN;
  let hookT = 0;
  let hop = HOP;
  const hopFrom = new Vector3();
  let overGap = false;
  let wasHooked: number | null = null;
  let lastPhase = 'play';
  let spacing = 2.0;
  let boost = 1;
  const tmp = new Vector3();
  const spot = new Vector3();
  const level = new Vector3();
  const goalSpot = () => root.localToWorld(spot.copy(gapSlot).setY(CAR_MID));
  const drag = dragKit({
    proxies,
    // level, at the middle of a car: it stays under the pointer from the siding to the train
    plane: () => ({ normal: UP, point: root.localToWorld(level.set(0, CAR_MID, 0)) }),
    goal: goalSpot,
    reach: 1.7,
    onGrab: () => audio.play('pop', { pitch: 0.9 }),
  });

  /** Width of the whole train, cars + engine. */
  const trainSpan = (n: number) => n * spacing + 2.4;
  const layout = (p: TrainPuzzle) => {
    const n = p.cars.length;
    const span = trainSpan(n);
    // centred on the track: car k at x0 + k · spacing, the engine after the last car
    const x0 = -span / 2 + spacing / 2;
    cars.forEach((c, k) => {
      c.g.position.set(x0 + k * spacing, 0, 0);
    });
    engine.g.position.set(x0 + (n - 1) * spacing + spacing / 2 + 1.25, 0, 0);
    gapSlot = new Vector3(x0 + p.gap * spacing, 0, TRACK_Z);
    const m = p.choices.length;
    const gapS = Math.min(2.6, 7.6 / m);
    for (const c of sidingCars.values()) c.home.set((c.id - (m - 1) / 2) * gapS, 0, SIDING_Z);
  };

  const build = (p: TrainPuzzle) => {
    drag.cancel();
    for (const c of [...train.children]) if (c !== engine.g) disposeTree(c);
    for (const c of [...siding.children]) disposeTree(c);
    cars.length = 0;
    sidingCars.clear();
    proxies.length = 0;
    train.add(engine.g);
    p.cars.forEach((v, k) => {
      const m = carModel(CAR_COLORS[k % CAR_COLORS.length] as string, k === p.gap ? null : v);
      train.add(m.g);
      cars.push(m);
    });
    p.choices.forEach((c, i) => {
      const m = carModel(SIDING_COLORS[i % SIDING_COLORS.length] as string, c.parts ? carText(c) : c.value);
      const proxy = hitCylinder(1.0, 1.6, c.id);
      proxy.position.y = 0.8;
      m.g.add(proxy);
      proxies.push(proxy);
      siding.add(m.g);
      sidingCars.set(c.id, {
        id: c.id,
        value: c.value,
        g: m.g,
        label: m.label,
        parts: c.parts ? carText(c).length : 0,
        proxy,
        home: new Vector3(),
      });
    });
    layout(p);
    applyBoost();
  };

  /** Tall screen, cars in two parts: the numbers stand high and low by turns, so each has room for two cars. */
  let onPhone = false;
  const placeLabel = (c: SidingCar, by: boolean) => {
    const high = by && c.id % 2 === 1;
    c.label.centreOn(0, by ? (high ? 1.95 : 0.5) : 0.95, 0, by && !high ? 1.6 : 1.1);
    c.proxy.scale.y = high ? 1.7 : 1;
    c.proxy.position.y = high ? 1.36 : 0.8;
  };

  const applyBoost = () => {
    const stagger = onPhone && [...sidingCars.values()].some((c) => c.parts > 4);
    for (const c of cars) c.label.scale.setScalar(boost);
    // a car in two parts ("50+13") keeps within its own car, however big the plain numbers grow on a phone
    for (const c of sidingCars.values())
      c.label.scale.setScalar(
        c.parts
          ? stagger
            ? 1.35
            : Math.min(boost * 1.1, c.parts > 4 ? 0.94 : 1.3)
          : Math.min(boost * 1.1, stagger ? 1.2 : sidingCars.size > 3 ? 1.32 : 9),
      );
    for (const c of sidingCars.values()) placeLabel(c, stagger);
  };

  return {
    group: root,
    train,
    fitKey: () => `${puzzleRef?.cars.length ?? 0}`,
    layout(tall) {
      spacing = tall ? 1.85 : 2.0;
      boost = tall ? 1.55 : 1.2;
      onPhone = tall;
      const half = trainSpan(puzzleRef?.cars.length ?? 5) / 2;
      if (puzzleRef) layout(puzzleRef);
      applyBoost();
      return [
        ...boxPoints({ x: -half, y: 0, z: TRACK_Z - 0.7 }, { x: half, y: 2.0, z: TRACK_Z + 0.7 }),
        ...boxPoints(
          { x: tall ? -4.1 : -3.6, y: 0, z: SIDING_Z - 0.6 },
          { x: tall ? 4.1 : 3.6, y: 1.6, z: SIDING_Z + 0.7 },
        ),
      ];
    },
    sync(state, dt, time) {
      t = time;
      const p = state.puzzle;
      if (p !== puzzleRef) {
        const first = puzzleRef === null;
        puzzleRef = p;
        if (p) {
          build(p);
          rollT = first || ctx.reducedMotion ? ROLL_IN : 0;
          if (!first && !ctx.reducedMotion) audio.play('slide', { pitch: 0.8 });
        }
      }
      if (!p) return;
      rollT += dt;
      const phase = state.phase;
      const total = phase === 'go' ? GO_TICKS : CLUNK_TICKS;
      const e = phase === 'go' || phase === 'clunk' ? (total - state.phaseLeft) / 60 : 0;
      if (state.hooked !== wasHooked) {
        if (state.hooked !== null) {
          hookT = 0;
          const c = sidingCars.get(state.hooked);
          if (c) hopFrom.copy(c.g.position);
          // let go over the gap it only drops in; clicked (or chosen with the keys) it hops all the way
          hop = hopFrom.distanceTo(tmp.copy(gapSlot)) < 1.9 ? DROP_IN : HOP;
          if (hop === HOP) audio.play('whoosh');
        }
        wasHooked = state.hooked;
      }
      hookT += dt;
      if (phase !== lastPhase) {
        if (phase === 'go') {
          audio.play('pizza.box', { delay: hop });
          audio.play('train.toot', { delay: HOP + 0.5 }); // the whistle as it sets off (V2 5.1)
          audio.play('tada', { delay: HOP + 0.2 });
          root.updateWorldMatrix(true, false);
          celebrate(world, root.localToWorld(tmp.copy(gapSlot).setY(1.6)), state.core.streak, false);
        } else if (phase === 'clunk') {
          audio.play('wrong.boing', { delay: hop });
        }
        lastPhase = phase;
      }
      // the train: rolls in from the left, waits, rolls away to the right after a right car
      const inF = Math.min(1, rollT / ROLL_IN);
      let x = ctx.reducedMotion ? 0 : -16 * (1 - inF) ** 2;
      const leave = phase === 'go' ? Math.max(0, e - HOP - 0.4) : 0;
      if (leave > 0) x += ctx.reducedMotion ? 0 : leave * leave * 9;
      const rocking = leave > 0 || inF < 1 ? Math.sin(t * 22) * 0.02 : 0;
      train.position.set(x, rocking, TRACK_Z);
      engine.chimney.scale.y = 1 + (leave > 0 ? Math.abs(Math.sin(t * 10)) * 0.3 : 0);
      if (leave > 0 && Math.floor(t * 8) % 2 === 0) {
        engine.chimney.getWorldPosition(tmp);
        world.particles.emit('dust', tmp.setY(tmp.y + 0.4), 2);
      }
      const gapCar = cars[p.gap];
      // the "?" makes room for the car on its way to the gap, right or wrong
      const holding = drag.moved && phase === 'play';
      const near = holding && drag.near;
      if (near !== overGap) {
        overGap = near;
        if (near) audio.play('pop', { pitch: 1.3 });
      }
      if (gapCar) gapCar.label.visible = state.hooked === null && !near;
      // the empty place answers: it swells a little under the car held over it, and is gone once a car is in
      gapCar?.g.scale.setScalar(state.hooked !== null && hookT >= hop ? 0.001 : near ? 1.12 : 1);
      gapCar?.label.scale.setScalar(boost * (ctx.reducedMotion ? 1 : 1 + Math.sin(t * 4) * 0.08));

      for (const [id, c] of sidingCars) {
        const mine = id === state.hooked;
        if (mine) {
          // hop from the siding into the gap (in the moving train's frame); there its number fits its own car
          if (onPhone && c.parts > 4) {
            const back = phase === 'clunk' && e > HOP + 0.9;
            if (back) applyBoost();
            else {
              c.label.scale.setScalar(0.94);
              placeLabel(c, false);
            }
          }
          const onBed = tmp.copy(gapSlot).add(new Vector3(train.position.x, 0, 0));
          const f = Math.min(1, hookT / hop);
          if (phase === 'clunk' && e > HOP + 0.6) {
            const b = Math.min(1, (e - HOP - 0.6) / 0.45);
            // straight down in front of the gap first, then along: sideways it went across the next car's number
            c.g.position.lerpVectors(onBed, c.home, b);
            c.g.position.x = onBed.x + (c.home.x - onBed.x) * b * b;
            c.g.position.z = onBed.z + (c.home.z - onBed.z) * Math.min(1, b * 1.6);
            c.g.position.y += Math.sin(Math.PI * b) * 0.35;
            c.g.rotation.z = ctx.reducedMotion || b >= 1 ? 0 : Math.sin(b * Math.PI * 3) * 0.3;
          } else {
            c.g.position.lerpVectors(hopFrom, onBed, f);
            c.g.position.y += hop === HOP ? Math.sin(Math.PI * f) * 1.4 : 0;
            c.g.rotation.z = 0;
          }
        } else if (holding && drag.held === id) {
          // in the hand: it follows the pointer, and is drawn to the gap when it is close
          root.worldToLocal(tmp.copy(drag.at)).setY(tmp.y - CAR_MID + 0.25);
          if (near) tmp.lerp(spot.copy(gapSlot).setY(0.35), 0.6);
          c.g.position.lerp(tmp, 1 - Math.exp(-dt * 28));
          c.g.rotation.z = ctx.reducedMotion
            ? 0
            : Math.max(-0.2, Math.min(0.2, (c.g.position.x - tmp.x) * 0.25));
        } else if (c.g.position.distanceToSquared(c.home) > 0.09 && phase === 'play') {
          // let go somewhere else: it rolls home, and nothing was wrong
          c.g.position.lerp(c.home, 1 - Math.exp(-dt * 12));
          c.g.rotation.z = 0;
        } else {
          const lift = cursorId === id ? 0.18 + Math.sin(t * 6) * 0.05 : 0;
          c.g.position.set(c.home.x, c.home.y + lift, c.home.z);
          c.g.rotation.z = 0;
        }
        const glow = glowId === id && state.hooked === null ? 1 + Math.abs(Math.sin(t * 4)) * 0.1 : 1;
        c.g.scale.setScalar((cursorId === id ? 1.06 : 1) * glow);
        if (glow > 1 && Math.floor(t * 6) % 4 === 0) {
          c.label.getWorldPosition(tmp);
          world.particles.emit('sparkle', tmp, 2);
        }
      }
    },
    pointer(info, state, emit) {
      const played = drag.pointer(info, state.phase === 'play');
      if (!played) return;
      if (played.how === 'miss') audio.play('slide', { pitch: 1.2 });
      else emit({ t: 'hook', id: played.id });
    },
    screenPos(id, camera) {
      if (id === GAP_SPOT) {
        const g = goalSpot().project(camera);
        return { x: g.x, y: g.y };
      }
      const c = sidingCars.get(id);
      if (!c) return null;
      c.label.getWorldPosition(tmp);
      const v = tmp.project(camera);
      return { x: v.x, y: v.y };
    },
    setCursor(id) {
      cursorId = id;
    },
    setGlow(id) {
      glowId = id;
    },
  };
}
