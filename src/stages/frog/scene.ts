/**
 * 🐸 개구리 징검다리 diorama (D64): an oval pond with a row of numbered lily pads (a number line), the frog
 * on the start pad, a glowing ring round the target pad, and the jump cards on the near bank. The frog hops
 * pad by pad (counting, a rising "pop" each time); a wrong card lands it on another pad with a splash and it
 * paddles back. Long lines (two-digit numbers) show the tens as big pads, so the frog hops by tens then ones.
 */
import {
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  Plane,
  RingGeometry,
  TorusGeometry,
  Vector3,
} from 'three/webgpu';
import { goldenFrog } from '../../domain/combo';
import { HitStop, Spring, squashScale } from '../../engine/fx/juice';
import { roundedBox } from '../../engine/geo/shapes';
import { frog as frogModel } from '../../engine/life/critters';
import { NumberLabel } from '../../engine/numbers/number-label';
import { toyMaterial } from '../../engine/tsl/materials';
import type { RenderWorld } from '../../engine/world';
import { audio } from '../../infra/audio/audio';
import type { PointerInfo } from '../../scenes/common/controller';
import { disposeTree, hitCylinder, hitId, mapDiorama, stageCamera } from '../_shared/diorama';
import { celebrate } from '../_shared/fx';
import { juiceKit } from '../_shared/juice-kit';
import type { StageCtx, StageScene } from '../_shared/module';
import { startStageMap } from '../_shared/stagemap';
import { dressFrog, FROG_LOOKS, FROG_MOODS, FROG_WEATHER } from './maps';
import { createPond, WATER_Y } from './pond';
import {
  type FrogAction,
  type FrogPuzzle,
  type FrogState,
  frogCardText,
  HOP_TICKS,
  landing,
  OOPS_TICKS,
  PART_TICKS,
  padValues,
  playable,
} from './rules';

/** Card colours (with the number on each card, colour is never the only cue). */
const CARD_COLORS = ['#ff9fc5', '#ffd23f', '#b9a6f2', '#ffb27a', '#8fdcc4'];
const LINE_Z = -0.5;
/** Top of a lily pad on calm water. */
const PAD_Y = WATER_Y + 0.06;
const CARD_Z = 4.3;
interface PadView {
  value: number;
  pad: Mesh;
  label: NumberLabel;
  pulse: number;
  /** Radius at scale 1, and how high the water lifts it right now. */
  r: number;
  y: number;
}

interface CardView {
  id: number;
  value: number;
  group: Group;
  label: NumberLabel;
  proxy: Mesh;
  /** Its place in the row on a wide screen. */
  x: number;
}

