/**
 * 🚀 로켓 착륙 diorama (D76): a tower with a height scale; the landing pad is a ring sticking out of the tower
 * at the pad's height, the rocket hangs above it at its own height. Three number cards lean in front. The
 * right card brings the rocket down the scale one mark at a time ("통, 통 …") onto the ring; a wrong one stops
 * it in mid-air beside a little height sign (it may sink right through the ring), then it floats back up.
 */

import { ConeGeometry, CylinderGeometry, Group, Mesh, MeshBasicNodeMaterial, Vector3 } from 'three/webgpu';
import { ball, ring, roundedBox } from '../../engine/geo/shapes';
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
import { dressRocket, ROCKET_LOOKS, ROCKET_MOODS } from './maps';
import { HOVER_TICKS, LAND_TICKS, type RocketAction, type RocketPuzzle, type RocketState } from './rules';

const TOWER_X = -1.2;
const ROCKET_X = 0.6;
const SCALE_X = -2.3;
const BOTTOM = 0.35;
const TOP = 5.0;
const CARD_Z = 2.7;
const CARD_COLORS = ['#ff9fc5', '#ffd23f', '#7fe0c0'];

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

function cardModel(color: string, value: number) {
  const g = new Group();
  const board = new Mesh(roundedBox(1.45, 1.4, 0.14, 0.12), toyMaterial(color));
  board.position.y = 0.75;
  board.rotation.x = -0.35;
  board.castShadow = true;
  g.add(board);
  const label = new NumberLabel(value, { size: 0.6, placeColors: true });
  label.centreOn(0, 0.75, 0, 0.4);
  g.add(label);
  return { g, label };
}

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
  const tower = new Mesh(roundedBox(0.95, TOP + 0.4, 0.95, 0.14), toyMaterial(look.tower));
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

  const cards = new Map<number, CardView>();
  const proxies: Mesh[] = [];
  let puzzleRef: RocketPuzzle | null = null;
  let cursorId: number | null = null;
  let glowId: number | null = null;
  let t = 0;
  let lastPhase = 'play';
  let lastMark = -1;
  let boost = 1;
  let fitKey = '';
  const tmp = new Vector3();
  let yOf = (v: number) => BOTTOM + v;

  const build = (p: RocketPuzzle) => {
    for (const c of [...deck.children, ...ticks.children]) disposeTree(c);
    cards.clear();
    proxies.length = 0;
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
    const n = p.cards.length;
    p.cards.forEach((c, i) => {
      const m = cardModel(CARD_COLORS[i % CARD_COLORS.length] as string, c.value);
      const home = new Vector3((i - (n - 1) / 2) * 2.0, 0, CARD_Z);
      m.g.position.copy(home);
      const proxy = hitCylinder(0.65, 1.6, c.id);
      proxy.position.y = 0.75;
      m.g.add(proxy);
      proxies.push(proxy);
      deck.add(m.g);
      cards.set(c.id, { id: c.id, value: c.value, g: m.g, label: m.label, home });
    });
    applyBoost();
  };

  const applyBoost = () => {
    for (const l of [fromLabel, padLabel, atLabel]) l.scale.setScalar(boost);
    for (const c of cards.values()) c.label.scale.setScalar(boost * 1.1);
  };
  const fitView = () => {
    const key = `${world.camera.aspect.toFixed(3)}|${world.camera.zoom.toFixed(3)}`;
    if (key === fitKey) return;
    fitKey = key;
    const tall = world.camera.aspect < 0.8;
    boost = tall ? 1.45 : 1.15;
    applyBoost();
    fitCameraToPoints(
      world,
      [
        ...boxPoints({ x: SCALE_X - 1.1, y: 0, z: -0.6 }, { x: ROCKET_X + 1.4, y: TOP + 2.5, z: 0.6 }),
        ...boxPoints({ x: -3.0, y: 0, z: CARD_Z - 0.4 }, { x: 3.0, y: 1.6, z: CARD_Z + 0.5 }),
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
      fitView();
      const p = state.puzzle;
      if (p !== puzzleRef) {
        puzzleRef = p;
        if (p) build(p);
        lastMark = -1;
      }
      if (!p) return;
      const phase = state.phase;
      const total = phase === 'land' ? LAND_TICKS : HOVER_TICKS;
      const e = phase === 'land' || phase === 'hover' ? (total - state.phaseLeft) / 60 : 0;
      const card = state.picked === null ? undefined : cards.get(state.picked);
      if (phase !== lastPhase) {
        if (phase === 'hover') audio.play('wrong.boing', { delay: 1.0 });
        // its own engine sound as it sets off down the scale (V2 R6)
        if (phase === 'land' || phase === 'hover') audio.play('rocket.thrust');
        lastPhase = phase;
      }
      // the rocket's height in numbers: sink mark by mark (a "통" per mark), then rest or float back
      let h = p.from;
      let burning = false;
      if (card) {
        const goal = p.from - card.value;
        const marks = Math.abs(p.from - goal);
        const dur = Math.min(1.5, 0.1 * marks + 0.3);
        const f = Math.min(1, e / dur);
        const steps = marks <= 20 && !ctx.reducedMotion ? Math.floor(f * marks + 1e-6) : f * marks;
        h = p.from - steps;
        burning = f < 1;
        const mark = Math.floor(steps);
        if (marks <= 20 && mark !== lastMark && f < 1 && mark > 0) {
          audio.play('pop', { pitch: 0.8 + (1 - mark / Math.max(1, marks)) * 0.6 });
        }
        lastMark = mark;
        if (phase === 'land' && f >= 1 && lastMark !== 9999) {
          lastMark = 9999;
          audio.play('rocket.land');
          audio.play('tada', { delay: 0.3 });
          tmp.set(ROCKET_X, yOf(goal) + 0.6, 0);
          celebrate(world, tmp, state.core.streak, false);
          world.particles.emit('dust', tmp.setY(yOf(goal)), 20);
        }
        if (phase === 'hover' && e > 1.3) h = goal + Math.min(1, (e - 1.3) / 0.7) * (p.from - goal);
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
      atLabel.visible = phase === 'hover' && !!card;
      if (card) {
        atLabel.set(p.from - card.value);
        atLabel.position.set(ROCKET_X + 1.0, yOf(p.from - card.value) + 0.6, 0.3);
      }

      for (const [id, c] of cards) {
        const mine = id === state.picked;
        const lift = cursorId === id ? 0.18 : 0;
        c.g.position.set(c.home.x, c.home.y + lift + (mine && phase !== 'play' ? 0.25 : 0), c.home.z);
        const glow = glowId === id && phase === 'play' ? 1 + Math.abs(Math.sin(t * 4)) * 0.1 : 1;
        c.g.scale.setScalar((cursorId === id ? 1.06 : 1) * glow);
        if (glow > 1 && Math.floor(t * 6) % 4 === 0) {
          c.label.getWorldPosition(tmp);
          world.particles.emit('sparkle', tmp, 2);
        }
      }
    },
    pointer(info: PointerInfo, state, emit) {
      if (info.type !== 'down' || state.phase !== 'play') return;
      const id = hitId(proxies, info.raycaster);
      if (id !== null) {
        audio.play('whoosh');
        emit({ t: 'card', id });
      }
    },
    screenPos(_s, id) {
      const c = cards.get(id);
      if (!c) return null;
      c.label.getWorldPosition(tmp);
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
