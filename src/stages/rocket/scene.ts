/**
 * 🚀 로켓 착륙 diorama (D76): a tower with a height scale; the landing pad is a ring sticking out of the tower
 * at the pad's height, the rocket hangs above it at its own height. A big lever stands beside it with three
 * numbered stops, further down = a bigger number: pull it to a stop and let go (V3.1 2.3; a click on the stop's
 * number does it too, let go above the first stop and it only springs back). The right stop brings the rocket
 * down the scale one mark at a time ("통, 통 …") onto the ring; a wrong one stops it in mid-air beside a little
 * height sign (it may sink right through the ring), then it floats back up. The rocket never moves before the
 * lever is let go: the number is worked out, not matched by eye.
 */

import { ConeGeometry, CylinderGeometry, Group, Mesh, MeshBasicNodeMaterial, Vector3 } from 'three/webgpu';
import { ball, ring, roundedBox } from '../../engine/geo/shapes';
import { badgeWidth, NumberLabel } from '../../engine/numbers/number-label';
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
import { DRAG_NDC, handKit } from '../_shared/drag';
import { celebrate } from '../_shared/fx';
import { juiceKit } from '../_shared/juice-kit';
import type { StageCtx, StageScene } from '../_shared/module';
import { startStageMap } from '../_shared/stagemap';
import { dressRocket, ROCKET_LOOKS, ROCKET_MOODS } from './maps';
import {
  HOVER_TICKS,
  LAND_TICKS,
  PART_TICKS,
  playable,
  type RocketAction,
  type RocketPuzzle,
  type RocketState,
} from './rules';

const TOWER_X = -1.2;
const ROCKET_X = 0.6;
const SCALE_X = -2.3;
const BOTTOM = 0.35;
const TOP = 5.0;
/** `screenPos` id of the lever's handle (where the tutorial hand takes hold). */
export const LEVER = 901;
const LEVER_X = 3.0;
const LEVER_Z = 0.9;
const LEVER_TOP = 4.75;
/** Heights of the stops, the smallest number first (the shortest pull). */
const STOPS = [3.6, 2.2, 0.8];
/** …and with a second way on the lever, four of them (their plates a little smaller). */
const STOPS_FOUR = [3.98, 2.86, 1.74, 0.62];
/** The handle clicks into a stop from this near. */
const STOP_REACH = 0.62;
const REACH_FOUR = 0.46;
/** Boards on a lever with four stops are this much smaller. */
const FOUR = 0.82;
const CARD_COLORS = ['#ff9fc5', '#ffd23f', '#7fe0c0', '#b9a6f2'];

function rocketModel(body: string, fin: string) {
  const g = new Group();
  const hull = new Mesh(new CylinderGeometry(0.34, 0.38, 1.1, 20), toyMaterial(body));
  hull.position.y = 0.75;
  const nose = new Mesh(new ConeGeometry(0.34, 0.55, 20), toyMaterial(fin));
  nose.position.y = 1.57;
  const window = new Mesh(ball(0.14, 12), toyMaterial('#7fc8ff', { rimStrength: 0.6 }));
  window.position.set(0, 0.95, 0.32);
  g.add(hull, nose, window);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    const f = new Mesh(roundedBox(0.08, 0.45, 0.4, 0.03), toyMaterial(fin));
    f.position.set(Math.cos(a) * 0.4, 0.35, Math.sin(a) * 0.4);
    f.rotation.y = -a;
    g.add(f);
  }
  for (const c of g.children) c.castShadow = true;
  const flame = new Mesh(new ConeGeometry(0.22, 0.6, 14), new MeshBasicNodeMaterial({ color: '#ffb33c' }));
  flame.rotation.x = Math.PI;
  flame.position.y = -0.05;
  g.add(flame);
  return { g, flame };
}

/** A stop of the lever: a number plate at the slot's side. */
function stopModel(color: string, value: number) {
  const g = new Group();
  // the board is a frame round the number, however long that is: its colour tells the stops apart
  const wide = Math.max(1.5, badgeWidth(String(value).length, 0.6) * 1.27 + 0.4);
  const board = new Mesh(roundedBox(wide, 1.24, 0.16, 0.14), toyMaterial(color));
  board.castShadow = true;
  g.add(board);
  const label = new NumberLabel(value, { size: 0.6, placeColors: true });
  label.centreOn(0, 0, 0, 0.3);
  g.add(label);
  return { g, label, wide };
}