export function createFrogScene(world: RenderWorld, ctx: StageCtx): StageScene<FrogState, FrogAction> {
  const root = new Group();
  root.name = 'stage-frog';
  world.scene.add(root);
  const CAM_H = 8.6;
  const CAM_D = 12.6;
  stageCamera(world, CAM_D, CAM_H, 40, 0.6);
  const env = startStageMap(world, root, ctx, FROG_MOODS, { radius: 7.4, seed: 'frog' });
  const look = FROG_LOOKS[env.map] as (typeof FROG_LOOKS)[number];
  root.add(mapDiorama(look.shape, look.ground, 7.4, undefined, 'sea')); // in the rainbow island's sea (D67)
  const afloat = dressFrog(env.map, root, env.life);

  // the pond: an oval of living water with a sandy bank, long enough for the number line (D97)
  const pond = createPond(
    root,
    look,
    FROG_WEATHER[env.map] ?? 'calm',
    LINE_Z,
    ctx.reducedMotion,
    world.governor.tier !== 'low',
  );
  pond.drift(afloat);

  const green = frogModel(1);
  // five right jumps in a row (a fixed rule, never luck — D65): the frog turns golden and wears a crown
  const gold = frogModel(1, '#ffc93a');
  const crown = new Group();
  for (let k = 0; k < 5; k++) {
    const spike = new Mesh(new ConeGeometry(0.035, 0.1, 6), toyMaterial('#ffe066'));
    spike.position.set(
      Math.cos((k / 5) * Math.PI * 2) * 0.07,
      0.42,
      0.05 + Math.sin((k / 5) * Math.PI * 2) * 0.07,
    );
    crown.add(spike);
  }
  const band = new Mesh(new TorusGeometry(0.075, 0.02, 6, 16).rotateX(Math.PI / 2), toyMaterial('#ff6fa8'));
  band.position.set(0, 0.38, 0.05);
  crown.add(band);
  gold.add(crown);
  gold.visible = false;
  const frog = new Group();
  frog.add(green, gold);
  root.add(frog);
  // a funny miss: the frog plops in and paddles back in a striped swim ring
  const swimRing = new Group();
  for (let k = 0; k < 8; k++) {
    const seg = new Mesh(
      new TorusGeometry(0.42, 0.13, 8, 6, Math.PI / 4 + 0.02).rotateX(Math.PI / 2),
      toyMaterial(k % 2 ? '#ffffff' : '#ff6f61'),
    );
    seg.rotation.y = (k * Math.PI) / 4;
    swimRing.add(seg);
  }
  swimRing.visible = false;
  root.add(swimRing);
  let wasGolden = false;
  const spring = new Spring(0, 260, 12);
  const hitStop = new HitStop();
  // the splash comes when the frog lands, not when the card is played: the camera wobble is timed here
  const juice = juiceKit(ctx, world.camera, { auto: false });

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
  /** The pad the frog weighs down (−1 = in the air or the water). */
  let frogOn = -1;
  const surface = new Plane(new Vector3(0, 1, 0), -WATER_Y);
  const touch = new Vector3();
  const touched = new Vector3();
  const tmp = new Vector3();

  const build = (p: FrogPuzzle) => {
    // release the old pads and cards (each child; the groups themselves stay in the scene)
    for (const c of [...lineG.children, ...cardsG.children]) disposeTree(c);
    cards.clear();
    proxies.length = 0;
    pads = padValues(p).map((value) => {
      const ten = value % 10 === 0;
      const pad = pond.leaf(ten ? '#4fbf5a' : look.pad);
      lineG.add(pad);
      const label = new NumberLabel(value, { size: ten ? 0.5 : 0.44, placeColors: true });
      lineG.add(label);
      return { value, pad, label, pulse: 0, r: ten ? 0.62 : 0.52, y: 0 };
    });
    pond.setPads(pads.length);
    p.cards.forEach((c, i) => {
      const g = new Group();
      const tile = new Mesh(
        roundedBox(1.25, 0.26, 1.12, 0.12),
        toyMaterial(CARD_COLORS[c.color] ?? '#ffd23f'),
      );
      tile.castShadow = true;
      tile.position.y = 0.13;
      const sole = new Mesh(roundedBox(1.05, 0.04, 0.92, 0.04), toyMaterial('#fffaf0'));
      sole.position.y = 0.28;
      g.add(tile, sole);
      // just the number (D67): the sentence above already says + or −, a sign on the card only confused
      const label = new NumberLabel(frogCardText(c.value), { size: 0.5, placeColors: true });
      label.centreOn(0, 0.26, 0, 0.4);
      g.add(label);
      const proxy = hitCylinder(0.72, 1.4, c.id);
      proxy.position.y = 0.5;
      g.add(proxy);
      proxies.push(proxy);
      const n = p.cards.length;
      g.position.set((i - (n - 1) / 2) * 1.6, 0.05, CARD_Z);
      cardsG.add(g);
      cards.set(c.id, { id: c.id, value: c.value, group: g, label, proxy, x: g.position.x });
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
      world.camera.lookAt(0, 0, 0.8); // the back row clear of the sum card (V3 7.1)
    } else {
      world.camera.position.set(0, CAM_H, CAM_D);
      world.camera.lookAt(0, 0.6, 0);
    }
  };
  /**
   * Where the pads go right now (D65): one straight line when it fits with big numbers; on narrow screens the
   * line wraps into rows that all read left→right like a number chart (수 배열표, D67 — the snake's
   * right→left rows were confusing), so every number stays large enough to read and tap.
   */
  const layout = () => {
    const cam = world.camera;
    const dist = Math.hypot(cam.position.z - LINE_Z, cam.position.y);
    const halfW = (Math.tan(((cam.fov / 2) * Math.PI) / 180) / Math.max(0.3, cam.zoom)) * dist * cam.aspect;
    const avail = Math.min(5.85, halfW * (cam.aspect < 0.8 ? 0.66 : 0.9) - 0.45) * 2;
    const n = Math.max(1, pads.length);
    const maxPerRow = Math.max(3, Math.floor(avail / (cam.aspect < 0.8 ? 1.45 : 1.25)) + 1);
    const rows = Math.min(cam.aspect < 0.8 ? 4 : 3, Math.ceil(n / maxPerRow));
    const perRow = Math.ceil(n / rows);
    const gap = Math.min(2.1, avail / Math.max(1, perRow - 1));
    return { gap, perRow, rows };
  };
  type Layout = ReturnType<typeof layout>;
  // rows far enough apart that the back row's numbers never sit on the front row's (D69: 1.35 merged them)
  // four rows only on a phone: 16 pads in three rows of six ran into one long number there (V3 7.3)
  const rowGap = (L: Layout) => (L.rows >= 4 ? 1.45 : L.rows === 3 ? 1.6 : 2.15);
  const padAt = (i: number, L: Layout, out: Vector3) => {
    const r = Math.floor(i / L.perRow);
    const c = i % L.perRow;
    const inRow = Math.min(L.perRow, pads.length - r * L.perRow);
    // the last row is centred under the others when it is shorter
    const off = r === L.rows - 1 && L.rows > 1 ? ((L.perRow - inRow) * L.gap) / 2 : 0;
    const x = (c - (L.perRow - 1) / 2) * L.gap + off;
    return out.set(x, PAD_Y, LINE_Z + (r - (L.rows - 1) / 2) * rowGap(L));
  };
  const pa = new Vector3();
  const pb = new Vector3();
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
      juice.step(state, prev, dt);
      const vdt = hitStop.filter(dt);
      t += vdt;
      const p = state.puzzle;
      if (p !== puzzleRef) {
        puzzleRef = p;
        if (p) build(p);
      }
      if (!p) return;
      fitCamera();
      const L = layout();
      const gap = L.gap;
      // short lines get bigger pads and numbers; crowded ones shrink a little so neighbours never overlap
      // …and rows close together: the number at the frog's feet landed on the row in front (V3 7.1)
      const fit = Math.min(1.35, gap / 1.2, L.rows > 1 ? rowGap(L) / 1.36 : 2);
      // the pad the frog sits on shows its number in front of the frog, so the frog never hides it (D67)
      const sitting = state.phase === 'play' ? padIndex(state.at) : -1;
      pond.step(vdt);
      pads.forEach((v, i) => {
        padAt(i, L, pa);
        v.pulse = Math.max(0, v.pulse - dt * 2.5);
        // it floats: the water carries it (D97), and dips where the frog sits
        pond.place(i, pa.x, pa.z, v.r * fit, i === frogOn ? 0.035 : 0);
        v.y = pond.ride(i, v.pad);
        if (!pond.live && !ctx.reducedMotion) v.pad.position.y += Math.sin(t * 1.6 + i * 0.7) * 0.02;
        v.pad.scale.setScalar(v.r * fit * (1 + v.pulse * 0.12));
        pa.x = v.pad.position.x;
        pa.z = v.pad.position.z;
        // (D69, D93) at the front edge of the pad, low: high over its head it landed on the row behind, further
        // out on the row in front. In the back row of two nothing is behind, and the row in front is close: there
        // it goes over the head (V3 7.1; three rows reach up to the sum card, so not there)
        if (i === sitting && L.rows === 2 && i < L.perRow)
          v.label.centreOn(pa.x, PAD_Y + 1.12 * fit + v.y + v.pulse * 0.25, pa.z, 0.4);
        else if (i === sitting)
          v.label.centreOn(pa.x, PAD_Y + 0.1 + v.y + v.pulse * 0.25, pa.z + 0.5 * fit, 0.5);
        // landed: the number it jumped to rises over its head (it used to sit on the answer, V3 7.3)
        else if (i === frogOn && landed && !(L.rows > 2 && i < L.perRow))
          v.label.centreOn(pa.x, PAD_Y + 1.2 * fit + v.y + v.pulse * 0.25, pa.z, 0.5);
        // …in the back row of three the sum card is right above: there it slips out in front (V3.1 1.4)
        else if (i === frogOn && landed)
          v.label.centreOn(pa.x, PAD_Y + 0.1 + v.y + v.pulse * 0.25, pa.z + 0.5 * fit, 0.5);
        else {
          // right behind the frog its head stood in front of the number (v4.1): there the number stands up a
          // little and comes out in front of the frog
          const ahead = frog.position.z - pa.z;
          const near = Math.max(0, 1 - Math.abs(frog.position.x - pa.x) / (1.25 * fit));
          const behind = ahead > 0.6 && ahead < rowGap(L) * 1.4 ? Math.min(1, near * 2.5) : 0;
          v.label.centreOn(
            pa.x,
            PAD_Y + 0.05 + v.y + v.pulse * 0.25 + behind * 0.3 * fit,
            pa.z,
            0.4 + behind * (ahead + 0.4),
          );
        }
        // out in front of the frog it is nearer to the camera, but must not look bigger than its neighbours
        const nearer = 1 - Math.max(0, v.label.out - 0.5) / world.camera.position.distanceTo(pa);
        v.label.scale.setScalar(Math.max(0.9, fit) * nearer * (1 + v.pulse * 0.35));
      });
      const ti = padIndex(p.target);
      target.position.copy(padAt(ti, L, pa));
      const goal = pads[ti];
      if (goal) {
        target.position.copy(goal.pad.position).setY(PAD_Y + goal.y);
        target.quaternion.copy(goal.pad.quaternion);
      }
      target.scale.setScalar(fit);
      // the flag stands between two numbers of the row behind, never in front of one (V3 7.1)
      const row = Math.floor(ti / L.perRow);
      if (row > 0) {
        // the middle between two neighbours behind, nearest to the pad — seen from the camera, so nearer things
        // stand further out
        const away = (x: Vector3) => x.sub(world.camera.position).dot(world.camera.getWorldDirection(tmp));
        padAt((row - 1) * L.perRow, L, pa);
        const first = pa.x;
        const near = away(pb.copy(target.position).setY(PAD_Y + 0.86 * fit)) / away(pa.setY(PAD_Y + 0.05));
        const k = Math.max(
          0,
          Math.min(L.perRow - 2, Math.round((target.position.x / near - first) / gap - 0.5)),
        );
        flag.position.x = ((first + (k + 0.5) * gap) * near - target.position.x) / fit;
      } else flag.position.x = 0.52;
      pole.position.x = flag.position.x - 0.18;
      target.scale.multiplyScalar(ctx.reducedMotion ? 1 : 1 + Math.sin(t * 3) * 0.06);

      // the frog: on its pad, or hopping along the route of the card it jumped with
      padAt(padIndex(state.at), L, pa);
      const startX = pa.x;
      const startZ = pa.z;
      let fx = startX;
      let fz = startZ;
      let fy = PAD_Y + 0.02;
      let under = padIndex(state.at);
      let face = 0;
      const jumped = state.jumped === null ? null : p.cards.find((c) => c.id === state.jumped);
      if ((state.phase === 'hop' || state.phase === 'part' || state.phase === 'oops') && jumped) {
        const total = state.phase === 'hop' ? HOP_TICKS : state.phase === 'part' ? PART_TICKS : OOPS_TICKS;
        const e = (total - state.phaseLeft) / 60;
        const to = landing({ ...p, start: state.at }, jumped.value);
        const path = route(state.at, to);
        const hops = Math.max(1, path.length - 1);
        const per = Math.min(0.34, 1.6 / hops);
        const k = Math.min(hops, e / per);
        const i = Math.min(hops - 1, Math.floor(k));
        const frac = k >= hops ? 1 : k - i;
        padAt(path[i] ?? 0, L, pa);
        padAt(path[i + 1] ?? path[i] ?? 0, L, pb);
        const ax = pa.x;
        const bx = pb.x;
        const bz = pb.z;
        fx = ax + (bx - ax) * frac;
        fz = pa.z + (bz - pa.z) * frac;
        fy += Math.sin(Math.PI * frac) * (ctx.reducedMotion ? 0.25 : 0.7) * (k >= hops ? 0 : 1);
        face = bx > ax ? 1 : bx < ax ? -1 : 0;
        // count each pad as the frog lands on it
        const count = Math.floor(k);
        under = path[Math.min(hops, Math.round(k))] ?? -1;
        if (count === 0 && lastHop < 0) {
          lastHop = 0;
          pond.land(path[0] ?? 0, pa.x, pa.z, 0, 0.6); // the push-off
        }
        if (count > lastHop && count > 0) {
          lastHop = count;
          const pad = pads[path[count] ?? -1];
          if (pad) {
            pad.pulse = 1;
            pond.land(path[count] ?? 0, pad.pad.position.x, pad.pad.position.z, Math.sign(bx - ax));
            tmp.set(pad.pad.position.x, WATER_Y + 0.1, pad.pad.position.z + 0.4);
            world.particles.emit('droplet', tmp, 5);
          }
          audio.play('pop', { pitch: 0.9 + Math.min(count, 12) * 0.06 });
          spring.impulse(4);
        }
        if (k >= hops && !landed) {
          landed = true;
          tmp.set(bx, PAD_Y + 0.3, bz);
          if (state.phase === 'hop') {
            audio.play('correct.big');
            world.particles.emit('sparkle', tmp, 30);
            celebrate(world, tmp, state.core.streak, !!state.core.asked?.question.tags.includes('SIX_SEVEN'));
          } else if (state.phase === 'part') {
            // half a way: a small sparkle, no fanfare yet
            audio.play('correct');
            world.particles.emit('sparkle', tmp, 12);
          } else {
            audio.play('splash');
            audio.play('slide', { delay: 0.1 });
            audio.play('wrong.boing', { delay: 0.55 });
            world.particles.emit('droplet', tmp, 40);
            pond.splash(bx, bz, 0.8, 3.2);
            hitStop.trigger(60);
            juice.wobble();
          }
        }
        // a wrong pad: after a moment the frog paddles back to the start (low in the water)
        const back = e - hops * per - 0.8;
        if (state.phase === 'oops' && back > 0) {
          const span = Math.max(0.3, total / 60 - hops * per - 1.0);
          const b = Math.min(1, back / span);
          fx = bx + (startX - bx) * b;
          fz = bz + (startZ - bz) * b;
          fy = WATER_Y - Math.sin(Math.PI * b) * 0.08;
          under = -1;
          if (b < 0.97) pond.stir(fx, fz, 22 * dt, 0.34); // a wake behind the swimmer
          face = startX > bx ? 1 : -1;
          swimRing.visible = b < 0.97;
        }
        // golden frog: a rainbow trail of confetti behind every hop
        if (gold.visible && !ctx.reducedMotion && k < hops && Math.floor(t * 30) % 2 === 0) {
          tmp.set(fx, fy + 0.4, fz);
          world.particles.emit('confetti', tmp, 2);
        }
      } else if (state.phase === 'done') {
        // the round is over: the frog stays on the answer, its number in sight (it used to jump back onto the
        // first pad and sit on that one's number, V3.1 1.4)
        padAt(padIndex(p.target), L, pa);
        fx = pa.x;
        fz = pa.z;
        under = padIndex(p.target);
        landed = true;
        swimRing.visible = false;
      } else {
        lastHop = -1;
        landed = false;
        swimRing.visible = false;
        if (!ctx.reducedMotion) fy += Math.abs(Math.sin(t * 2.2)) * 0.04;
      }
      const golden = goldenFrog(state.core.streak);
      if (golden !== wasGolden) {
        wasGolden = golden;
        gold.visible = golden;
        green.visible = !golden;
        if (golden) {
          audio.play('gold');
          tmp.set(fx, fy + 0.6, fz);
          world.particles.emit('sparkle', tmp, 40);
          spring.impulse(8);
        }
      }
      frogOn = under;
      fy += pads[under]?.y ?? 0;
      swimRing.position.set(fx, WATER_Y + 0.16, fz);
      const s = squashScale(spring.update(vdt) * 0.12);
      frog.position.set(fx, fy, fz);
      const fs = 2.2 * Math.min(1.2, Math.max(0.85, fit));
      frog.scale.set(fs * s.x, fs * s.y, fs * s.z);
      frog.rotation.y = face === 0 ? 0 : face * 0.9;

      const shown = new Set(playable(state).map((c) => c.id));
      for (const [id, c] of cards) {
        const used = state.jumped === id;
        c.group.visible = shown.has(id) || used;
        const lift = cursorId === id ? 0.18 + Math.sin(t * 6) * 0.05 : used ? 0.3 : 0;
        const glow = glowId === id ? 1 + Math.abs(Math.sin(t * 4)) * 0.12 : 1;
        c.group.position.y = 0.05 + lift;
        // five cards on a phone stand closer and a little smaller
        const k = tall ? Math.min(1, 3.7 / cards.size) : 1;
        c.group.position.x = c.x * k;
        c.group.scale.setScalar((cursorId === id ? 1.08 : 1) * glow * k);
        if (glow > 1 && Math.floor(t * 6) % 4 === 0) {
          c.group.getWorldPosition(tmp);
          world.particles.emit('sparkle', tmp.setY(tmp.y + 0.6), 2);
        }
      }
      if (prev && prev.puzzle !== p) audio.play('splash', { pitch: 1.4 });
    },
    pointer(p: PointerInfo, state, emit) {
      if (p.type !== 'up' && p.raycaster.ray.intersectPlane(surface, touch)) {
        // the hand trails through the water
        const gone = touch.distanceTo(touched);
        if (p.type === 'down' || gone > 0.14) {
          if (p.type === 'down') pond.stir(touch.x, touch.z, 5.5, 0.4);
          else pond.stir(touch.x, touch.z, 1.8);
          touched.copy(touch);
        }
      }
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
      pond.dispose();
      disposeTree(root);
    },
  };
}
