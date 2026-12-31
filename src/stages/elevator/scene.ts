/**
 * 🏢 숫자 엘리베이터 diorama (V2 7.4): a toy tower with a glass lift shaft, the lift car with its floor
 * display (the big number), and a key panel on the table: green ▲ keys and pink ▼ keys for each place
 * (+1000 +100 +10 +1 / −…) and a golden bell. Pressing a key slides the floors past (a big key whooshes,
 * a small one clicks) while the display counts to the new floor. Ringing on the right floor opens the doors
 * and a teddy hops out with a parcel; on a wrong floor the doors open on a duck in a bathtub, "꽥!", and
 * close again — the lift stays where it is. Keys have shape (▲/▼) and colour, never colour alone (P9).
 */
import { ConeGeometry, CylinderGeometry, Group, Mesh, Vector3 } from 'three/webgpu';
import { HitStop, Spring, squashScale } from '../../engine/fx/juice';
import { ball, roundedBox } from '../../engine/geo/shapes';
import { duck } from '../../engine/life/critters';
import { badgeWidth, NumberLabel } from '../../engine/numbers/number-label';
import { placeColor } from '../../engine/palette';
import { toyMaterial } from '../../engine/tsl/materials';
import type { RenderWorld } from '../../engine/world';
import { audio } from '../../infra/audio/audio';
import type { PointerInfo } from '../../scenes/common/controller';
import { cloudTop } from '../_shared/cloud-top';
import {
  boxPoints,
  disposeTree,
  fitCameraToPoints,
  hitBox,
  hitCylinder,
  hitId,
  mapDiorama,
  stageCamera,
} from '../_shared/diorama';
import { celebrate } from '../_shared/fx';
import { juiceKit } from '../_shared/juice-kit';
import type { StageCtx, StageScene } from '../_shared/module';
import { startStageMap } from '../_shared/stagemap';
import { dressElevator, ELEVATOR_LOOKS, ELEVATOR_MOODS } from './maps';
import {
  ARRIVE_TICKS,
  BELL_ID,
  type ElevatorAction,
  type ElevatorState,
  keys,
  type LiftPuzzle,
  OOPS_TICKS,
} from './rules';

const UP = '#7fdc8f';
const DOWN = '#ff9fb8';
const SHAFT_H = 6.4;
const CAR_Y = 1.7;

interface KeyView {
  id: number;
  group: Group;
  label: NumberLabel;
  pulse: number;
}

/** A teddy carrying a parcel (hops out on the right floor). */
function parcelBear(): Group {
  const g = new Group();
  const fur = toyMaterial('#e0a070', { finish: 'matte' });
  const body = new Mesh(ball(0.28, 14), fur);
  body.position.y = 0.3;
  const head = new Mesh(ball(0.22, 14), fur);
  head.position.y = 0.7;
  g.add(body, head);
  for (const x of [-0.14, 0.14]) {
    const ear = new Mesh(ball(0.07, 8), fur);
    ear.position.set(x, 0.9, 0);
    const eye = new Mesh(ball(0.03, 8), toyMaterial('#3b3355'));
    eye.position.set(x * 0.5, 0.74, 0.2);
    g.add(ear, eye);
  }
  const box = new Mesh(roundedBox(0.34, 0.26, 0.24, 0.04), toyMaterial('#ffb38a'));
  box.position.set(0, 0.36, 0.28);
  const tape = new Mesh(roundedBox(0.06, 0.27, 0.25, 0.01), toyMaterial('#ffe08a'));
  tape.position.copy(box.position);
  g.add(box, tape);
  return g;
}

