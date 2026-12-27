/**
 * 🐙 문어 계산대 diorama (V3 5.2): the octopus stands behind a long counter with three baskets on it, each with its
 * number and that many pearls (ten-sticks and ones). Touch two: they lift, slide together and pour into one
 * basket — the sum of the pair — and the last basket waits beside it. Shell plates in front carry the answers.
 * Wrong: the octopus puffs a lilac ink cloud. A chosen basket lifts *and* wears a ring (never colour alone, P9).
 */
import { CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, TorusGeometry, Vector3 } from 'three/webgpu';
import { HitStop, Spring, squashScale } from '../../engine/fx/juice';
import { bakeParts } from '../../engine/geo/merge';
import { ball, capsule, roundedBox } from '../../engine/geo/shapes';
import { octopus } from '../../engine/life/sea';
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
  stageCamera,
} from '../_shared/diorama';
import { celebrate } from '../_shared/fx';
import { juiceKit } from '../_shared/juice-kit';
import type { StageCtx, StageScene } from '../_shared/module';
import { reefStage } from '../_shared/reef';
import { crown, dressOctopus, OCTOPUS_LOOKS, type OctopusLook } from './maps';
import {
  INK_TICKS,
  JOIN_TICKS,
  type OctopusAction,
  type OctopusPuzzle,
  type OctopusState,
  PLATE_ID,
  PLATES,
  SOLD_TICKS,
  sumsFor,
} from './rules';

/** Baskets differ in colour; their number is what counts. */
const BASKET = ['#ffcf5c', '#ff9fc0', '#8fdc9f'] as const;
const PLATE = ['#ffd9e4', '#d9ecff', '#e2f6d2'] as const;
const TOP = 1.06;
/** The octopus's size. */
const BODY = 2.7;
const SPREAD = 1.95;
const smooth = (k: number) => {
  const x = Math.min(1, Math.max(0, k));
  return x * x * (3 - 2 * x);
};

interface Basket {
  group: Group;
  ring: Mesh;
  ones: InstancedMesh;
  tens: InstancedMesh;
  label: NumberLabel;
  lift: Spring;
  calm: number;
  home: Vector3;
  shown: number;
}