/** The red knob's right side, with room for it to swell: a board never comes under it. */
const CLEAR_OF_KNOB = 0.78;

interface CardView {
  id: number;
  value: number;
  g: Group;
  label: NumberLabel;
  home: Vector3;
}

export function createRocketScene(world: RenderWorld, ctx: StageCtx): StageScene<RocketState, RocketAction> {
  const root = new Group();
  root.name = 'stage-rocket';
  world.scene.add(root);
  stageCamera(world, 12, 6, 40, 2);
  const env = startStageMap(world, root, ctx, ROCKET_MOODS, { radius: 7.2, seed: 'rocket' });
  const look = ROCKET_LOOKS[env.map] as (typeof ROCKET_LOOKS)[number];
  root.add(mapDiorama(look.shape, look.ground, 7.2, undefined, 'sea'));
  dressRocket(env.map, root, env.life);

  // the tower and its height scale
  const tower = new Mesh(roundedBox(0.95, TOP + 0.4, 0.95, 0.34), toyMaterial(look.tower));
  tower.position.set(TOWER_X, (TOP + 0.4) / 2, 0);
  tower.castShadow = true;
  const ruler = new Mesh(roundedBox(0.16, TOP - BOTTOM + 0.3, 0.16, 0.05), toyMaterial('#fffaf0'));
  ruler.position.set(SCALE_X, (TOP + BOTTOM) / 2, 0);
  root.add(tower, ruler);
  const ticks = new Group();
  root.add(ticks);
  // the landing ring and its arm
  const pad = new Group();
  const padRing = new Mesh(ring(0.85, 0.13), toyMaterial(look.pad, { rimStrength: 0.5 }));
  padRing.rotation.x = Math.PI / 2;
  padRing.position.x = ROCKET_X - TOWER_X;
  const arm = new Mesh(roundedBox(ROCKET_X - TOWER_X - 0.5, 0.12, 0.3, 0.04), toyMaterial(look.tower));
  arm.position.x = (ROCKET_X - TOWER_X - 0.5) / 2 + 0.1;
  pad.add(padRing, arm);
  pad.position.x = TOWER_X;
  root.add(pad);
  const fromLabel = new NumberLabel('', { size: 0.72, placeColors: true });
  const padLabel = new NumberLabel('', { size: 0.72, placeColors: true });
  const atLabel = new NumberLabel('', { size: 0.55, placeColors: true });
  root.add(fromLabel, padLabel, atLabel);
  const rocket = rocketModel(look.body, look.fin);
  rocket.g.scale.setScalar(1.45);
  root.add(rocket.g);
  const deck = new Group();
  root.add(deck);

  // the lever: a tall panel with a slot, a round red handle in it
  const panel = new Mesh(roundedBox(0.9, LEVER_TOP + 0.75, 0.3, 0.14), toyMaterial(look.tower));
  panel.position.set(LEVER_X, (LEVER_TOP + 0.75) / 2, LEVER_Z - 0.2);
  panel.castShadow = true;
  const slot = new Mesh(roundedBox(0.2, LEVER_TOP - 0.45, 0.06, 0.03), toyMaterial('#8ea6cf'));
  slot.position.set(LEVER_X, (LEVER_TOP + 0.65) / 2, LEVER_Z - 0.04);
  root.add(panel, slot);
  const handle = new Group();
  const stem = new Mesh(new CylinderGeometry(0.1, 0.1, 0.5, 12), toyMaterial('#e6e9f5'));
  stem.rotation.x = Math.PI / 2;
  stem.position.z = 0.2;
  const knob = new Mesh(ball(0.42, 20), toyMaterial('#f0433f', { rimStrength: 0.5 }));
  knob.position.z = 0.55;
  knob.castShadow = true;
  const grip = hitCylinder(0.62, 1.2, LEVER);
  grip.position.z = 0.5;
  handle.add(stem, knob, grip);
  handle.position.set(LEVER_X, LEVER_TOP, LEVER_Z);
  root.add(handle);

  const cards = new Map<number, CardView>();
  const proxies: Mesh[] = [grip];
  const face = new Vector3(0, 0, 1);
  const facePoint = new Vector3();
  const hand = handKit({
    proxies,
    // straight up and down in front of the panel
    plane: () => ({ normal: face, point: root.localToWorld(facePoint.set(LEVER_X, 0, LEVER_Z + 0.5)) }),
    onGrab: (id) => audio.play(id === LEVER ? 'pop' : 'whoosh'),
  });
  /** The stop the handle is in, or null above the first one. */
  const stopAt = (y: number): CardView | null => {
    let best: CardView | null = null;
    for (const c of cards.values())
      if (
        c.g.visible &&
        Math.abs(c.home.y - y) <= (cards.size > 3 ? REACH_FOUR : STOP_REACH) &&
        (!best || Math.abs(c.home.y - y) < Math.abs(best.home.y - y))
      )
        best = c;
    return best;
  };
  const pulledTo = () =>
    Math.max(cards.size > 3 ? 0.62 : 0.8, Math.min(LEVER_TOP, root.worldToLocal(tmp.copy(hand.at)).y));
  let inStop: number | null = null;
  let puzzleRef: RocketPuzzle | null = null;
  let cursorId: number | null = null;
  let glowId: number | null = null;
  let t = 0;
  let lastPhase = 'play';
  let lastMark = -1;
  /** It has come to rest: the cheer plays once (it used to play on every frame, v4.0). */
  let rested = false;
  let boost = 1;
  let fitKey = '';
  const tmp = new Vector3();
  let yOf = (v: number) => BOTTOM + v;
  /** Width of the widest board now. */
  let widest = 1.5;
  /** A little bigger on a tall screen. */
  let boards = 1;

  const build = (p: RocketPuzzle) => {
    for (const c of [...deck.children, ...ticks.children]) disposeTree(c);
    cards.clear();
    proxies.length = 1; // the handle stays
    // the scale shows the part that matters: from a little under the pad up to the rocket (73 → 70 would
    // otherwise squeeze both heights into one spot at the top of a 0..73 scale)
    const drop = p.from - p.pad;
    const lo = Math.max(0, p.pad - Math.max(2, Math.ceil(drop * 0.5)));
    const span = Math.max(1, p.from - lo);
    yOf = (v: number) => BOTTOM + ((TOP - BOTTOM) * Math.max(-0.3, v - lo)) / span;
    // marks: one per unit for short scales, one per ten (longer) otherwise
    const every = span <= 20 ? 1 : 10;
    const first = every === 1 ? lo : Math.ceil(lo / 10) * 10;
    for (let v = first; v <= p.from; v += every) {
      const big = v % 10 === 0 || every === 1;
      const m = new Mesh(roundedBox(big ? 0.42 : 0.26, 0.05, 0.08, 0.02), toyMaterial('#ffffff'));
      m.position.set(SCALE_X + 0.2, yOf(v), 0.06);
      ticks.add(m);
    }
    pad.position.y = yOf(p.pad);
    fromLabel.set(p.from);
    fromLabel.position.set(SCALE_X - 0.65, yOf(p.from), 0.2);
    padLabel.set(p.pad);
    padLabel.position.set(SCALE_X - 0.65, yOf(p.pad), 0.2);
    const order = [...p.cards].sort((x, y) => x.value - y.value);
    // all boards as far out as the widest one needs: they stand in one column
    const digits = Math.max(...order.map((c) => String(c.value).length));
    widest = Math.max(1.5, badgeWidth(digits, 0.6) * 1.27 + 0.4) * (order.length > 3 ? FOUR : 1);
    order.forEach((c, i) => {
      const m = stopModel(CARD_COLORS[i % CARD_COLORS.length] as string, c.value);
      const y = (order.length > 3 ? STOPS_FOUR : STOPS)[i] as number;
      const home = new Vector3(LEVER_X + CLEAR_OF_KNOB + widest / 2, y, LEVER_Z);
      m.g.position.copy(home);
      const proxy = hitCylinder(0.75, order.length > 3 ? 1.05 : 1.15, c.id);
      m.g.add(proxy);
      proxies.push(proxy);
      deck.add(m.g);
      cards.set(c.id, { id: c.id, value: c.value, g: m.g, label: m.label, home });
    });
    applyBoost();
  };

  const applyBoost = () => {
    for (const l of [fromLabel, padLabel, atLabel]) l.scale.setScalar(boost);
    for (const c of cards.values()) c.label.scale.setScalar(1.27);
  };
  const fitView = () => {
    const tall = world.camera.aspect < 0.8;
    // the heights beside the tower and the boards beside the lever: as much room as their numbers are long
    const left = 0.65 + (badgeWidth(String(puzzleRef?.from ?? 0).length, 0.72) / 2) * (tall ? 1.45 : 1.15);
    boards = tall && cards.size < 4 ? 1.12 : 1;
    const right = CLEAR_OF_KNOB + widest * (1 + boards) * 0.5 + 0.2;
    const key = `${world.camera.aspect.toFixed(3)}|${world.camera.zoom.toFixed(3)}|${left}|${right}`;
    if (key === fitKey) return;
    fitKey = key;
    boost = tall ? 1.45 : 1.15;
    applyBoost();
    fitCameraToPoints(
      world,
      [
        ...boxPoints({ x: SCALE_X - left, y: 0, z: -0.6 }, { x: ROCKET_X + 1.4, y: TOP + 3, z: 0.6 }),
        ...boxPoints(
          { x: LEVER_X - 0.6, y: 0, z: LEVER_Z },
          { x: LEVER_X + right, y: LEVER_TOP + 0.5, z: LEVER_Z + 0.6 },
        ),
      ],
      tall ? 18 : 18,
      tall ? { top: 0.19, bottom: 0.07, side: 0.03 } : { top: 0.19, bottom: 0.07, side: 0.04 },
    );
  };

  const juice = juiceKit(ctx, world.camera, { squash: [rocket.g] });

  return {
    sync(state, prev, dt) {
      env.update(dt);
      // V2 R6: a tiny hit-stop + camera nudge on right / wrong answers
      t += juice.step(state, prev, dt);
      const p = state.puzzle;
      if (p !== puzzleRef) {
        puzzleRef = p;
        hand.cancel(); // solved by key while the mouse still held it: letting go now must not count
        if (p) build(p);
        lastMark = -1;
      }
      fitView();
      if (!p) return;
      const phase = state.phase;
      const total = phase === 'land' ? LAND_TICKS : phase === 'part' ? PART_TICKS : HOVER_TICKS;
      const e =
        phase === 'land' || phase === 'part' || phase === 'hover' ? (total - state.phaseLeft) / 60 : 0;
      const card = state.picked === null ? undefined : cards.get(state.picked);
      if (phase !== lastPhase) {
        if (phase === 'hover') audio.play('wrong.boing', { delay: 1.0 });
        // its own engine sound as it sets off down the scale (V2 R6)
        if (phase === 'land' || phase === 'part' || phase === 'hover') audio.play('rocket.thrust');
        lastPhase = phase;
        rested = false;
      }
      // the rocket's height in numbers: sink mark by mark (a "통" per mark), then rest or float back
      let h = state.at;
      let burning = false;
      if (card) {
        const goal = state.at - card.value;
        const marks = Math.abs(state.at - goal);
        const dur = Math.min(1.5, 0.1 * marks + 0.3);
        const f = Math.min(1, e / dur);
        const steps = marks <= 20 && !ctx.reducedMotion ? Math.floor(f * marks + 1e-6) : f * marks;
        h = state.at - steps;
        burning = f < 1;
        const mark = Math.floor(steps);
        if (marks <= 20 && mark !== lastMark && f < 1 && mark > 0) {
          audio.play('pop', { pitch: 0.8 + (1 - mark / Math.max(1, marks)) * 0.6 });
        }
        lastMark = mark;
        if (phase === 'part' && f >= 1 && !rested) {
          // half a way: a small sparkle, no fanfare yet
          rested = true;
          audio.play('correct');
          world.particles.emit('sparkle', tmp.set(ROCKET_X, yOf(goal) + 0.6, 0), 12);
        }
        if (phase === 'land' && f >= 1 && !rested) {
          rested = true;
          audio.play('rocket.land');
          audio.play('tada', { delay: 0.3 });
          tmp.set(ROCKET_X, yOf(goal) + 0.6, 0);
          celebrate(world, tmp, state.core.streak, false);
          world.particles.emit('dust', tmp.setY(yOf(goal)), 20);
        }
        if (phase === 'hover' && e > 1.3) h = goal + Math.min(1, (e - 1.3) / 0.7) * (state.at - goal);
      }
      const y = yOf(h);
      const hoverBob = ctx.reducedMotion || burning ? 0 : Math.sin(t * 2) * 0.05;
      rocket.g.position.set(ROCKET_X, y + hoverBob, 0);
      // the wrong height: it has no ring to stand on and wriggles about like a caught fish (V3 7.3)
      const lostFor = phase === 'hover' ? Math.max(0, Math.min(1, (e - 0.9) * 4)) : 0;
      rocket.g.rotation.z =
        ctx.reducedMotion || phase !== 'hover'
          ? 0
          : Math.sin(e * 16) * 0.38 * lostFor * Math.max(0, 1.6 - e * 0.55);
      rocket.flame.visible = burning || phase === 'play';
      rocket.flame.scale.set(1, (burning ? 1.2 : 0.5) + Math.sin(t * 30) * 0.15, 1);
      // the height it hangs at, wrong or half-way (there it stays in sight for the second stop)
      const hang = card ? state.at - card.value : state.at;
      atLabel.visible = (!!card && phase !== 'land') || (state.used.length > 0 && phase === 'play');
      if (atLabel.visible) {
        atLabel.set(hang);
        atLabel.position.set(ROCKET_X + 1.0, yOf(hang) + 0.6, 0.3);
      }

      // the handle: in the hand, in the stop that was let go (or the keys chose), or back up at its rest
      const aim =
        hand.held === LEVER && hand.moved
          ? (stopAt(pulledTo())?.home.y ?? pulledTo())
          : card && !(phase === 'hover' && e > 1.3)
            ? card.home.y
            : phase === 'play' && cursorId !== null
              ? (cards.get(cursorId)?.home.y ?? LEVER_TOP)
              : LEVER_TOP;
      handle.position.y += (aim - handle.position.y) * (ctx.reducedMotion ? 1 : Math.min(1, dt * 16));
      knob.scale.setScalar(
        hand.held === LEVER ? 1.12 : phase === 'play' && !ctx.reducedMotion ? 1 + Math.sin(t * 3) * 0.04 : 1,
      );
      const now = aim < LEVER_TOP ? (stopAt(aim)?.id ?? null) : null;
      if (now !== inStop) {
        inStop = now;
        if (now !== null && phase === 'play') audio.play('ui.tap'); // it clicks into the stop
      }

      const shown = new Set(playable(state).map((c) => c.id));
      const plate = cards.size > 3 ? FOUR : 1;
      for (const [id, c] of cards) {
        c.g.visible = shown.has(id) || id === state.picked;
        const mine = id === state.picked;
        const on = mine || inStop === id;
        const glow = glowId === id && phase === 'play' ? 1 + Math.abs(Math.sin(t * 4)) * 0.1 : 1;
        c.g.position.x += (c.home.x + (on ? 0.12 : 0) - c.g.position.x) * Math.min(1, dt * 12);
        c.g.scale.setScalar((on ? 1.12 : 1) * glow * plate * boards);
        if (glow > 1 && Math.floor(t * 6) % 4 === 0) {
          c.label.getWorldPosition(tmp);
          world.particles.emit('sparkle', tmp, 2);
        }
      }
    },
    pointer(info: PointerInfo, state, emit) {
      const up = hand.pointer(info, state.phase === 'play');
      if (!up) return;
      // a stop's number is a plain button; the handle counts where it is let go (nowhere: it springs back)
      const id = up.id !== LEVER ? up.id : up.travel >= DRAG_NDC ? stopAt(pulledTo())?.id : undefined;
      if (id !== undefined) emit({ t: 'card', id });
    },
    holding: () => hand.held === LEVER,
    screenPos(_s, id) {
      const c = cards.get(id);
      if (id === LEVER) knob.getWorldPosition(tmp);
      else if (c) c.label.getWorldPosition(tmp);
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
