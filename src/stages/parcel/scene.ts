/**
 * 📦 택배 배달 diorama (V2 7.4): a slanted parcel shelf holds the sum the long way — the first number's
 * digits on top, the second under it with its sign, a ribbon line, and an open box per answer digit. Every
 * column keeps its place colour (ones green, tens blue, hundreds purple, thousands gold), so a digit always
 * sits under its own kind. Over the columns, little circles to note a carry ("1") or a borrow ("-1"). In front,
 * the digit parcels 0–9 and a "take out" crate (a red ✕). The box to fill bobs with a yellow frame. A van waits
 * on the right: a right number and it toots and drives off; a wrong one and it honks and rocks.
 */
import { CylinderGeometry, Group, Mesh, TorusGeometry, Vector3 } from 'three/webgpu';
import { HitStop, Spring, squashScale } from '../../engine/fx/juice';
import { roundedBox } from '../../engine/geo/shapes';
import { NumberLabel } from '../../engine/numbers/number-label';
import { PLACE_COLORS } from '../../engine/palette';
import { toyMaterial } from '../../engine/tsl/materials';
import type { RenderWorld } from '../../engine/world';
import { audio } from '../../infra/audio/audio';
import type { PointerInfo } from '../../scenes/common/controller';
import { cloudTop } from '../_shared/cloud-top';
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
import { dressParcel, PARCEL_LOOKS, PARCEL_MOODS, PARCEL_WATER } from './maps';
import {
  actionFor,
  BOX_ID,
  DIGIT_ID,
  digitAt,
  digitCount,
  ERASE_ID,
  MARK_ID,
  OOPS_TICKS,
  type ParcelAction,
  type ParcelPuzzle,
  type ParcelState,
  SENT_TICKS,
} from './rules';

const COL_W = 1.0;
const ROW_TOP = 2.9;
const ROW_B = 1.95;
const ROW_LINE = 1.45;
const ROW_ANS = 0.85;
const ROW_MARK = 3.65;
/** The sum on the shelf is printed straight on the wood, without plates: bigger digits in the same rows (V3.1 1.1). */
const BOARD = { size: 1.08, badge: false, placeColors: false } as const;

interface Pick {
  id: number;
  group: Group;
  pulse: number;
}

const placeTint = (i: number) => PLACE_COLORS[Math.min(i, PLACE_COLORS.length - 1)] ?? PLACE_COLORS[0];

function crate(w: number, h: number, color: string, open: boolean, rim?: string): Group {
  const g = new Group();
  const mat = toyMaterial(color, { finish: 'matte' });
  const rimMat = rim ? toyMaterial(rim, { finish: 'satin' }) : mat;
  if (!open) {
    const box = new Mesh(roundedBox(w, h, w, 0.05), mat);
    box.position.y = h / 2;
    box.castShadow = true;
    const tape = new Mesh(roundedBox(w + 0.01, 0.04, w * 0.22, 0.01), toyMaterial('#fff4d8'));
    tape.position.y = h + 0.005;
    g.add(box, tape);
    return g;
  }
  // an open box: a floor and four low walls
  const floor = new Mesh(roundedBox(w, 0.06, w, 0.02), mat);
  g.add(floor);
  for (const [x, z, sx, sz] of [
    [0, w / 2, w, 0.06],
    [0, -w / 2, w, 0.06],
    [w / 2, 0, 0.06, w],
    [-w / 2, 0, 0.06, w],
  ] as const) {
    const wall = new Mesh(roundedBox(sx, h, sz, 0.02), rimMat);
    wall.position.set(x, h / 2, z);
    g.add(wall);
  }
  return g;
}

