/**
 * 🏰 블록 성 쌓기 diorama (D75): a toy castle wall at the back with the target number on its banner and a flag
 * on the tower. In front of it the child's building: ten-bars standing side by side (each bar ten little
 * cubes tall) and a column of single cubes, with the tower's number on a sign beside them. Two crates in
 * front hold more bars (10) and singles (1): tap a crate to put one on, tap the bars or the singles to take
 * one off. Ten singles click into a bar; taking a single from an empty column breaks a bar into ten.
 */

import {
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  type Material,
  Mesh,
  Vector3,
} from 'three/webgpu';
import { markStatic, mergeStatic } from '../../engine/geo/merge';
import { ball, roundedBox } from '../../engine/geo/shapes';
import { crab } from '../../engine/life/critters';
import { NumberLabel } from '../../engine/numbers/number-label';
import { placeColor } from '../../engine/palette';
import { sandMaterial, toyMaterial } from '../../engine/tsl/materials';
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
  viewShape,
} from '../_shared/diorama';
import { celebrate } from '../_shared/fx';
import { juiceKit } from '../_shared/juice-kit';
import type { StageCtx, StageScene } from '../_shared/module';
import { startStageMap } from '../_shared/stagemap';
import { CASTLE_LOOKS, CASTLE_MOODS, dressCastle } from './maps';
import {
  ADD_ONE,
  ADD_TEN,
  type CastleAction,
  type CastleState,
  RAISE_TICKS,
  TAKE_ONE,
  TAKE_TEN,
  TUMBLE_TICKS,
  towerValue,
} from './rules';

const CUBE = 0.27;
const WALL_Z = -3.0;
const BUILD_Z = -0.6;
const TENS_X0 = -3.3;
const TEN_GAP = 0.4;
const ONES_X = 1.2;
const CRATE_Z = 2.4;

/** A ten-bar: ten little cubes stacked (seams show the ten). */
function barModel(color: string) {
  const g = new Group();
  for (let i = 0; i < 10; i++) {
    const c = new Mesh(roundedBox(CUBE, CUBE - 0.02, CUBE, 0.04), toyMaterial(color));
    c.position.y = CUBE / 2 + i * CUBE;
    c.castShadow = true;
    g.add(c);
  }
  return g;
}

function cubeModel(color: string) {
  const c = new Mesh(roundedBox(CUBE, CUBE - 0.02, CUBE, 0.04), toyMaterial(color));
  c.castShadow = true;
  return c;
}

function crateModel(color: string, inside: Group | Mesh, value: number) {
  const g = new Group();
  const box = new Mesh(roundedBox(1.5, 0.55, 1.0, 0.1), toyMaterial(color));
  box.position.y = 0.28;
  box.castShadow = true;
  g.add(box);
  inside.position.y = 0.55;
  g.add(inside);
  const label = new NumberLabel(value, { size: 0.6, tint: placeColor(value), placeColors: false });
  label.position.set(0, 0.3, 0.62);
  g.add(label);
  return { g, label };
}

const shade = new Color();
/** A hollow in the sand: the wall's own colour, deeper. */
const hollow = (wall: string) => `#${shade.set(wall).lerp(new Color('#7a4f33'), 0.42).getHexString()}`;

/**
 * The castle of packed sand (v4.1, D156): battlements all round the towers, windows and a gate sunk into the wall,
 * ledges, and shells pressed into it. It never moves in itself, so it is drawn in three goes.
 */
