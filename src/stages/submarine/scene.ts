/**
 * 🤿 잠수함 깊이 diorama (V3 5.2): a tall pole tells the depth, the submarine hangs beside it with its depth on a
 * board and a bar to the pole. In front lie the three lamps with round numbers, later two wheels to turn: 10 and 1
 * (to the right = deeper, once around = ten steps; a click on a side is one step — V3.1 2.6). The light falls to the right: there waits the friend of that depth, or a silly fish in a hat.
 */
import {
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicNodeMaterial,
  TorusGeometry,
  Vector3,
} from 'three/webgpu';
import { HitStop, Spring, squashScale } from '../../engine/fx/juice';
import { bakeParts } from '../../engine/geo/merge';
import { ball, roundedBox, softTriangle } from '../../engine/geo/shapes';
import { octopus, reefFish, scallop, submarine } from '../../engine/life/sea';
import { NumberLabel } from '../../engine/numbers/number-label';
import { placeColor } from '../../engine/palette';
import { toyMaterial } from '../../engine/tsl/materials';
import type { RenderWorld } from '../../engine/world';
import { audio } from '../../infra/audio/audio';
import type { PointerInfo } from '../../scenes/common/controller';
import {
  boxPoints,
  disposeTree,
  fitCameraToPoints,
  hitBox,
  hitId,
  hitSphere,
  stageCamera,
} from '../_shared/diorama';
import { DRAG_NDC, handKit } from '../_shared/drag';
import { celebrate } from '../_shared/fx';
import { juiceKit } from '../_shared/juice-kit';
import type { StageCtx, StageScene } from '../_shared/module';
import { reefStage } from '../_shared/reef';
import { dressSubmarine, SUBMARINE_LOOKS, type SubLook } from './maps';
import { KEY_ID, KEYS, LIGHT_ID, type SubAction, type SubPuzzle, type SubState } from './rules';

/** Heights of depth 0 and of the bottom. */
const TOP_Y = 2.95;
const LOW_Y = 0.72;
const BACK_Z = -1.6;
const POLE_X = -2.5;
const FRIEND_X = 2.45;
/** One step of a wheel: ten to the round. */
const NOTCH = Math.PI / 5;

