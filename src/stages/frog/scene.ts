/**
 * 🐸 개구리 징검다리 diorama (D64): an oval pond with a row of numbered lily pads (a number line), the frog
 * on the start pad, a glowing ring round the target pad, and the jump cards on the near bank. The frog hops
 * pad by pad (counting, a rising "pop" each time); a wrong card lands it on another pad with a splash and it
 * paddles back. Long lines (two-digit numbers) show the tens as big pads, so the frog hops by tens then ones.
 */
import { CylinderGeometry, Group, Mesh, RingGeometry, Vector3 } from 'three/webgpu';
import { HitStop, Spring, squashScale } from '../../engine/fx/juice';
import { disc, roundedBox } from '../../engine/geo/shapes';
import { frog as frogModel } from '../../engine/life/critters';
import { NumberLabel } from '../../engine/numbers/number-label';
import { sandMaterial, toyMaterial } from '../../engine/tsl/materials';
import type { RenderWorld } from '../../engine/world';
import { audio } from '../../infra/audio/audio';
import type { PointerInfo } from '../../scenes/common/controller';
import { disposeTree, hitCylinder, hitId, mapDiorama, stageCamera } from '../_shared/diorama';
import { celebrate } from '../_shared/fx';
import type { StageCtx, StageScene } from '../_shared/module';
import { startStageMap } from '../_shared/stagemap';
import { dressFrog, FROG_LOOKS, FROG_MOODS } from './maps';
import {
  type FrogAction,
  type FrogPuzzle,
  type FrogState,
  HOP_TICKS,
  landing,
  OOPS_TICKS,
  padValues,
} from './rules';

/** Card colours (with the number and sign on each card, colour is never the only cue). */
const CARD_COLORS = ['#ff9fc5', '#ffd23f', '#b9a6f2', '#ffb27a'];
const LINE_Z = -0.5;
const PAD_Y = 0.24;
const CARD_Z = 4.3;
interface PadView {
  value: number;
  pad: Mesh;
  label: NumberLabel;
  pulse: number;
}

interface CardView {
  id: number;
  value: number;
  group: Group;
  label: NumberLabel;
  proxy: Mesh;
}