function castleWall(wall: string, roof: string) {
  const g = new Group();
  const sand = sandMaterial(wall);
  const dark = toyMaterial(hollow(wall), { finish: 'matte' });
  const put = (geo: BufferGeometry, mat: Material, x: number, y: number, z: number, cast = false) => {
    const m = new Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    g.add(markStatic(m));
    return m;
  };
  /** An arched opening, flat against the wall. */
  const arch = (w: number, h: number, x: number, y: number, z: number, turn = 0) => {
    const slab = put(roundedBox(w, h, 0.08, 0.03), dark, x, y, z);
    const round = put(new CylinderGeometry(w / 2, w / 2, 0.08, 18), dark, x, y + h / 2, z);
    round.rotation.set(Math.PI / 2, 0, 0);
    if (turn) for (const m of [slab, round]) m.rotateOnWorldAxis(UP, turn);
  };
  put(roundedBox(7.6, 2.0, 0.7, 0.1), sand, 0, 1.0, 0, true);
  put(roundedBox(7.6, 0.16, 0.86, 0.06), sand, 0, 1.94, 0);
  put(roundedBox(7.6, 0.3, 0.96, 0.1), sand, 0, 0.12, 0);
  for (let i = 0; i < 9; i++) put(roundedBox(0.5, 0.4, 0.7, 0.06), sand, -3.5 + i * 0.875, 2.2, 0, true);
  for (const x of [-2.75, -1.45]) arch(0.34, 0.42, x, 1.2, 0.33);
  for (const side of [-1, 1]) {
    const x = side * 4.2;
    put(new CylinderGeometry(0.75, 0.86, 3.0, 28), sand, x, 1.5, 0, true);
    put(new CylinderGeometry(0.95, 1.02, 0.3, 28), sand, x, 0.12, 0);
    put(new CylinderGeometry(0.92, 0.76, 0.3, 28), sand, x, 2.86, 0);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      put(
        roundedBox(0.3, 0.3, 0.2, 0.05),
        sand,
        x + Math.sin(a) * 0.82,
        3.12,
        Math.cos(a) * 0.82,
      ).rotation.y = a;
    }
    put(new ConeGeometry(0.86, 1.3, 28), toyMaterial(roof, { finish: 'satin' }), x, 3.7, 0, true);
    put(ball(0.09, 12), toyMaterial('#ffd166', { finish: 'satin' }), x, 4.36, 0);
    for (const [turn, y] of [
      [0, 2.0],
      [-side * 0.8, 1.15],
    ] as const)
      arch(0.26, 0.36, x + Math.sin(turn) * 0.775, y, Math.cos(turn) * 0.775, turn);
    // shells pressed into the sand at the foot
    for (let i = 0; i < 4; i++) {
      const a = -0.9 + i * 0.6;
      const c = ['#ff9fb8', '#ffffff', '#9ad8ea', '#ffd166'][i] as string;
      put(
        ball(0.085, 10),
        toyMaterial(c, { finish: 'satin' }),
        x + Math.sin(a) * 0.98,
        0.3,
        Math.cos(a) * 0.98,
      );
    }
  }
  // the gate: a wooden door in its arch
  arch(1.16, 0.86, 0, 0.42, 0.34);
  put(roundedBox(0.92, 0.95, 0.12, 0.05), toyMaterial('#d99a5b', { finish: 'satin' }), 0, 0.47, 0.42);
  put(
    new CylinderGeometry(0.46, 0.46, 0.12, 24),
    toyMaterial('#d99a5b', { finish: 'satin' }),
    0,
    0.93,
    0.42,
  ).rotation.x = Math.PI / 2;
  put(ball(0.06, 10), toyMaterial('#ffd166', { finish: 'satin' }), 0.3, 0.55, 0.5);
  mergeStatic(g, { colors: true, look: '0.5|0' });
  return g;
}
const UP = new Vector3(0, 1, 0);