export function createSubmarineScene(world: RenderWorld, ctx: StageCtx): StageScene<SubState, SubAction> {
  const root = new Group();
  root.name = 'stage-submarine';
  world.scene.add(root);
  stageCamera(world, 11.5, 7, 40, 0.8);
  const env = reefStage(world, root, ctx, 'submarine', SUBMARINE_LOOKS);
  const look = env.look as SubLook;
  dressSubmarine(env.map, root, env.life);
  const juice = juiceKit(ctx, world.camera);

  // ── the depth pole: ten marks, numbers at the top, the middle and the bottom
  const pole = new Group();
  pole.position.set(POLE_X, 0, BACK_Z);
  const rod = new Mesh(new CylinderGeometry(0.13, 0.13, TOP_Y - LOW_Y + 0.9, 16), toyMaterial('#ffffff'));
  rod.position.y = (TOP_Y + LOW_Y) / 2 - 0.2;
  const foot = new Mesh(new CylinderGeometry(0.42, 0.52, 0.22, 22), toyMaterial(look.pole));
  foot.position.y = 0.11;
  const cap = new Mesh(ball(0.22, 16), toyMaterial(look.pole));
  cap.position.y = TOP_Y + 0.3;
  pole.add(rod, foot, cap);
  for (let i = 0; i <= 10; i++) {
    const big = i % 5 === 0;
    const tick = new Mesh(
      new TorusGeometry(big ? 0.17 : 0.14, big ? 0.06 : 0.035, 8, 22),
      toyMaterial(look.pole),
    );
    tick.rotation.x = Math.PI / 2;
    tick.position.y = TOP_Y - (i / 10) * (TOP_Y - LOW_Y);
    pole.add(tick);
  }
  pole.traverse((o) => {
    o.castShadow = true;
    o.receiveShadow = true;
  });
  root.add(bakeParts(pole));
  const marks = [0, 1, 2].map((i) => {
    const l = new NumberLabel(0, { size: 0.52, placeColors: true });
    l.position.set(POLE_X - 0.62, TOP_Y - (i / 2) * (TOP_Y - LOW_Y), BACK_Z + 0.1);
    root.add(l);
    return l;
  });

  // ── the submarine, its depth board and the bar to the pole
  const boat = new Group();
  boat.position.set(0, TOP_Y, BACK_Z);
  root.add(boat);
  const hull = submarine(1.35, look.boat, look.trim);
  hull.rotation.y = Math.PI * 0.36;
  boat.add(hull);
  // pressing the submarine itself lights its lamp too
  const lightProxy = hitSphere(0.95, LIGHT_ID);
  boat.add(lightProxy);
  const board = new NumberLabel(0, { size: 0.62, placeColors: true });
  board.position.set(-0.1, 0.02, 0.95);
  boat.add(board);
  const bar = new Mesh(roundedBox(1, 0.07, 0.07, 0.03), toyMaterial('#ff7a3d', { finish: 'satin' }));
  bar.scale.x = Math.abs(POLE_X) - 0.7;
  bar.position.set(POLE_X / 2 - 0.3, 0, -0.05);
  boat.add(bar);
  // the light: a soft cone to the right
  const beamMat = new MeshBasicNodeMaterial({
    color: '#fff3a6',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: DoubleSide,
  });
  const beam = new Mesh(new ConeGeometry(0.85, 2.1, 28, 1, true), beamMat);
  beam.rotation.z = Math.PI / 2;
  beam.position.set(1.85, 0.05, 0.25);
  boat.add(beam);

  // ── who lives down there
  const friends: Group[] = [
    (() => {
      const g = new Group();
      [
        [0, 0.1, 1.5],
        [0.55, 0.45, 0.85],
        [0.5, -0.35, 0.85],
      ].forEach(([x = 0, y = 0, s = 1], i) => {
        const f = reefFish(s, i ? '#ffd23f' : '#ff8fb0');
        f.position.set(x, y, 0);
        f.rotation.y = -0.9;
        g.add(f);
      });
      return g;
    })(),
    (() => {
      const g = octopus(1.1);
      g.position.y = -0.5;
      return new Group().add(g);
    })(),
    (() => {
      const g = new Group();
      const low = scallop('#ffc4d6', '#ff9fbb');
      const up = scallop('#ffc4d6', '#ff9fbb');
      up.rotation.x = -1.75;
      const pearl = new Mesh(ball(0.27, 20), toyMaterial('#fff6fb', { rimStrength: 0.7 }));
      pearl.position.set(0, 0.26, 0.35);
      g.add(low, up, pearl);
      g.position.y = -0.35;
      return new Group().add(g);
    })(),
  ];
  const silly = reefFish(2.3, '#a7e06a', '#ffffff');
  const hat = new Mesh(new ConeGeometry(0.1, 0.24, 18), toyMaterial('#ff6fa8'));
  hat.position.set(0, 0.36, 0.02);
  const bobble = new Mesh(ball(0.035, 10), toyMaterial('#ffd84d'));
  bobble.position.set(0, 0.49, 0.02);
  silly.add(hat, bobble);
  silly.rotation.y = -0.5;
  const cast = [...friends, silly].map((g) => {
    const holder = new Group();
    holder.add(g);
    holder.visible = false;
    holder.traverse((o) => {
      o.castShadow = true;
    });
    root.add(holder);
    return { holder, pop: new Spring(0, 170, 12) };
  });

  // ── the front row: three lamps, then two wheels
  const front = new Group();
  root.add(front);
  const proxies: Mesh[] = [];
  const lamps = [0, 1, 2].map((i) => {
    const g = new Group();
    g.userData.press = true;
    g.position.x = (i - 1) * 2;
    const base = new Mesh(new CylinderGeometry(0.62, 0.7, 0.2, 26), toyMaterial(look.trim));
    base.position.y = 0.1;
    const glass = new Mesh(ball(0.6, 24), toyMaterial('#fff0a0', { rimStrength: 0.8 }));
    glass.scale.y = 0.92;
    glass.position.y = 0.66;
    const ring = new Mesh(new TorusGeometry(0.16, 0.05, 8, 20), toyMaterial(look.trim));
    ring.position.y = 1.3;
    const body = new Group().add(base, glass, ring);
    body.traverse((o) => {
      o.castShadow = true;
    });
    const label = new NumberLabel(0, { size: 0.62, placeColors: true });
    label.centreOn(0, 0.66, 0, 0.72);
    const proxy = hitSphere(0.92, i);
    proxy.position.y = 0.65;
    proxies.push(proxy);
    g.add(bakeParts(body), label, proxy);
    front.add(g);
    return { g, label, pop: new Spring(0, 200, 13) };
  });
  // the two wheels: 10 at the left, 1 at the right (like the digits of a number). Turned right = deeper
  const dials = [10, 1].map((unit, i) => {
    const g = new Group();
    g.position.set((i - 0.5) * 3.3, 0.86, 0);
    g.rotation.x = -0.32;
    const wheel = new Group();
    const rim = new Mesh(new TorusGeometry(0.72, 0.13, 12, 40), toyMaterial(look.trim, { rimStrength: 0.4 }));
    const parts = new Group().add(rim);
    for (let k = 0; k < 10; k++) {
      // ten grips: one grip on = one step, once around = ten
      const a = (k / 10) * Math.PI * 2;
      const grip = new Mesh(ball(k ? 0.12 : 0.17, 12), toyMaterial(k ? '#fff6e0' : '#ff7a3d'));
      grip.position.set(Math.sin(a) * 0.86, Math.cos(a) * 0.86, 0);
      parts.add(grip);
      if (k % 2) continue;
      const spoke = new Mesh(roundedBox(0.09, 0.72, 0.09, 0.03), toyMaterial('#fff6e0'));
      spoke.position.set(Math.sin(a) * 0.36, Math.cos(a) * 0.36, 0);
      spoke.rotation.z = -a;
      parts.add(spoke);
    }
    parts.traverse((o) => {
      o.castShadow = true;
    });
    wheel.add(bakeParts(parts));
    const label = new NumberLabel(unit, { size: 0.62, tint: placeColor(unit), placeColors: false });
    label.centreOn(0, 0, 0, 0.42);
    const stand = new Mesh(roundedBox(0.5, 0.9, 0.24, 0.08), toyMaterial(look.pole));
    stand.position.set(0, -0.5, -0.24);
    stand.castShadow = true;
    // up at the left, down at the right: which way a turn (or a click on that side) takes the boat
    const ways = [-1, 1].map((dir) => {
      const arrow = new Mesh(softTriangle(0.3, 0.16), toyMaterial(dir > 0 ? '#ff8f7a' : '#6fc4f0'));
      arrow.position.set(dir * 1.27, 0, 0);
      if (dir > 0) arrow.rotation.z = Math.PI;
      // half the wheel each, rim and all, out to the arrow
      const proxy = hitBox(1.4, 2.1, 0.3, KEY_ID + KEYS.indexOf(dir * unit));
      proxy.position.set(dir * 0.7, 0, 0.1);
      proxies.push(proxy);
      g.add(arrow, proxy);
      return { arrow, proxy };
    });
    g.add(wheel, stand, label);
    front.add(g);
    // where the wheel rests (radians), what the hand has turned past the last step, and the shown angle
    return { g, wheel, unit, ways, pop: new Spring(0, 200, 13), rest: 0, over: 0 };
  });
  /** The wheel in the hand: the angle of the last look at it. */
  let turned: { dial: (typeof dials)[number]; angle: number } | null = null;
  const facing = new Vector3();
  const hand = handKit({
    proxies: proxies.slice(3),
    plane: () => {
      const d = turned?.dial ?? dials[0];
      return {
        normal: facing.set(0, 0, 1).transformDirection((d as (typeof dials)[number]).g.matrixWorld),
        point: (d as (typeof dials)[number]).g.getWorldPosition(new Vector3()),
      };
    },
    onGrab: () => audio.play('ui.tap'),
  });
  const angleOf = (d: (typeof dials)[number]) => {
    const at = d.g.worldToLocal(hand.at.clone());
    return Math.atan2(at.y, at.x);
  };

  /** What the hand has turned since the last step. */
  let pending = 0;
  const hitStop = new HitStop();
  const bob = new Spring(0, 220, 10);
  let puzzleRef: SubPuzzle | null = null;
  let tall: boolean | null = null;
  let cursorId: number | null = null;
  let glowId: number | null = null;
  let shown = 0;
  let light = 0;
  let t = 0;
  const tmp = new Vector3();

  const fitView = () => {
    const now = world.camera.aspect < 0.8;
    if (now === tall) return;
    tall = now;
    front.position.z = now ? 2.6 : 1.55;
    fitCameraToPoints(
      world,
      [
        ...boxPoints({ x: -3.45, y: 0, z: BACK_Z - 0.4 }, { x: 3.45, y: TOP_Y + 1.2, z: BACK_Z + 0.4 }),
        ...boxPoints({ x: -3.2, y: 0, z: 0.8 }, { x: 3.2, y: 0.9, z: front.position.z + 0.7 }),
      ],
      now ? 38 : 26,
      now ? { top: 0.22, bottom: 0.22, side: 0.03 } : { top: 0.21, bottom: 0.17, side: 0.03 },
    );
  };
  const yOf = (depth: number, floor: number) => TOP_Y - (depth / floor) * (TOP_Y - LOW_Y);

  return {
    sync(state, prev, dt) {
      env.update(dt);
      const vdt = hitStop.filter(juice.step(state, prev, dt));
      t += vdt;
      const p = state.puzzle;
      if (!p) return;
      fitView();
      if (p !== puzzleRef) {
        puzzleRef = p;
        hand.cancel(); // solved by key while the mouse still held it: letting go now must not count
        marks.forEach((m, i) => {
          m.set((p.floor / 2) * i);
        });
        lamps.forEach((l, i) => {
          l.label.set(p.lamps[i] ?? 0);
        });
      }
      const same = prev && prev.puzzle === p;
      if (same && prev.depth !== state.depth) {
        const d = state.depth - prev.depth;
        if (state.phase === 'dive') audio.play('whoosh', { pitch: 0.9 });
        else {
          audio.play('pop', { pitch: d > 0 ? 0.88 : 1.12 });
          // a quick turn may go several notches in one frame
          const w = dials.reduce<(typeof dials)[number] | null>(
            (best, x) => (d % x.unit === 0 && x.unit > (best?.unit ?? 0) ? x : best),
            null,
          );
          if (w) {
            const notches = (d / w.unit) * NOTCH;
            w.rest -= notches;
            if (turned?.dial === w) w.over += notches;
          }
        }
        bob.impulse(Math.abs(d) >= 10 ? 5 : 2.5);
      }
      if (same && prev.bumps !== state.bumps) {
        audio.play('zombie.nope');
        bob.impulse(6);
      }
      const friend = state.core.index % friends.length;
      if (same && prev.phase !== state.phase) {
        tmp.set(FRIEND_X, yOf(state.depth, p.floor), BACK_Z);
        if (state.phase === 'found') {
          audio.play('tada', { delay: 0.2 });
          celebrate(world, tmp, state.core.streak, false);
          env.cheer({ x: tmp.x, z: tmp.z });
        } else if (state.phase === 'silly') {
          audio.play('wrong.pfft');
          hitStop.trigger(50);
        }
      }

      const size = (id: number) =>
        (cursorId === id ? 1.12 : 1) *
        (glowId === id && !ctx.reducedMotion ? 1 + Math.abs(Math.sin(t * 4)) * 0.1 : 1);
      const gap = state.depth - shown;
      const quick = ctx.reducedMotion ? 30 : state.phase === 'dive' || state.phase === 'pick' ? 3.4 : 9;
      shown = Math.abs(gap) < 0.5 ? state.depth : shown + gap * Math.min(1, vdt * quick);
      board.set(Math.round(shown));
      const float = ctx.reducedMotion ? 0 : Math.sin(t * 1.3) * 0.035;
      boat.position.y = yOf(shown, p.floor) + float;
      const sq = squashScale(bob.update(vdt) * 0.09);
      const hullSize = 1.35 * size(LIGHT_ID);
      hull.scale.set(hullSize * sq.x, hullSize * sq.y, hullSize * sq.z);
      const prop = hull.userData.prop as Group | undefined;
      if (prop && !ctx.reducedMotion) prop.rotation.z += vdt * (Math.abs(gap) > 0.5 ? 16 : 3);

      const on = state.phase === 'found' || state.phase === 'silly';
      light += ((on ? 1 : 0) - light) * Math.min(1, vdt * 7);
      beam.visible = light > 0.02;
      beamMat.opacity = light * 0.42;
      cast.forEach((c, i) => {
        const here = state.phase === 'found' ? i === friend : state.phase === 'silly' && i === friends.length;
        c.pop.target = here ? 1 : 0;
        const k = c.pop.update(vdt);
        c.holder.visible = k > 0.04;
        c.holder.scale.setScalar(Math.max(0.01, k) * 1.3);
        c.holder.position.set(FRIEND_X, boat.position.y + 0.05, BACK_Z + 1);
        if (!ctx.reducedMotion)
          c.holder.rotation.z = Math.sin(t * 5) * (state.phase === 'silly' ? 0.16 : 0.06);
      });

      const guessing = state.phase === 'pick' || (state.phase === 'dive' && state.lamp !== null);
      lamps.forEach((l, i) => {
        l.pop.target = guessing && (state.phase === 'pick' || state.lamp === i) ? 1 : 0;
        const k = l.pop.update(vdt);
        l.g.visible = k > 0.05;
        l.g.scale.setScalar(Math.max(0.01, k) * size(i));
      });
      if (state.phase !== 'play') turned = null;
      dials.forEach((d, i) => {
        d.pop.target = guessing ? 0 : 1;
        const v = d.pop.update(vdt);
        d.g.visible = v > 0.05;
        d.g.scale.setScalar(Math.max(0.01, v));
        if (turned?.dial !== d) d.over = 0;
        // nobody touches it: a little rocking says that it turns
        const rock = turned || ctx.reducedMotion || state.phase !== 'play' ? 0 : Math.sin(t * 2.2 + i) * 0.07;
        const quickTurn = ctx.reducedMotion ? 1 : Math.min(1, dt * 18);
        d.wheel.rotation.z += (d.rest + d.over + rock - d.wheel.rotation.z) * quickTurn;
        for (const w of d.ways) w.arrow.scale.setScalar(size(w.proxy.userData.hit as number));
      });
    },
    pointer(ptr: PointerInfo, state, emit) {
      const playing = state.phase === 'play';
      const up = hand.pointer(ptr, playing);
      if (up) {
        // not turned: a click on that side is one step
        if (up.travel < DRAG_NDC) emit({ t: 'press', id: up.id });
        turned = null;
        return;
      }
      if (playing && hand.held !== null) {
        const dial = dials.find((d) => d.ways.some((w) => w.proxy.userData.hit === hand.held));
        if (dial && ptr.type === 'down') turned = { dial, angle: Number.NaN };
        else if (turned && hand.moved) {
          const now = angleOf(turned.dial);
          if (!Number.isNaN(turned.angle)) {
            let by = now - turned.angle;
            if (by > Math.PI) by -= Math.PI * 2;
            if (by < -Math.PI) by += Math.PI * 2;
            // a whole step on: the boat moves by one (the wheel's rest follows in `sync`)
            turned.dial.over += by;
            pending += by;
            while (Math.abs(pending) >= NOTCH * 0.75) {
              const dir = pending < 0 ? 1 : -1; // clockwise = deeper
              pending += dir * NOTCH;
              emit({ t: 'press', id: KEY_ID + KEYS.indexOf(dir * turned.dial.unit) });
            }
          } else pending = 0;
          turned.angle = now;
        }
        return;
      }
      if (ptr.type !== 'down') return;
      const open = state.phase === 'pick' ? proxies.slice(0, 3) : playing ? [lightProxy] : [];
      const id = hitId(open, ptr.raycaster);
      if (id === null) return;
      emit(state.phase === 'pick' ? { t: 'lamp', id } : { t: 'press', id });
    },
    screenPos(s, id) {
      // the lamps are gone once the boat is down, the keys come only then
      if (id < KEY_ID !== (s.phase === 'pick')) return null;
      const way = dials.flatMap((d) => d.ways).find((w) => w.proxy.userData.hit === id);
      const g = id === LIGHT_ID ? boat : (way?.proxy ?? lamps[id]?.g);
      if (!g) return null;
      const v = g.getWorldPosition(tmp).project(world.camera);
      return { x: v.x, y: v.y };
    },
    holding: () => hand.held !== null,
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