export function createFrogScene(world: RenderWorld, ctx: StageCtx): StageScene<FrogState, FrogAction> {
  const root = new Group();
  root.name = 'stage-frog';
  world.scene.add(root);
  const CAM_H = 8.6;
  const CAM_D = 12.6;
  stageCamera(world, CAM_D, CAM_H, 40, 0.6);
  const env = startStageMap(world, root, ctx, FROG_MOODS);
  const look = FROG_LOOKS[env.map] as (typeof FROG_LOOKS)[number];
  root.add(mapDiorama(look.shape, look.ground, 7.4));
  dressFrog(env.map, root, env.life);

  // the pond: an oval of water with a sandy rim, long enough for the number line
  const rim = new Mesh(disc(4.9, 0.1, 64), sandMaterial(look.bank));
  rim.scale.set(1.5, 1, 0.78);
  rim.position.set(0, 0.06, LINE_Z);
  rim.receiveShadow = true;
  root.add(rim);
  const pond = new Mesh(
    disc(4.6, 0.06, 64),
    toyMaterial(look.water[1], { roughness: 0.08, finish: 'satin' }),
  );
  pond.scale.set(1.5, 1, 0.74);
  pond.position.set(0, 0.14, LINE_Z);
  pond.receiveShadow = true;
  root.add(pond);

  const frog = frogModel(2.2);
  root.add(frog);
  const spring = new Spring(0, 260, 12);
  const hitStop = new HitStop();

  // target marker: a pink ring round the pad + a little flag
  const target = new Group();
  const ringMesh = new Mesh(new RingGeometry(0.42, 0.56, 32).rotateX(-Math.PI / 2), toyMaterial('#ff6fa8'));
  ringMesh.position.y = 0.04;
  const pole = new Mesh(new CylinderGeometry(0.025, 0.025, 1, 6), toyMaterial('#fff6e0'));
  pole.position.set(0.34, 0.5, -0.2);
  const flag = new Mesh(roundedBox(0.36, 0.24, 0.04, 0.02), toyMaterial('#ff6fa8'));
  flag.position.set(0.52, 0.86, -0.2);
  target.add(ringMesh, pole, flag);
  root.add(target);

  const lineG = new Group();
  root.add(lineG);
  const cardsG = new Group();
  root.add(cardsG);
  let pads: PadView[] = [];
  const cards = new Map<number, CardView>();
  const proxies: Mesh[] = [];
  let puzzleRef: FrogPuzzle | null = null;
  let cursorId: number | null = null;
  let glowId: number | null = null;
  let t = 0;
  let lastHop = -1;
  let landed = false;
  const tmp = new Vector3();

  const padMat = toyMaterial(look.pad, { finish: 'satin' });
  const bigPadMat = toyMaterial('#4fbf5a', { finish: 'satin' });

  const build = (p: FrogPuzzle) => {
    // release the old pads and cards (each child; the groups themselves stay in the scene)
    for (const c of [...lineG.children, ...cardsG.children]) disposeTree(c);
    cards.clear();
    proxies.length = 0;
    pads = padValues(p).map((value) => {
      const ten = value % 10 === 0;
      const pad = new Mesh(disc(ten ? 0.56 : 0.46, 0.08, 20), ten ? bigPadMat : padMat);
      pad.receiveShadow = true;
      lineG.add(pad);
      const label = new NumberLabel(value, { size: ten ? 0.5 : 0.44, placeColors: value >= 10 });
      lineG.add(label);
      return { value, pad, label, pulse: 0 };
    });
    p.cards.forEach((c, i) => {
      const g = new Group();
      const tile = new Mesh(
        roundedBox(1.25, 0.26, 0.95, 0.12),
        toyMaterial(CARD_COLORS[c.color] ?? '#ffd23f'),
      );
      tile.castShadow = true;
      tile.position.y = 0.13;
      const sole = new Mesh(roundedBox(1.05, 0.04, 0.75, 0.04), toyMaterial('#fffaf0'));
      sole.position.y = 0.28;
      g.add(tile, sole);
      const label = new NumberLabel(`${p.op}${c.value}`, { size: 0.5 });
      label.position.set(0, 0.62, 0.05);
      g.add(label);
      const proxy = hitCylinder(0.72, 1.4, c.id);
      proxy.position.y = 0.5;
      g.add(proxy);
      proxies.push(proxy);
      const n = p.cards.length;
      g.position.set((i - (n - 1) / 2) * 1.6, 0.05, CARD_Z);
      cardsG.add(g);
      cards.set(c.id, { id: c.id, value: c.value, group: g, label, proxy });
    });
    lastHop = -1;
    landed = false;
  };

  /** How wide the number line may be right now (narrow phones squeeze the pads closer). */
  /** Tall phone screens: come closer and look down more, so the whole number line fills the width. */
  let tall: boolean | null = null;
  const fitCamera = () => {
    const now = world.camera.aspect < 0.8;
    if (now === tall) return;
    tall = now;
    if (now) {
      world.camera.position.set(0, 10.4, 6.4);
      world.camera.lookAt(0, 0, 1.5);
    } else {
      world.camera.position.set(0, CAM_H, CAM_D);
      world.camera.lookAt(0, 0.6, 0);
    }
  };
  const spacing = () => {
    const cam = world.camera;
    const dist = Math.hypot(cam.position.z - LINE_Z, cam.position.y);
    const halfW = (Math.tan(((cam.fov / 2) * Math.PI) / 180) / Math.max(0.3, cam.zoom)) * dist * cam.aspect;
    const avail = Math.min(6.2, halfW * 0.86 - 0.5) * 2;
    return Math.min(1.5, avail / Math.max(1, pads.length - 1));
  };
  const padX = (i: number, gap: number) => (i - (pads.length - 1) / 2) * gap;
  const padIndex = (value: number) => pads.findIndex((v) => v.value === value);
  /** Pads the frog lands on going from `from` to `to`, in order (each hop is one pad of the line). */
  const route = (from: number, to: number): number[] => {
    const a = padIndex(from);
    const b = padIndex(to);
    if (a < 0 || b < 0) return [];
    const out: number[] = [];
    const dir = b >= a ? 1 : -1;
    for (let i = a; i !== b + dir; i += dir) out.push(i);
    return out;
  };

  return {
    sync(state, prev, dt) {
      env.update(dt);
      const vdt = hitStop.filter(dt);
      t += vdt;
      const p = state.puzzle;
      if (p !== puzzleRef) {
        puzzleRef = p;
        if (p) build(p);
      }
      if (!p) return;
      fitCamera();
      const gap = spacing();
      pads.forEach((v, i) => {
        const x = padX(i, gap);
        const bob = ctx.reducedMotion ? 0 : Math.sin(t * 1.6 + i * 0.7) * 0.02;
        v.pulse = Math.max(0, v.pulse - dt * 2.5);
        v.pad.position.set(x, PAD_Y + bob, LINE_Z);
        // crowded lines (phones, long jumps) shrink pads and numbers so neighbours never overlap
        const fit = Math.min(1, gap / 1.2);
        v.pad.scale.setScalar(fit * (1 + v.pulse * 0.3));
        v.label.position.set(x, PAD_Y + 0.36 + v.pulse * 0.25, LINE_Z + 0.7);
        v.label.scale.setScalar(Math.max(0.85, fit) * (1 + v.pulse * 0.35));
      });
      const ti = padIndex(p.target);
      target.position.set(padX(ti, gap), PAD_Y, LINE_Z);
      target.scale.setScalar(ctx.reducedMotion ? 1 : 1 + Math.sin(t * 3) * 0.06);

      // the frog: on its pad, or hopping along the route of the card it jumped with
      const startX = padX(padIndex(p.start), gap);
      let fx = startX;
      let fy = PAD_Y + 0.08;
      let face = 0;
      const jumped = state.jumped === null ? null : p.cards.find((c) => c.id === state.jumped);
      if ((state.phase === 'hop' || state.phase === 'oops') && jumped) {
        const total = state.phase === 'hop' ? HOP_TICKS : OOPS_TICKS;
        const e = (total - state.phaseLeft) / 60;
        const to = landing(p, jumped.value);
        const path = route(p.start, to);
        const hops = Math.max(1, path.length - 1);
        const per = Math.min(0.34, 1.6 / hops);
        const k = Math.min(hops, e / per);
        const i = Math.min(hops - 1, Math.floor(k));
        const frac = k >= hops ? 1 : k - i;
        const ax = padX(path[i] ?? 0, gap);
        const bx = padX(path[i + 1] ?? path[i] ?? 0, gap);
        fx = ax + (bx - ax) * frac;
        fy += Math.sin(Math.PI * frac) * (ctx.reducedMotion ? 0.25 : 0.7) * (k >= hops ? 0 : 1);
        face = bx > ax ? 1 : bx < ax ? -1 : 0;
        // count each pad as the frog lands on it
        const count = Math.floor(k);
        if (count > lastHop && count > 0) {
          lastHop = count;
          const pad = pads[path[count] ?? -1];
          if (pad) pad.pulse = 1;
          audio.play('pop', { pitch: 0.9 + Math.min(count, 12) * 0.06 });
          spring.impulse(4);
        }
        if (k >= hops && !landed) {
          landed = true;
          tmp.set(bx, PAD_Y + 0.3, LINE_Z);
          if (state.phase === 'hop') {
            audio.play('correct.big');
            world.particles.emit('sparkle', tmp, 30);
            celebrate(world, tmp, state.core.streak, !!state.core.asked?.question.tags.includes('SIX_SEVEN'));
          } else {
            audio.play('splash');
            audio.play('wrong.boing', { delay: 0.15 });
            world.particles.emit('droplet', tmp, 24);
            hitStop.trigger(60);
          }
        }
        // a wrong pad: after a moment the frog paddles back to the start (low in the water)
        const back = e - hops * per - 0.8;
        if (state.phase === 'oops' && back > 0) {
          const span = Math.max(0.3, total / 60 - hops * per - 1.0);
          const b = Math.min(1, back / span);
          fx = bx + (startX - bx) * b;
          fy = PAD_Y + 0.02 - Math.sin(Math.PI * b) * 0.08;
          face = startX > bx ? 1 : -1;
        }
      } else {
        lastHop = -1;
        landed = false;
        if (!ctx.reducedMotion) fy += Math.abs(Math.sin(t * 2.2)) * 0.04;
      }
      const s = squashScale(spring.update(vdt) * 0.12);
      frog.position.set(fx, fy, LINE_Z);
      frog.scale.set(2.2 * s.x, 2.2 * s.y, 2.2 * s.z);
      frog.rotation.y = face === 0 ? 0 : face * 0.9;

      for (const [id, c] of cards) {
        const used = state.jumped === id;
        const lift = cursorId === id ? 0.18 + Math.sin(t * 6) * 0.05 : used ? 0.3 : 0;
        const glow = glowId === id ? 1 + Math.abs(Math.sin(t * 4)) * 0.12 : 1;
        c.group.position.y = 0.05 + lift;
        c.group.scale.setScalar((cursorId === id ? 1.08 : 1) * glow);
        if (glow > 1 && Math.floor(t * 6) % 4 === 0) {
          c.group.getWorldPosition(tmp);
          world.particles.emit('sparkle', tmp.setY(tmp.y + 0.6), 2);
        }
      }
      if (prev && prev.puzzle !== p) audio.play('splash', { pitch: 1.4 });
    },
    pointer(p: PointerInfo, state, emit) {
      if (p.type !== 'down' || state.phase !== 'play') return;
      const id = hitId(proxies, p.raycaster);
      if (id !== null) emit({ t: 'jump', id });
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