export function createCastleScene(world: RenderWorld, ctx: StageCtx): StageScene<CastleState, CastleAction> {
  const root = new Group();
  root.name = 'stage-castle';
  world.scene.add(root);
  stageCamera(world, 12, 7, 40, 1.2);
  const env = startStageMap(world, root, ctx, CASTLE_MOODS, { radius: 7.4, seed: 'castle' });
  const look = CASTLE_LOOKS[env.map] as (typeof CASTLE_LOOKS)[number];
  root.add(mapDiorama(look.shape, look.ground, 7.4, undefined, 'sea'));
  dressCastle(env.map, root, env.life);

  const wall = castleWall(look.wall, look.roof);
  wall.position.z = WALL_Z;
  root.add(wall);
  // the target on a banner on the wall
  const banner = new Mesh(roundedBox(2.5, 1.5, 0.1, 0.14), toyMaterial(look.banner));
  // on the wall's right half, where no bar ever stands in front of it
  banner.position.set(2.6, 1.55, WALL_Z + 0.4);
  root.add(banner);
  const targetLabel = new NumberLabel('', { size: 0.85, placeColors: true });
  targetLabel.centreOn(2.6, 1.55, WALL_Z + 0.4, 0.3);
  root.add(targetLabel);
  // the flag on the right tower: rises when the tower is right
  const pole = new Mesh(new CylinderGeometry(0.05, 0.05, 2.2, 8), toyMaterial('#fffaf0'));
  pole.position.set(4.2, 5.2, WALL_Z);
  root.add(pole);
  const flag = new Mesh(roundedBox(0.9, 0.55, 0.05, 0.04), toyMaterial(look.flag));
  root.add(flag);

  // the building ground and the tower's own number
  const pad = new Mesh(roundedBox(5.6, 0.12, 1.4, 0.06), toyMaterial(look.pad));
  pad.position.set(-1.0, 0.06, BUILD_Z);
  pad.receiveShadow = true;
  root.add(pad);
  const valueLabel = new NumberLabel(0, { size: 0.7, placeColors: true });
  // the tower's own number on a little sign at the pad's front, below the bars
  valueLabel.position.set(-1.6, 0.42, BUILD_Z + 1.25);
  root.add(valueLabel);
  const stick = new Mesh(new CylinderGeometry(0.05, 0.05, 0.4, 6), toyMaterial('#e8b884'));
  stick.position.set(-1.6, 0.2, BUILD_Z + 1.15);
  root.add(stick);

  const bars: Group[] = [];
  const barBorn: number[] = [];
  const cubes: Mesh[] = [];
  const cubeBorn: number[] = [];
  for (let i = 0; i < 9; i++) {
    const b = barModel(look.ten);
    b.position.set(TENS_X0 + i * TEN_GAP, 0.12, BUILD_Z);
    b.visible = false;
    root.add(b);
    bars.push(b);
    barBorn.push(-9);
    const c = cubeModel(look.one);
    c.position.set(ONES_X, 0.12 + CUBE / 2 + i * CUBE, BUILD_Z);
    c.visible = false;
    root.add(c);
    cubes.push(c);
    cubeBorn.push(-9);
  }

  // a wrong tower: a crab scuttles out of the gate, snaps at it and goes back in (V3 7.3 — a miss is a joke)
  const guard = crab(2.1);
  guard.visible = false;
  root.add(guard);

  const tenCrate = crateModel('#f2c28a', barModel(look.ten).rotateZ(Math.PI / 2), 10);
  tenCrate.g.position.set(-1.7, 0, CRATE_Z);
  const oneCrate = crateModel('#f2c28a', cubeModel(look.one), 1);
  oneCrate.g.position.set(1.7, 0, CRATE_Z);
  root.add(tenCrate.g, oneCrate.g);
  // the bar lies in its crate, a little smaller and centred
  const lying = tenCrate.g.children[1] as Group;
  lying.scale.setScalar(0.52);
  lying.position.set(1.35 * 0.52, 0.62, 0);

  const proxyAt = (id: number, r: number, h: number, x: number, y: number, z: number) => {
    const p = hitCylinder(r, h, id);
    p.position.set(x, y, z);
    root.add(p);
    return p;
  };
  const proxies = [
    proxyAt(ADD_TEN, 0.85, 1.4, -1.7, 0.6, CRATE_Z),
    proxyAt(ADD_ONE, 0.85, 1.4, 1.7, 0.6, CRATE_Z),
    proxyAt(TAKE_TEN, 1.9, 3.0, TENS_X0 + 4 * TEN_GAP, 1.5, BUILD_Z),
    proxyAt(TAKE_ONE, 0.5, 3.0, ONES_X, 1.5, BUILD_Z),
  ];
  // the crates squash under the finger (V2 2.2)
  (proxies[0] as Mesh).userData.press = tenCrate.g;
  (proxies[1] as Mesh).userData.press = oneCrate.g;

  let shownTens = -1;
  let shownOnes = -1;
  let lastN = 0;
  let puzzleRef: CastleState['puzzle'] = null;
  let cursorId: number | null = null;
  let glowId: number | null = null;
  let t = 0;
  let lastPhase = 'play';
  const boost = 1.2;
  let fitKey = '';
  const tmp = new Vector3();

  const fitView = () => {
    const key = viewShape(world);
    if (key === fitKey) return;
    fitKey = key;
    for (const l of [targetLabel, valueLabel, tenCrate.label, oneCrate.label]) l.scale.setScalar(boost);
    fitCameraToPoints(
      world,
      [
        ...boxPoints({ x: -5.0, y: 0, z: WALL_Z - 0.8 }, { x: 5.0, y: 4.4, z: WALL_Z + 0.6 }),
        ...boxPoints({ x: -3.6, y: 0, z: BUILD_Z - 0.4 }, { x: 3.0, y: 2.9, z: CRATE_Z + 0.6 }),
      ],
      26,
      { top: 0.2, bottom: 0.08, side: 0.03 },
    );
  };

  const juice = juiceKit(ctx, world.camera, { squash: [wall, banner] });

  return {
    sync(state, prev, dt) {
      env.update(dt);
      // V2 R6: a tiny hit-stop + camera nudge on right / wrong answers
      t += juice.step(state, prev, dt);
      fitView();
      const p = state.puzzle;
      if (!p) return;
      if (p !== puzzleRef) {
        puzzleRef = p;
        targetLabel.set(p.target);
        shownTens = -1;
      }
      const phase = state.phase;
      const total = phase === 'raise' ? RAISE_TICKS : TUMBLE_TICKS;
      const e = phase === 'raise' || phase === 'tumble' ? (total - state.phaseLeft) / 60 : 0;
      // blocks: new ones drop in from above, gone ones just leave
      if (state.tens !== shownTens || state.ones !== shownOnes) {
        const fresh = shownTens < 0;
        for (let i = 0; i < 9; i++) {
          if (i < state.tens && !(bars[i] as Group).visible) barBorn[i] = fresh ? -9 : t;
          if (i < state.ones && !(cubes[i] as Mesh).visible) cubeBorn[i] = fresh ? -9 : t;
          (bars[i] as Group).visible = i < state.tens;
          (cubes[i] as Mesh).visible = i < state.ones;
        }
        shownTens = state.tens;
        shownOnes = state.ones;
        valueLabel.set(towerValue(state));
      }
      const mv = state.lastMove;
      if (mv && mv.n !== lastN) {
        lastN = mv.n;
        if (mv.kind === 'bundle' || mv.kind === 'break') {
          audio.play('pizza.box');
          tmp.set(TENS_X0 + Math.max(0, state.tens - 1) * TEN_GAP, 1.6, BUILD_Z);
          world.particles.emit('sparkle', tmp, 24);
        } else if (mv.kind === 'plain') {
          audio.play(mv.id === ADD_TEN || mv.id === ADD_ONE ? 'pop' : 'slide', {
            pitch: mv.id === ADD_ONE || mv.id === TAKE_ONE ? 1.4 : 1,
          });
        } else audio.play('wrong.boing', { pitch: 1.4 });
      }
      for (let i = 0; i < 9; i++) {
        const fb = Math.max(0, 1 - (t - (barBorn[i] as number)) / 0.25);
        const fc = Math.max(0, 1 - (t - (cubeBorn[i] as number)) / 0.2);
        const wob =
          phase === 'tumble' && !ctx.reducedMotion
            ? Math.sin(e * 15 - i * 0.5) * 0.2 * Math.max(0, 1 - e / 1.3)
            : 0;
        const b = bars[i] as Group;
        b.position.y = 0.12 + (ctx.reducedMotion ? 0 : fb * fb * 2.5);
        b.rotation.z = wob;
        const c = cubes[i] as Mesh;
        c.position.y = 0.12 + CUBE / 2 + i * CUBE + (ctx.reducedMotion ? 0 : fc * fc * 2);
        c.rotation.z = wob * 1.5;
      }
      if (phase !== lastPhase) {
        if (phase === 'raise') {
          audio.play('tada');
          tmp.set(0, 3.2, WALL_Z + 0.6);
          celebrate(world, tmp, state.core.streak, false);
          world.particles.emit('sparkle', tmp.set(4.2, 6, WALL_Z), 40);
          // the flag gets its fireworks (V2 5.1)
          audio.play('firework', { delay: 0.35 });
          world.particles.emit('confetti', tmp.set(4.2, 6.4, WALL_Z), 90);
        } else if (phase === 'tumble') audio.play('wrong.boing');
        lastPhase = phase;
      }
      guard.visible = phase === 'tumble';
      if (guard.visible) {
        const out = ctx.reducedMotion ? 1 : Math.min(1, e / 0.3) * Math.min(1, Math.max(0, (1.5 - e) / 0.3));
        guard.position.set(0.55 + out * 0.5, 0.05, WALL_Z + 0.5 + out * 0.9);
        guard.rotation.set(0, ctx.reducedMotion ? 0 : Math.sin(e * 16) * 0.35, 0);
        guard.position.y += ctx.reducedMotion ? 0 : Math.abs(Math.sin(e * 16)) * 0.16;
      }
      // the flag: half-mast while building, up to the top on a right tower
      const up = phase === 'raise' ? Math.min(1, e / 0.8) : 0;
      flag.position.set(4.65, 4.6 + up * 1.4, WALL_Z);
      flag.rotation.y = ctx.reducedMotion ? 0 : Math.sin(t * 3) * 0.15;
      const pulse = (id: number) =>
        glowId === id && phase === 'play' ? 1 + Math.abs(Math.sin(t * 4)) * 0.1 : 1;
      tenCrate.g.scale.setScalar((cursorId === ADD_TEN ? 1.06 : 1) * pulse(ADD_TEN));
      oneCrate.g.scale.setScalar((cursorId === ADD_ONE ? 1.06 : 1) * pulse(ADD_ONE));
      for (const [id, l] of [
        [ADD_TEN, tenCrate.label],
        [ADD_ONE, oneCrate.label],
      ] as const)
        if (pulse(id) > 1 && Math.floor(t * 6) % 4 === 0) {
          l.getWorldPosition(tmp);
          world.particles.emit('sparkle', tmp, 2);
        }
    },
    pointer(info: PointerInfo, state, emit) {
      if (info.type !== 'down' || state.phase !== 'play') return;
      const id = hitId(proxies, info.raycaster);
      if (id !== null) emit({ t: 'block', id });
    },
    screenPos(state, id) {
      if (id === ADD_TEN) tenCrate.label.getWorldPosition(tmp);
      else if (id === ADD_ONE) oneCrate.label.getWorldPosition(tmp);
      else if (id === TAKE_TEN) tmp.set(TENS_X0 + Math.max(0, state.tens - 1) * TEN_GAP * 0.5, 1.4, BUILD_Z);
      else if (id === TAKE_ONE) tmp.set(ONES_X, 0.12 + Math.max(1, state.ones) * CUBE * 0.5, BUILD_Z);
      else return null;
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