export function createOctopusScene(
  world: RenderWorld,
  ctx: StageCtx,
): StageScene<OctopusState, OctopusAction> {
  const root = new Group();
  root.name = 'stage-octopus';
  world.scene.add(root);
  stageCamera(world, 11.5, 7, 40, 0.8);
  const env = reefStage(world, root, ctx, 'octopus', OCTOPUS_LOOKS);
  const look = env.look as OctopusLook;
  dressOctopus(env.map, root, env.life);

  // ── the octopus behind the counter
  const keeper = octopus(BODY, look.skin);
  keeper.position.set(0, 0.35, -2.35);
  root.add(keeper);
  const legs = keeper.userData.legs as Group[];
  if (env.map === 4) {
    const c = crown();
    c.position.set(0, 1.08, 0);
    keeper.add(c);
  }
  const juice = juiceKit(ctx, world.camera);

  // ── the counter
  const counter = new Group();
  counter.position.set(0, 0, -0.75);
  root.add(counter);
  const front = new Mesh(roundedBox(6.6, 0.95, 1.3, 0.16), toyMaterial(look.counter, { finish: 'satin' }));
  front.position.y = 0.48;
  const board = new Mesh(roundedBox(6.9, 0.12, 1.55, 0.06), toyMaterial('#fffaf0', { finish: 'satin' }));
  board.position.y = 1;
  counter.add(front, board);
  for (let i = 0; i < 6; i++) {
    const dot = new Mesh(ball(0.17, 14), toyMaterial(look.stripe, { finish: 'satin' }));
    dot.scale.z = 0.35;
    dot.position.set(-2.75 + i * 1.1, 0.45, 0.65);
    counter.add(dot);
  }
  counter.traverse((o) => {
    o.castShadow = true;
    o.receiveShadow = true;
  });
  bakeParts(counter);

  // ── three baskets with their pearls
  const pearlGeo = ball(0.1, 10);
  const stickGeo = capsule(0.075, 0.44);
  const proxies: Mesh[] = [];
  const m4 = new Matrix4();
  const baskets: Basket[] = [0, 1, 2].map((i) => {
    const group = new Group();
    counter.add(group);
    const hex = BASKET[i] as string;
    const body = new Mesh(new CylinderGeometry(0.62, 0.48, 0.5, 26), toyMaterial(hex, { finish: 'matte' }));
    body.position.y = 0.25;
    const inside = new Mesh(new CylinderGeometry(0.55, 0.55, 0.03, 26), toyMaterial('#fff6e2'));
    inside.position.y = 0.5;
    const rim = new Mesh(new TorusGeometry(0.61, 0.06, 10, 32), toyMaterial('#ffffff', { finish: 'satin' }));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.5;
    for (const m of [body, rim]) m.castShadow = true;
    const ring = new Mesh(
      new TorusGeometry(0.78, 0.06, 10, 36),
      toyMaterial('#ff7a3d', { finish: 'satin', rimStrength: 0.7 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.05;
    const ones = new InstancedMesh(pearlGeo, toyMaterial('#fff7fb', { rimStrength: 0.4 }), 9);
    const tens = new InstancedMesh(stickGeo, toyMaterial('#7fb4ff', { finish: 'satin' }), 9);
    ones.frustumCulled = false;
    tens.frustumCulled = false;
    const label = new NumberLabel(0, { size: 0.62, placeColors: true });
    label.centreOn(0, 0.26, 0.5, 0.3);
    const proxy = hitCylinder(0.85, 1.15, i);
    proxy.position.y = 0.5;
    proxies.push(proxy);
    const shell = new Group();
    shell.add(body, inside, rim);
    group.add(bakeParts(shell), ring, ones, tens, label, proxy);
    return {
      group,
      ring,
      ones,
      tens,
      label,
      lift: new Spring(0, 200, 16),
      calm: 0,
      home: label.position.clone(),
      shown: -1,
    };
  });
  /** That many pearls: ten-sticks lie at the back, ones in rows of five in front. */
  const fill = (b: Basket, n: number) => {
    if (b.shown === n) return;
    b.shown = n;
    b.label.set(n);
    const t = Math.min(9, Math.floor(n / 10));
    const o = n % 10;
    for (let k = 0; k < t; k++) {
      m4.makeRotationX(Math.PI / 2).setPosition((k - (t - 1) / 2) * 0.12, 0.58, -0.12);
      b.tens.setMatrixAt(k, m4);
    }
    for (let k = 0; k < o; k++) {
      const row = Math.floor(k / 5);
      const inRow = Math.min(5, o - row * 5);
      m4.makeTranslation(
        ((k % 5) - (inRow - 1) / 2) * 0.19,
        0.6 + (t ? 0.09 : 0),
        (t ? 0.3 : 0.12) - row * 0.2,
      );
      b.ones.setMatrixAt(k, m4);
    }
    b.tens.count = t;
    b.ones.count = o;
    b.tens.instanceMatrix.needsUpdate = true;
    b.ones.instanceMatrix.needsUpdate = true;
  };
  const signs = [0, 1].map(() => {
    const s = new NumberLabel('+', { size: 0.62, badge: false });
    counter.add(s);
    return s;
  });

  // ── answer plates: scallop-edged discs in front of the counter
  const panel = new Group();
  root.add(panel);
  const plates = Array.from({ length: PLATES }, (_, i) => {
    const group = new Group();
    group.userData.press = true;
    const hex = PLATE[i] as string;
    const edge = new InstancedMesh(ball(0.2, 12), toyMaterial(hex, { finish: 'satin' }), 12);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      m4.makeScale(1, 0.55, 1).setPosition(Math.cos(a) * 0.66, 0.1, Math.sin(a) * 0.66);
      edge.setMatrixAt(k, m4);
    }
    const plate = new Mesh(
      new CylinderGeometry(0.7, 0.62, 0.18, 30),
      toyMaterial('#fffdf6', { finish: 'satin' }),
    );
    plate.position.y = 0.12;
    edge.castShadow = true;
    plate.castShadow = true;
    const label = new NumberLabel(0, { size: 0.66, placeColors: true });
    label.centreOn(0, 0.22, 0, 0.8);
    const proxy = hitCylinder(0.86, 0.5, PLATE_ID + i);
    proxy.position.y = 0.2;
    proxies.push(proxy);
    group.add(edge, plate, label, proxy);
    group.position.set((i - (PLATES - 1) / 2) * 2.05, 0.03, 0);
    panel.add(group);
    return { group, label, show: 0 };
  });

  // ── the ink cloud: six soft lilac puffs
  const ink = new InstancedMesh(ball(1, 14), toyMaterial('#a99be0', { finish: 'matte' }), 6);
  ink.frustumCulled = false;
  ink.visible = false;
  root.add(ink);

  const hitStop = new HitStop();
  const hop = new Spring(0, 220, 10);
  const legUp: number[] = [];
  let puzzleRef: OctopusPuzzle | null = null;
  let tall: boolean | null = null;
  let cursorId: number | null = null;
  let glowId: number | null = null;
  let t = 0;
  let wave = 0;
  const tmp = new Vector3();

  const fitView = () => {
    const now = world.camera.aspect < 0.8;
    if (now === tall) return;
    tall = now;
    panel.position.z = now ? 2.5 : 1.75;
    fitCameraToPoints(
      world,
      [
        ...boxPoints({ x: -3.4, y: 0, z: -2.6 }, { x: 3.4, y: 3.2, z: -1.2 }),
        ...boxPoints({ x: -2.8, y: 0, z: 0.6 }, { x: 2.8, y: 0.5, z: now ? 3.3 : 2.55 }),
      ],
      now ? 38 : 31,
      now ? { top: 0.2, bottom: 0.14, side: 0.03 } : { top: 0.22, bottom: 0.15, side: 0.03 },
    );
  };

  /** Where every basket and sign stands for the state (x on the counter), and what it holds. */
  const layout = (s: OctopusState, p: OctopusPuzzle, dt: number) => {
    const chosen = s.picked.length === 2 && s.phase !== 'pick';
    const [i = 0, j = 1] = [...s.picked].sort((a, b) => a - b);
    const merged = s.made !== null && s.phase !== 'join';
    const joining = s.phase === 'join' ? smooth(1 - s.phaseLeft / JOIN_TICKS) : merged ? 1 : 0;
    const sold = s.phase === 'sold' ? smooth(((SOLD_TICKS - s.phaseLeft) / SOLD_TICKS) * 3) : 0;
    const rest = chosen ? sumsFor(p, [i, j]).rest : -1;
    baskets.forEach((b, k) => {
      const home = (k - 1) * SPREAD;
      let x = home;
      if (chosen && k !== rest) x = home + (-1.15 - home) * joining;
      if (chosen && k === rest) x = home + (1.15 - home) * joining;
      if (sold > 0) x *= 1 - sold;
      const gone = (merged && k === j) || (sold > 0.98 && k === rest);
      b.group.visible = !gone;
      b.label.visible = !(sold > 0.5 && k === rest);
      fill(b, sold > 0.9 && k === i ? p.answer : merged && k === i ? (s.made ?? 0) : (p.operands[k] ?? 0));
      const up = s.phase === 'pick' ? s.picked.includes(k) : chosen && k !== rest && !merged;
      b.lift.target = up ? 1 : 0;
      const lift = Math.max(0, b.lift.update(dt));
      const arc = s.phase === 'join' && k !== rest ? Math.sin(joining * Math.PI) * 0.35 : 0;
      b.group.position.set(x, TOP + lift * 0.28 + arc, k === j && joining > 0 && !merged ? 0.02 : 0);
      b.ring.visible = up;
      const glow = glowId === k ? 1 + Math.abs(Math.sin(t * 4)) * 0.1 : 1;
      const big = (cursorId === k ? 1.09 : 1) * glow;
      b.group.scale.setScalar(big);
      // the basket bounces and swells, its number only glides up with it: a number that shakes is hard to read (v3.2)
      b.calm += ((up ? 1 : 0) - b.calm) * Math.min(1, dt * 12);
      b.label.scale.setScalar(1 / big);
      b.label.position.copy(b.home).divideScalar(big);
      b.label.position.y += ((b.calm - lift) * 0.28) / big;
    });
    // the signs stand between the baskets; once two are one, only the last sign is left
    const [first, second] = signs as [NumberLabel, NumberLabel];
    first.visible = joining < 0.3 && sold === 0;
    second.visible = sold === 0;
    first.set(p.ops[0]);
    first.position.set(-SPREAD / 2, TOP + 0.45, 0.45);
    if (chosen && joining >= 0.3) {
      second.set(sumsFor(p, [i, j]).last.op);
      second.position.set(0, TOP + 0.45, 0.45);
    } else {
      second.set(p.ops[1]);
      second.position.set(SPREAD / 2, TOP + 0.45, 0.45);
    }
  };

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
        for (const b of baskets) b.shown = -1;
      }
      const same = prev && prev.puzzle === p;
      if (same && prev.phase === 'pick' && state.picked.length !== prev.picked.length)
        audio.play('pop', { pitch: state.picked.length > prev.picked.length ? 1.15 : 0.9 });
      if (same && state.early > prev.early) {
        audio.play('zombie.nope');
        hop.impulse(3);
      }
      if (same && prev.phase !== state.phase) {
        keeper.getWorldPosition(tmp).setY(3.2);
        if (state.phase === 'join') {
          audio.play('merge');
          wave = 1;
        } else if (state.phase === 'last') {
          baskets[Math.min(...state.picked)]?.group.getWorldPosition(tmp);
          world.particles.emit('sparkle', tmp.setY(tmp.y + 0.9), 22);
        } else if (state.phase === 'sold') {
          audio.play('pizza.ding');
          audio.play('tada', { delay: 0.3 });
          celebrate(world, tmp, state.core.streak, false);
          env.cheer({ x: 0, z: -2.35 });
          hop.impulse(8);
          wave = 1.6;
        } else if (state.phase === 'ink') {
          audio.play('wrong.pfft');
          hitStop.trigger(50);
          hop.impulse(-5);
        }
      }
      layout(state, p, vdt);

      // plates rise while there is a little sum to answer
      // (away while the pair is still being chosen: empty plates looked more like buttons than the baskets, V3.1)
      const asking = state.phase === 'part' || state.phase === 'last' || state.phase === 'ink';
      plates.forEach((pl, i) => {
        const value = state.sum?.plates[i];
        if (value !== undefined && asking) pl.label.set(value);
        const live = asking && value !== undefined;
        pl.label.visible = live;
        pl.show += ((live ? 1 : 0) - pl.show) * Math.min(1, vdt * 12);
        pl.group.visible = pl.show > 0.04;
        const tried = value !== undefined && state.tried.includes(value);
        const glow = glowId === PLATE_ID + i ? 1 + Math.abs(Math.sin(t * 4)) * 0.1 : 1;
        pl.group.scale.setScalar(pl.show * (tried ? 0.72 : 1) * (cursorId === PLATE_ID + i ? 1.1 : 1) * glow);
        pl.group.position.y = 0.03 + (tried ? -0.02 : 0);
      });

      // the octopus: breathing, swaying legs; the front ones reach over when two baskets go together
      wave = Math.max(0, wave - vdt * 0.9);
      const sq = squashScale(hop.update(vdt) * 0.16);
      keeper.scale.set(BODY * sq.x, BODY * sq.y, BODY * sq.z);
      if (!ctx.reducedMotion) {
        const bounce = state.phase === 'sold' ? Math.abs(Math.sin(t * 7)) * 0.35 : 0;
        keeper.position.y = 0.35 + Math.sin(t * 1.4) * 0.05 + bounce;
        keeper.rotation.y = Math.sin(t * 0.7) * 0.1;
        legs.forEach((leg, i) => {
          // a sale: the arms go up and wave (the two in front stay below its eyes)
          const up =
            state.phase === 'sold'
              ? ([0.05, 0.8, 1.15, 1.15][Math.min(i, 7 - i)] ?? 1) + Math.sin(t * 13 + i) * 0.12
              : 0;
          legUp[i] = (legUp[i] ?? 0) + (up - (legUp[i] ?? 0)) * Math.min(1, vdt * 9);
          leg.rotation.x =
            -(legUp[i] ?? 0) +
            Math.sin(t * 1.8 + i * 1.3) * 0.07 -
            Math.sin(Math.min(1, wave) * Math.PI) * 0.55;
        });
      }
      ink.visible = state.phase === 'ink';
      if (ink.visible) {
        const e = (INK_TICKS - state.phaseLeft) / INK_TICKS;
        for (let k = 0; k < 6; k++) {
          const a = k * 1.05;
          const r = Math.sin(Math.min(1, e * 1.15) * Math.PI) * (0.34 + (k % 3) * 0.1);
          m4.makeScale(r, r * 0.85, r).setPosition(
            Math.cos(a) * (0.5 + e * 1.5),
            1.9 + Math.sin(a) * 0.3 + e * 0.9,
            -1.55 + Math.sin(k * 2.1) * 0.15,
          );
          ink.setMatrixAt(k, m4);
        }
        ink.instanceMatrix.needsUpdate = true;
      }
    },
    pointer(ptr: PointerInfo, state, emit) {
      if (ptr.type !== 'down') return;
      const picking = state.phase === 'pick';
      if (!picking && state.phase !== 'part' && state.phase !== 'last') return;
      const id = hitId(
        proxies.filter((_, i) => i < 3 === picking),
        ptr.raycaster,
      );
      if (id === null) return;
      emit(picking ? { t: 'basket', id } : { t: 'plate', id });
    },
    screenPos(_s, id) {
      const label = id >= PLATE_ID ? plates[id - PLATE_ID]?.label : baskets[id]?.label;
      if (!label) return null;
      label.getWorldPosition(tmp);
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