export function createParcelScene(world: RenderWorld, ctx: StageCtx): StageScene<ParcelState, ParcelAction> {
  const root = new Group();
  root.name = 'stage-parcel';
  world.scene.add(root);
  const CAM_H = 8.6;
  const CAM_D = 11.4;
  stageCamera(world, CAM_D, CAM_H, 40, 1.2);
  const juice = juiceKit(ctx, world.camera);
  const env = startStageMap(world, root, ctx, PARCEL_MOODS, null, true);
  const look = PARCEL_LOOKS[env.map] as (typeof PARCEL_LOOKS)[number];
  root.add(mapDiorama(look.shape, look.ground, 7, undefined, 'cloud'));
  root.add(
    cloudTop(look.shape, look.ground, 7, {
      tier: world.tier,
      seed: `parcel:${env.map}`,
      still: ctx.reducedMotion,
      life: env.life,
      avoid: PARCEL_WATER[env.map] ?? [],
    }),
  );
  dressParcel(env.map, root, env.life);

  // ── the slanted shelf: everything on it lives in its plane (x right, y up the slope)
  const shelf = new Group();
  shelf.position.set(0, 0.1, -1.4);
  shelf.rotation.x = -0.42;
  root.add(shelf);
  const board = new Mesh(roundedBox(5.4, 4.2, 0.2, 0.12), toyMaterial(look.shelf, { finish: 'satin' }));
  board.position.set(0, 2.15, -0.12);
  board.receiveShadow = true;
  shelf.add(board);
  const legs = new Mesh(roundedBox(4.6, 0.3, 1.0, 0.1), toyMaterial('#e8c49a'));
  legs.position.set(0, 0.0, 0.3);
  shelf.add(legs);
  const content = new Group();
  shelf.add(content);

  // ── the van
  const van = new Group();
  const cargo = new Mesh(roundedBox(1.4, 1.1, 1.0, 0.12), toyMaterial('#ffffff'));
  cargo.position.set(-0.3, 0.75, 0);
  const cab = new Mesh(roundedBox(0.7, 0.8, 0.96, 0.12), toyMaterial('#7fc8ff'));
  cab.position.set(0.75, 0.6, 0);
  const glass = new Mesh(roundedBox(0.06, 0.34, 0.8, 0.03), toyMaterial('#dff6ff'));
  glass.position.set(1.1, 0.8, 0);
  const logo = new Mesh(roundedBox(0.5, 0.5, 0.03, 0.04), toyMaterial('#ffb36b'));
  logo.position.set(-0.3, 0.8, 0.51);
  van.add(cargo, cab, glass, logo);
  for (const x of [-0.6, 0.7])
    for (const z of [-0.5, 0.5]) {
      const w = new Mesh(new CylinderGeometry(0.22, 0.22, 0.14, 16), toyMaterial('#c9d2e3'));
      w.rotation.x = Math.PI / 2;
      w.position.set(x, 0.22, z);
      van.add(w);
    }
  for (const o of van.children) o.castShadow = true;
  const VAN_X = 4.3;
  van.position.set(VAN_X, 0.05, 0.2);
  van.rotation.y = -0.5;
  root.add(van);
  const vanSpring = new Spring(0, 220, 9);
  // a wrong answer: a parcel jumps out of the van's roof, turns over and lands on it like a hat (V3 7.3)
  const jump = crate(0.62, 0.5, '#ffd84d', false);
  jump.visible = false;
  jump.castShadow = true;
  van.add(jump);

  // ── digit parcels and the take-out crate in front
  const keys = new Group();
  keys.position.set(0, 0, 2.2);
  root.add(keys);
  const picks = new Map<number, Pick>();
  const proxies: Mesh[] = [];
  const addPick = (id: number, g: Group, x: number, z: number, r = 0.42) => {
    g.userData.press = true;
    g.position.set(x, 0.05, z);
    const proxy = hitCylinder(r, 0.9, id);
    proxy.position.y = 0.35;
    g.add(proxy);
    proxies.push(proxy);
    keys.add(g);
    picks.set(id, { id, group: g, pulse: 0 });
  };
  const ORDER = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];
  // the parcels' digits take the colour of the box they go into (ones green, tens blue …)
  const digitLabels: NumberLabel[] = [];
  let tintCol = -1;
  ORDER.forEach((d, k) => {
    const g = crate(0.62, 0.42, '#e8b07a', false);
    const label = new NumberLabel(d, { size: 0.47, tint: placeTint(0), placeColors: false });
    label.centreOn(0, 0.21, 0, 0.6);
    digitLabels.push(label);
    g.add(label);
    const row = k < 5 ? 0 : 1;
    addPick(DIGIT_ID + d, g, ((k % 5) - 2) * 0.95, row === 0 ? -0.35 : 0.65);
  });
  {
    const g = new Group();
    const base = new Mesh(roundedBox(0.66, 0.3, 0.66, 0.1), toyMaterial('#ffd6de'));
    base.position.y = 0.15;
    g.add(base);
    for (const r of [Math.PI / 4, -Math.PI / 4]) {
      const bar = new Mesh(roundedBox(0.5, 0.1, 0.12, 0.04), toyMaterial('#ff6f91'));
      bar.position.y = 0.36;
      bar.rotation.y = r;
      g.add(bar);
    }
    addPick(ERASE_ID, g, 2.95, 0.15, 0.45);
  }

  // ── the shelf's columns (built per puzzle)
  const boxes = new Map<number, { g: Group; label: NumberLabel }>();
  const marks = new Map<number, { g: Group; label: NumberLabel }>();
  const frame = new Mesh(new TorusGeometry(0.46, 0.05, 6, 4), toyMaterial('#ffd84d', { rimStrength: 0.8 }));
  frame.rotation.z = Math.PI / 4;
  shelf.add(frame);

  const hitStop = new HitStop();
  const tmp = new Vector3();
  let puzzleRef: ParcelPuzzle | null = null;
  let tall: boolean | null = null;
  let cursorId: number | null = null;
  let glowId: number | null = null;
  let t = 0;
  const colX = (p: ParcelPuzzle, i: number) => ((p.cols - 1) / 2 - i) * COL_W + 0.25;

  const build = (p: ParcelPuzzle) => {
    for (const c of [...content.children]) {
      content.remove(c);
      disposeTree(c);
    }
    for (const id of [...picks.keys()]) {
      if (id >= BOX_ID && id < BOX_ID + 10) picks.delete(id);
      if (id >= MARK_ID && id < MARK_ID + 10) picks.delete(id);
    }
    for (let k = proxies.length - 1; k >= 0; k--) {
      const id = (proxies[k] as Mesh).userData.hit as number;
      if ((id >= BOX_ID && id < BOX_ID + 10) || (id >= MARK_ID && id < MARK_ID + 10)) proxies.splice(k, 1);
    }
    boxes.clear();
    marks.clear();
    const top = digitCount(p.a);
    const low = digitCount(p.b);
    for (let i = 0; i < p.cols; i++) {
      const x = colX(p, i);
      const tint = placeTint(i);
      if (i < top) {
        const l = new NumberLabel(digitAt(p.a, i), { ...BOARD, tint });
        l.position.set(x, ROW_TOP, 0.12);
        content.add(l);
      }
      if (i < low) {
        const l = new NumberLabel(digitAt(p.b, i), { ...BOARD, tint });
        l.position.set(x, ROW_B, 0.12);
        content.add(l);
      }
      // the answer box: a white open crate with walls in the column's place colour (art review: an empty
      // box must read as "fill me" against the shelf), its digit printed in front of it
      const g = new Group();
      g.position.set(x, ROW_ANS, 0.12);
      const c = crate(0.78, 0.22, '#ffffff', true, tint);
      c.rotation.x = Math.PI / 2;
      g.add(c);
      const label = new NumberLabel('', { ...BOARD, size: 0.94, tint });
      label.position.set(0, 0, 0.3);
      g.add(label);
      const proxy = hitCylinder(0.45, 0.6, BOX_ID + i);
      proxy.rotation.x = Math.PI / 2;
      g.add(proxy);
      proxies.push(proxy);
      content.add(g);
      boxes.set(i, { g, label });
      picks.set(BOX_ID + i, { id: BOX_ID + i, group: g, pulse: 0 });
      if (i >= 1) {
        const m = new Group();
        m.position.set(x, ROW_MARK, 0.1);
        const ring = new Mesh(new TorusGeometry(0.24, 0.045, 6, 20), toyMaterial(tint));
        m.add(ring);
        const ml = new NumberLabel(p.op === '+' ? '1' : '-1', { size: 0.34, tint, placeColors: false });
        ml.position.z = 0.08;
        ml.visible = false;
        m.add(ml);
        const mp = hitCylinder(0.32, 0.4, MARK_ID + i);
        mp.rotation.x = Math.PI / 2;
        m.add(mp);
        proxies.push(mp);
        content.add(m);
        marks.set(i, { g: m, label: ml });
        picks.set(MARK_ID + i, { id: MARK_ID + i, group: m, pulse: 0 });
      }
    }
    // the sign in front of the second row and the ribbon line under it
    const sign = new NumberLabel(p.op === '+' ? '+' : '-', { ...BOARD, placeColors: true });
    sign.position.set(colX(p, p.cols - 1) - COL_W, ROW_B, 0.12);
    content.add(sign);
    const line = new Mesh(roundedBox(p.cols * COL_W + 0.9, 0.08, 0.06, 0.03), toyMaterial('#ff8fa3'));
    // under every column and the sign
    line.position.set((colX(p, 0) + colX(p, p.cols - 1)) / 2 - 0.45, ROW_LINE, 0.1);
    content.add(line);
    tall = null;
  };

  const fitView = () => {
    const now = world.camera.aspect < 0.8;
    if (now === tall) return;
    tall = now;
    // big parcels on the wide table: small ones' numbers touched in a low window
    keys.scale.setScalar(now ? 1 : 1.25);
    // the shelf (with its carry circles at the top) and the parcels both fill the screen between the HUD bars
    fitCameraToPoints(
      world,
      [
        ...boxPoints({ x: -2.7, y: 0, z: -3.3 }, { x: 2.7, y: 3.9, z: -0.4 }),
        ...boxPoints({ x: -2.5, y: 0, z: 1.6 }, { x: now ? 3.4 : 5.2, y: 0.8, z: now ? 3.2 : 3.45 }),
      ],
      now ? 40 : 34,
      now ? { top: 0.2, bottom: 0.14, side: 0.02 } : { top: 0.24, bottom: 0.13, side: 0.04 },
    );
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
      if (prev && prev.puzzle === p) {
        if (prev.boxes !== state.boxes) {
          audio.play('pizza.box', { pitch: 1.1 });
          const changed = state.boxes.findIndex((d, i) => d !== prev.boxes[i]);
          const pk = picks.get(BOX_ID + changed);
          if (pk) pk.pulse = 1;
          const d = state.boxes[changed];
          const dk = d !== null && d !== undefined ? picks.get(DIGIT_ID + d) : picks.get(ERASE_ID);
          if (dk) dk.pulse = 1;
        }
        if (prev.marks !== state.marks) audio.play('pop', { pitch: 1.3 });
        if (prev.cursor !== state.cursor && prev.boxes === state.boxes) audio.play('ui.tap');
      }
      boxes.forEach((b, i) => {
        const d = state.boxes[i];
        b.label.set(d === null || d === undefined ? '' : d);
      });
      marks.forEach((m, i) => {
        m.label.visible = !!state.marks[i];
      });
      if (tintCol !== state.cursor) {
        tintCol = state.cursor;
        for (const l of digitLabels) l.setTint(placeTint(state.cursor));
      }
      const cur = boxes.get(state.cursor);
      frame.visible = state.phase === 'play' && !!cur;
      if (cur) {
        frame.position.set(cur.g.position.x, ROW_ANS + (ctx.reducedMotion ? 0 : Math.sin(t * 5) * 0.04), 0.2);
      }

      if (prev && prev.phase === 'play' && state.phase !== 'play') {
        van.getWorldPosition(tmp).setY(tmp.y + 1.4);
        if (state.phase === 'sent') {
          audio.play('train.toot', { delay: 0.2 });
          audio.play('tada', { delay: 0.1 });
          celebrate(world, tmp, state.core.streak, !!state.core.asked?.question.tags.includes('SIX_SEVEN'));
        } else {
          audio.play('wrong.boing');
          hitStop.trigger(50);
          vanSpring.impulse(5);
        }
      }
      // the van drives off right on a delivery and comes back with the next puzzle
      let drive = 0;
      if (state.phase === 'sent' && !ctx.reducedMotion) {
        const e = (SENT_TICKS - state.phaseLeft) / 60;
        drive = e > 0.5 ? (e - 0.5) ** 2 * 6 : 0;
      }
      van.position.x = VAN_X + drive;
      const vs = squashScale(vanSpring.update(vdt) * 0.1);
      van.scale.set(vs.x, vs.y, vs.z);
      const oops = state.phase === 'oops' ? (OOPS_TICKS - state.phaseLeft) / 60 : -1;
      van.rotation.z =
        oops >= 0 && !ctx.reducedMotion ? Math.sin(t * 26) * 0.09 * Math.max(0.2, 1 - oops) : 0;
      jump.visible = oops >= 0.08;
      if (jump.visible) {
        const k = Math.min(1, (oops - 0.08) / 0.6);
        const arc = ctx.reducedMotion ? 0 : Math.sin(k * Math.PI) * 1.5;
        jump.position.set(-0.3 + k * 0.85, 1.35 + arc - k * 0.1, 0);
        jump.rotation.set(0, 0, ctx.reducedMotion ? 0.2 : k * (Math.PI * 2 + 0.2));
      }

      for (const [id, k] of picks) {
        k.pulse = Math.max(0, k.pulse - dt * 4);
        const glow = glowId === id ? 1 + Math.abs(Math.sin(t * 4)) * 0.12 : 1;
        k.group.scale.setScalar((cursorId === id ? 1.1 : 1) * glow * (1 - k.pulse * 0.12));
        if (glow > 1 && Math.floor(t * 6) % 4 === 0) {
          k.group.getWorldPosition(tmp);
          world.particles.emit('sparkle', tmp.setY(tmp.y + 0.5), 2);
        }
      }
    },
    pointer(ptr: PointerInfo, state, emit) {
      if (ptr.type !== 'down' || state.phase !== 'play') return;
      const id = hitId(proxies, ptr.raycaster);
      const a = id === null ? null : actionFor(id);
      if (a) emit(a);
    },
    screenPos(_s, id) {
      const k = picks.get(id);
      if (!k) return null;
      k.group.getWorldPosition(tmp);
      tmp.y += 0.4;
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