export function createElevatorScene(
  world: RenderWorld,
  ctx: StageCtx,
): StageScene<ElevatorState, ElevatorAction> {
  const root = new Group();
  root.name = 'stage-elevator';
  world.scene.add(root);
  const CAM_H = 7.6;
  const CAM_D = 12;
  stageCamera(world, CAM_D, CAM_H, 40, 1.6);
  const juice = juiceKit(ctx, world.camera);
  const env = startStageMap(world, root, ctx, ELEVATOR_MOODS, null, true);
  const look = ELEVATOR_LOOKS[env.map] as (typeof ELEVATOR_LOOKS)[number];
  root.add(mapDiorama(look.shape, look.ground, 7, undefined, 'cloud'));
  root.add(
    cloudTop(look.shape, look.ground, 7, {
      tier: world.tier,
      seed: `elevator:${env.map}`,
      still: ctx.reducedMotion,
      life: env.life,
    }),
  );
  dressElevator(env.map, root, env.life);

  // ── the tower: back wall, two side pillars, a glass shaft with floor bars sliding past
  const tower = new Group();
  root.add(tower);
  const wall = new Mesh(roundedBox(2.6, SHAFT_H, 0.4, 0.12), toyMaterial(look.wall));
  wall.position.set(0, SHAFT_H / 2, -0.5);
  wall.castShadow = true;
  wall.receiveShadow = true;
  tower.add(wall);
  for (const x of [-1.4, 1.4]) {
    const pillar = new Mesh(roundedBox(0.3, SHAFT_H + 0.2, 0.7, 0.1), toyMaterial(look.trim));
    pillar.position.set(x, SHAFT_H / 2, -0.2);
    pillar.castShadow = true;
    tower.add(pillar);
  }
  const roof = new Mesh(new ConeGeometry(2.1, 1, 4), toyMaterial(look.trim));
  roof.position.set(0, SHAFT_H + 0.6, -0.3);
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = false; // its overhang would shade the whole shaft wall
  tower.add(roof);
  // floor bars: they slide down when the lift goes up (the car stays in view)
  const bars = new Group();
  const BAR_GAP = 1.1;
  const barMat = toyMaterial('#ffffff', { finish: 'satin' });
  for (let i = 0; i < 7; i++) {
    const bar = new Mesh(roundedBox(2.5, 0.08, 0.1, 0.03), barMat);
    bar.position.set(0, i * BAR_GAP, -0.25);
    bars.add(bar);
  }
  tower.add(bars);

  // ── the lift car: body, two doors, the floor display above it
  const car = new Group();
  car.position.set(0, CAR_Y, 0);
  tower.add(car);
  const body = new Mesh(roundedBox(2.2, 2.0, 1.2, 0.14), toyMaterial('#fff4dc'));
  body.position.y = 1.0;
  body.castShadow = true;
  car.add(body);
  const inside = new Mesh(roundedBox(1.6, 1.6, 0.05, 0.04), toyMaterial('#ffe08a', { finish: 'matte' }));
  inside.position.set(0, 0.95, 0.58);
  car.add(inside);
  const doorMat = toyMaterial('#9fd8f0');
  const doors = [-1, 1].map((side) => {
    const d = new Mesh(roundedBox(0.8, 1.6, 0.08, 0.04), doorMat);
    d.position.set(side * 0.4, 0.95, 0.64);
    car.add(d);
    return { mesh: d, side };
  });
  const bear = parcelBear();
  bear.visible = false;
  car.add(bear);
  const tub = new Group();
  const tubBody = new Mesh(roundedBox(0.8, 0.36, 0.5, 0.15), toyMaterial('#ffffff'));
  tubBody.position.y = 0.2;
  const foam = new Mesh(ball(0.2, 10), toyMaterial('#cfeeff', { finish: 'matte' }));
  foam.position.set(0.2, 0.42, 0);
  const ducky = duck(2);
  ducky.position.set(-0.1, 0.36, 0);
  tub.add(tubBody, foam, ducky);
  tub.visible = false;
  car.add(tub);
  const displayPlate = new Mesh(roundedBox(1.9, 0.8, 0.12, 0.1), toyMaterial('#ffd84d'));
  displayPlate.position.set(0, 2.5, 0.35);
  car.add(displayPlate);
  const display = new NumberLabel(0, { size: 0.62, placeColors: true });
  display.centreOn(0, 2.5, 0.41, 0.25);
  car.add(display);
  const carSpring = new Spring(0, 220, 11);
  const hitStop = new HitStop();

  // ── the target floor flag (only for "347 + ? = 372": the floor is part of the question)
  const flag = new Group();
  const pole = new Mesh(new CylinderGeometry(0.04, 0.04, 1.6, 6), toyMaterial('#fff6e0'));
  pole.position.y = 0.8;
  const cloth = new Mesh(roundedBox(1.4, 0.6, 0.06, 0.06), toyMaterial('#ff8fa3'));
  cloth.position.set(0.72, 1.3, 0);
  const flagLabel = new NumberLabel(0, { size: 0.42, placeColors: true });
  flagLabel.centreOn(0.72, 1.3, 0, 0.2);
  flag.add(pole, cloth, flagLabel);
  root.add(flag);

  // ── the key panel on its desk
  const panel = new Group();
  root.add(panel);
  const desk = new Mesh(roundedBox(1, 0.3, 1, 0.1), toyMaterial('#f3e7ff'));
  desk.position.y = 0.15;
  desk.receiveShadow = true;
  desk.castShadow = true;
  panel.add(desk);
  const keyViews = new Map<number, KeyView>();
  const proxies: Mesh[] = [];
  const bell = new Group();
  bell.userData.press = true;
  {
    const stand = new Mesh(new CylinderGeometry(0.42, 0.5, 0.18, 20), toyMaterial('#c7b3ff'));
    stand.position.y = 0.09;
    const dome = new Mesh(ball(0.42, 20), toyMaterial('#ffd23f', { rimStrength: 0.5 }));
    dome.scale.set(1, 0.75, 1);
    dome.position.y = 0.28;
    const knob = new Mesh(ball(0.09, 10), toyMaterial('#ffe9a0'));
    knob.position.y = 0.62;
    bell.add(stand, dome, knob);
    const proxy = hitCylinder(0.62, 1.2, BELL_ID);
    proxy.position.y = 0.4;
    bell.add(proxy);
    proxies.push(proxy);
  }
  panel.add(bell);
  let bellPulse = 0;

  let puzzleRef: LiftPuzzle | null = null;
  let tall: boolean | null = null;
  let cursorId: number | null = null;
  let glowId: number | null = null;
  let shown = 0;
  let barOffset = 0;
  let t = 0;
  const tmp = new Vector3();

  const build = (p: LiftPuzzle) => {
    for (const k of keyViews.values()) disposeTree(k.group);
    keyViews.clear();
    proxies.length = 1; // the bell stays
    const ks = keys(p);
    const cols = p.places.length;
    // a key is as wide as its number: "+1000" and "+100" never touch
    // (in a low, wide window the numbers are drawn larger for their keys, and there is room beside the tower)
    const roomy = world.camera.aspect > 1.9 ? 1.17 : 1;
    const wides = p.places.map((v) => Math.max(1.08, badgeWidth(String(v).length + 1, 0.49) + 0.08) * roomy);
    const all = wides.reduce((a, b) => a + b, 0);
    ks.forEach((k, i) => {
      const g = new Group();
      g.userData.press = true;
      const up = k.step > 0;
      const col = i % cols;
      const wide = wides[col] ?? 1.08;
      const left = wides.slice(0, col).reduce((a, b) => a + b, 0) - all / 2;
      const base = new Mesh(roundedBox(wide - 0.13, 0.24, 0.8, 0.12), toyMaterial(up ? UP : DOWN));
      base.position.y = 0.12;
      base.castShadow = true;
      g.add(base);
      // one colour per key: the place it moves ("+10" all blue), not a two-colour "1 0" (V2 art review)
      const label = new NumberLabel(`${up ? '+' : '-'}${Math.abs(k.step)}`, {
        size: Math.abs(k.step) >= 100 ? 0.38 : 0.47,
        tint: placeColor(Math.abs(k.step)),
        placeColors: false,
      });
      label.centreOn(0, 0.16, 0, 0.45);
      g.add(label);
      const proxy = hitBox(wide, 0.34, 0.98, k.id); // low: a tall one hid the key behind it (+10 gave −10)
      proxy.position.y = 0.17;
      g.add(proxy);
      proxies.push(proxy);
      const row = up ? 0 : 1;
      g.position.set(left + wide / 2, 0.3, (row - 0.5) * 1.0);
      panel.add(g);
      keyViews.set(k.id, { id: k.id, group: g, label, pulse: 0 });
    });
    desk.scale.set(all + 0.4, 1, 2.3);
    bell.position.set(all / 2 + 0.85, 0.05, 0);
    shown = p.start;
    display.set(p.start);
    flag.visible = !p.asksFloor;
    flagLabel.set(p.target);
    tall = null;
  };

  /** Landscape: tower left, panel right. Tall phones: tower behind, panel in front, camera higher. */
  const fitView = () => {
    const now = world.camera.aspect < 0.8;
    if (now === tall) return;
    tall = now;
    if (now) {
      tower.position.set(0, 0, -2.4);
      panel.position.set(-0.4, 0, 2.6);
      panel.scale.setScalar(1.2); // the numbers grow on a phone: so do their keys
      flag.position.set(1.8, 0, -1.9);
      // the whole tower (roof too) under the goal bar, the keys above the big button (art review 3.4)
      fitCameraToPoints(
        world,
        [
          ...boxPoints({ x: -1.6, y: 0, z: -2.9 }, { x: 1.6, y: SHAFT_H + 1.1, z: -1.8 }),
          ...boxPoints({ x: -1.9, y: 0, z: 1.9 }, { x: 1.9, y: 0.9, z: 3.4 }),
        ],
        34,
        { top: 0.2, bottom: 0.26, side: 0.04 },
      );
    } else {
      tower.position.set(-3.7, 0, -1.2);
      // big keys: small ones looked lost on the wide floor, and in a low window their numbers touched
      panel.position.set(1.0, 0, 1.35);
      panel.scale.setScalar((puzzleRef?.places.length ?? 2) > 2 ? 1.25 : 1.6);
      flag.position.set(-1.7, 0, -0.4);
      // the whole tower, roof too, left of the question bar (it was cut off at the top and half covered, V3 7.3)
      fitCameraToPoints(
        world,
        [
          ...boxPoints({ x: -5.1, y: 0, z: -1.7 }, { x: -2.3, y: SHAFT_H + 1.1, z: -0.6 }),
          ...boxPoints({ x: -1.5, y: 0, z: 0.2 }, { x: 4.4, y: 0.9, z: 2.6 }),
        ],
        30,
        { top: 0.115, bottom: 0.14, side: 0.03 },
      );
    }
  };

  return {
    sync(state, prev, dt) {
      env.update(dt);
      const vdt = hitStop.filter(juice.step(state, prev, dt));
      t += vdt;
      const p = state.puzzle;
      if (p !== puzzleRef) {
        puzzleRef = p;
        if (p) build(p);
      }
      if (!p) return;
      fitView();
      // a key press: the floors slide past, the car bobs, the display counts to the new floor
      if (prev && prev.puzzle === p && prev.floor !== state.floor) {
        const d = state.floor - prev.floor;
        const big = Math.abs(d) >= 100;
        audio.play(big ? 'whoosh' : 'pop', { pitch: d > 0 ? 1.1 : 0.85 });
        carSpring.impulse(big ? 6 : 3);
        const key = keys(p).find((k) => k.step === d);
        const kv = key ? keyViews.get(key.id) : undefined;
        if (kv) kv.pulse = 1;
      }
      const before = shown;
      const gap = state.floor - shown;
      shown =
        Math.abs(gap) < 0.5 ? state.floor : shown + gap * Math.min(1, dt * (ctx.reducedMotion ? 30 : 9));
      display.set(Math.round(shown));
      const moved = shown - before;
      if (moved !== 0 && !ctx.reducedMotion)
        barOffset -= Math.sign(moved) * Math.min(0.5, Math.log10(1 + Math.abs(moved)) * 0.6);
      barOffset = ((barOffset % BAR_GAP) + BAR_GAP) % BAR_GAP;
      bars.children.forEach((b, i) => {
        b.position.y = 0.3 + ((i * BAR_GAP + barOffset) % (BAR_GAP * 6));
      });
      const s = squashScale(carSpring.update(vdt) * 0.1);
      car.scale.set(s.x, s.y, s.z);

      // doors: open on the bell (right floor → bear with a parcel, wrong floor → duck in a bathtub)
      let open = 0;
      if (state.phase === 'arrive' || state.phase === 'oops') {
        const total = state.phase === 'arrive' ? ARRIVE_TICKS : OOPS_TICKS;
        const e = (total - state.phaseLeft) / 60;
        const end = total / 60;
        open = Math.min(1, e / 0.35) * Math.min(1, Math.max(0, (end - e) / 0.35));
        bear.visible = state.phase === 'arrive';
        tub.visible = state.phase === 'oops';
        if (bear.visible) {
          const hop = Math.min(1, Math.max(0, (e - 0.4) / 0.6));
          bear.position.set(
            0,
            0.1 + Math.sin(Math.PI * hop) * (ctx.reducedMotion ? 0.1 : 0.5),
            0.3 + hop * 1.1,
          );
        }
        // the bath slides right out of the doors, the duck stands up in it and flaps (V3 7.3)
        const out = Math.min(1, Math.max(0, (e - 0.25) / 0.35)) * Math.min(1, Math.max(0, (end - e) / 0.3));
        tub.position.set(0, 0.1, 0.25 + out * 1.0);
        tub.scale.setScalar(1 + out * 0.55);
        ducky.position.y = 0.36 + (ctx.reducedMotion ? 0 : Math.abs(Math.sin(e * 9)) * 0.22 * out);
        ducky.rotation.z = ctx.reducedMotion ? 0 : Math.sin(e * 18) * 0.25 * out;
      } else {
        bear.visible = false;
        tub.visible = false;
      }
      for (const d of doors) d.mesh.position.x = d.side * (0.4 + open * 0.72);
      if (prev && prev.phase === 'play' && state.phase !== 'play') {
        audio.play('bell');
        bellPulse = 1;
        car.getWorldPosition(tmp).setY(tmp.y + 1.6);
        if (state.phase === 'arrive') {
          audio.play('tada', { delay: 0.35 });
          celebrate(world, tmp, state.core.streak, !!state.core.asked?.question.tags.includes('SIX_SEVEN'));
        } else {
          audio.play('wrong.duck', { delay: 0.4 });
          world.particles.emit('droplet', tmp, 20);
          hitStop.trigger(50);
        }
      }

      bellPulse = Math.max(0, bellPulse - dt * 3);
      const bellGlow = glowId === BELL_ID ? 1 + Math.abs(Math.sin(t * 4)) * 0.1 : 1;
      bell.scale.setScalar((cursorId === BELL_ID ? 1.1 : 1) * bellGlow * (1 + bellPulse * 0.15));
      for (const [id, k] of keyViews) {
        k.pulse = Math.max(0, k.pulse - dt * 4);
        const glow = glowId === id ? 1 + Math.abs(Math.sin(t * 4)) * 0.12 : 1;
        k.group.scale.setScalar((cursorId === id ? 1.1 : 1) * glow * (1 - k.pulse * 0.12));
        if (glow > 1 && Math.floor(t * 6) % 4 === 0) {
          k.group.getWorldPosition(tmp);
          world.particles.emit('sparkle', tmp.setY(tmp.y + 0.6), 2);
        }
      }
      if (!ctx.reducedMotion) flag.rotation.y = Math.sin(t * 1.4) * 0.08;
    },
    pointer(ptr: PointerInfo, state, emit) {
      if (ptr.type !== 'down' || state.phase !== 'play') return;
      const id = hitId(proxies, ptr.raycaster);
      if (id !== null) emit({ t: 'press', id });
    },
    screenPos(_s, id) {
      const target = id === BELL_ID ? bell : keyViews.get(id)?.label;
      if (!target) return null;
      target.getWorldPosition(tmp);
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
