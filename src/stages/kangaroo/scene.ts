/**
 * 🦘 캥거루 뛰어 세기 diorama (V2 7.4): a number line across the table — a white strip with tick posts on
 * the round numbers (labelled), the start stone, and the goal flag ("?" when the spot is asked, the number
 * when "how far" is asked). The kangaroo (a baby in its pouch) hops along; every hop leaves a dotted arc in
 * its size's colour (1 pink · 10 orange · 100 blue · 1000 lilac — each key also carries its number, P9).
 * Landing on a round number: a star pops. In front, the hop keys: forward keys (green, an arrow nose) and back
 * keys (pink, the arrow the other way). Or pull the kangaroo back like a slingshot and let go (V3.1 2.4): the
 * further, the bigger the hop (1 → 10 → 100), the other way than the pull; before it is let go the hop's arc and
 * its number are already there, and back in its place nothing happens. Right spot: the kangaroo jumps for joy and the baby waves; wrong spot:
 * it looks down at the number under its feet and stays.
 */
import { ConeGeometry, Group, InstancedMesh, Matrix4, Mesh, Vector3 } from 'three/webgpu';
import { HitStop, Spring, squashScale } from '../../engine/fx/juice';
import { ball, roundedBox, softTriangle } from '../../engine/geo/shapes';
import { kangaroo } from '../../engine/life/kangaroo';
import { NumberLabel } from '../../engine/numbers/number-label';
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
  hitCylinder,
  hitId,
  mapDiorama,
  stageCamera,
} from '../_shared/diorama';
import { DRAG_NDC, handKit } from '../_shared/drag';
import { celebrate } from '../_shared/fx';
import { juiceKit } from '../_shared/juice-kit';
import type { StageCtx, StageScene } from '../_shared/module';
import { startStageMap } from '../_shared/stagemap';
import { dressKangaroo, KANGAROO_LOOKS, KANGAROO_MOODS } from './maps';
import {
  type HopPuzzle,
  hopKeys,
  isRound,
  type KangarooAction,
  type KangarooState,
  MAX_TRAIL,
  OOPS_TICKS,
} from './rules';

/** Hop sizes wear their place colour (1 green · 10 blue · 100 purple · 1000 gold), like every digit (V2 art review). */
const SIZE_COLOR: Record<number, string> = {
  1: placeColor(1),
  10: placeColor(10),
  100: placeColor(100),
  1000: placeColor(1000),
};
/** Width of the number line on the table (narrower on a tall phone screen, so it can come closer). */
const WIDE = 8.4;
const NARROW = 5.6;
const LINE_Z = -0.6;
const DOTS = 7;
const HOP_TIME = 0.24;
/** `screenPos` id of the kangaroo itself, and PULL + a hop key's id: where the hand pulls it for that hop. */
export const ROO = 900;
export const PULL = 10_000;
/** How far (world units) the first hop size begins, and how much further each next one. */
const PULL_MIN = 0.35;
const PULL_STEP = 0.62;

/** The hop a pull means: which way (against the pull) and how many sizes up; 0 = too short. Pure (unit-tested). */
export function pullLevel(dx: number, dy: number, sizes: number): number {
  const far = Math.hypot(dx, dy);
  if (far < PULL_MIN) return 0;
  const level = Math.min(sizes, 1 + Math.floor((far - PULL_MIN) / PULL_STEP));
  return dx > 0.05 ? -level : level;
}

interface KeyView {
  id: number;
  group: Group;
  label: NumberLabel;
  pulse: number;
}

/** A tick step that puts 3–8 ticks on the window: 1, 2, 5, 10, 20, 50 … */
function tickStep(span: number): number {
  for (let t = 1; ; t *= 10) for (const m of [1, 2, 5]) if (span / (t * m) <= 8) return t * m;
}

export function createKangarooScene(
  world: RenderWorld,
  ctx: StageCtx,
): StageScene<KangarooState, KangarooAction> {
  const root = new Group();
  root.name = 'stage-kangaroo';
  world.scene.add(root);
  const CAM_H = 8.4;
  const CAM_D = 11;
  stageCamera(world, CAM_D, CAM_H, 40, 0.4);
  const juice = juiceKit(ctx, world.camera);
  const env = startStageMap(world, root, ctx, KANGAROO_MOODS, null, true);
  const look = KANGAROO_LOOKS[env.map] as (typeof KANGAROO_LOOKS)[number];
  root.add(mapDiorama(look.shape, look.ground, 7, undefined, 'cloud'));
  root.add(
    cloudTop(look.shape, look.ground, 7, {
      tier: world.tier,
      seed: `kangaroo:${env.map}`,
      still: ctx.reducedMotion,
      life: env.life,
    }),
  );
  dressKangaroo(env.map, root, env.life);

  // ── the number line
  let W = WIDE;
  const strip = new Mesh(
    roundedBox(WIDE + 1.2, 0.08, 0.5, 0.04),
    toyMaterial(look.line, { finish: 'satin' }),
  );
  strip.position.set(0, 0.08, LINE_Z);
  strip.receiveShadow = true;
  root.add(strip);
  const ticks = new Group();
  root.add(ticks);
  const startStone = new Mesh(roundedBox(0.5, 0.12, 0.5, 0.08), toyMaterial(look.stone));
  startStone.receiveShadow = true;
  root.add(startStone);
  const startLabel = new NumberLabel(0, { size: 0.44, placeColors: true });
  root.add(startLabel);
  // the goal flag
  const flag = new Group();
  const pole = new Mesh(roundedBox(0.06, 1.4, 0.06, 0.02), toyMaterial('#ffffff'));
  pole.position.y = 0.7;
  const cloth = new Mesh(new ConeGeometry(0.28, 0.5, 3), toyMaterial('#ffd84d'));
  cloth.rotation.z = -Math.PI / 2;
  cloth.position.set(0.26, 1.2, 0);
  flag.add(pole, cloth);
  root.add(flag);
  const flagLabel = new NumberLabel('?', { size: 0.48, placeColors: true });
  root.add(flagLabel);

  // ── the hop arcs: one instanced mesh of dots per hop size
  const dotGeo = ball(0.05, 6);
  const arcs = new Map<number, InstancedMesh>();
  for (const size of [1, 10, 100, 1000]) {
    const m = new InstancedMesh(dotGeo, toyMaterial(SIZE_COLOR[size] ?? '#ff8fbf'), MAX_TRAIL * DOTS);
    m.count = 0;
    m.frustumCulled = false;
    root.add(m);
    arcs.set(size, m);
  }
  // the hop a pull means, before it is let go: its dots and a ring where it would land
  const aimDots = new InstancedMesh(ball(0.085, 8), toyMaterial('#ffffff', { rimStrength: 0.6 }), DOTS + 2);
  aimDots.frustumCulled = false;
  aimDots.visible = false;
  root.add(aimDots);
  const aimLabel = new NumberLabel('+1', { size: 0.62, placeColors: false });
  aimLabel.visible = false;
  root.add(aimLabel);
  const hopLabel = new NumberLabel('+1', { size: 0.3, placeColors: false });
  hopLabel.visible = false;
  root.add(hopLabel);

  // ── the kangaroo and the number under its feet
  const SIZE = 1.25;
  const roo = kangaroo(SIZE);
  roo.position.set(0, 0.12, LINE_Z);
  root.add(roo);
  const joey = roo.userData.joey as Group;
  const spotLabel = new NumberLabel(0, { size: 0.52, placeColors: true });
  root.add(spotLabel);
  const rooSpring = new Spring(0, 260, 12);
  // a star that pops over a round number
  const star = new Mesh(ball(0.16, 8), toyMaterial('#ffd84d', { rimStrength: 0.8 }));
  star.visible = false;
  root.add(star);
  let starT = 0;

  // ── the keys
  const panel = new Group();
  panel.position.set(0, 0, 2.2);
  root.add(panel);
  const keyViews = new Map<number, KeyView>();
  const proxies: Mesh[] = [];
  const grip = hitCylinder(0.62, 1.7, ROO);
  grip.userData.press = false; // no squash: the pull stretches it
  root.add(grip);
  const front = new Vector3(0, 0, 1);
  const linePoint = new Vector3();
  const hand = handKit({
    proxies: [grip],
    plane: () => ({ normal: front, point: root.localToWorld(linePoint.set(0, 0, LINE_Z)) }),
    onGrab: () => audio.play('pop', { pitch: 1.3 }),
  });
  /** The hop the hand means now (null: too short, or that key is not there). */
  const pulled = (p: HopPuzzle, spot: number) => {
    const at = root.worldToLocal(tmp.copy(hand.at));
    const dx = at.x - xOf(spot);
    const level = pullLevel(dx, at.y - 0.9, p.sizes.length);
    const step = Math.sign(level) * (p.sizes[p.sizes.length - Math.abs(level)] ?? 0);
    return { dx, dy: at.y - 0.9, key: hopKeys(p).find((k) => k.step === step) ?? null };
  };
  let stretch = 0;
  let aimed: number | null = null;

  const hitStop = new HitStop();
  const m4 = new Matrix4();
  const tmp = new Vector3();
  let puzzleRef: HopPuzzle | null = null;
  let lo = 0;
  let hi = 10;
  let tall: boolean | null = null;
  let cursorId: number | null = null;
  let glowId: number | null = null;
  let t = 0;
  let hopFrom = 0;
  let hopTo = 0;
  let hopT = 1;
  let hopH = 0.6;
  let shownX = 0;
  let trailRef: readonly number[] = [];
  let lastSpot = 0;

  const xOf = (v: number) => ((v - lo) / Math.max(1, hi - lo) - 0.5) * W;
  const clampX = (x: number) => Math.max(-W / 2 - 0.4, Math.min(W / 2 + 0.4, x));

  const layoutLine = (p: HopPuzzle, spot: number) => {
    const a = Math.min(p.start, p.target, spot);
    const b = Math.max(p.start, p.target, spot);
    const span = Math.max(5, b - a);
    const step = tickStep(span);
    const pad = Math.max(span * 0.12, step * 0.5);
    // a short way still shows its neighbours (2 − 1 on a line from 0 to 6), centred on the way
    const mid = (a + b) / 2;
    lo = Math.max(0, Math.min(a, mid - span / 2) - pad);
    hi = Math.max(b, lo + span) + pad;
    for (const c of [...ticks.children]) {
      ticks.remove(c);
      disposeTree(c);
    }
    // only as many numbers as fit side by side, the round ones first: on a phone 8, 10 and 12 ran into one
    // (and 5650, 5700, 5750 too)
    const long = String(Math.round(hi)).length;
    const wide = world.camera.aspect >= 0.8;
    const share = long > 3 ? [0.14, 0.31] : long > 2 ? [0.115, 0.24] : [0.085, 0.135];
    const room = W * (share[wide ? 0 : 1] as number);
    const named = [xOf(p.start)];
    const values: number[] = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) values.push(v);
    for (const v of values.sort((x, y) => Number(isRound(y)) - Number(isRound(x)) || x - y)) {
      const round = isRound(v);
      const post = new Mesh(
        roundedBox(0.05, round ? 0.32 : 0.2, 0.05, 0.02),
        toyMaterial(round ? '#ffd84d' : '#e9edf5'),
      );
      post.position.set(xOf(v), 0.2, LINE_Z - 0.2);
      ticks.add(post);
      if (v === p.start || v === p.target || named.some((x) => Math.abs(x - xOf(v)) < room)) continue;
      named.push(xOf(v));
      const label = new NumberLabel(v, { size: 0.44, placeColors: true });
      // in front of the line like the start number: behind it, the kangaroo standing next door hid it (audit)
      label.position.set(xOf(v), 0.42, LINE_Z + 0.45);
      ticks.add(label);
    }
    startStone.position.set(xOf(p.start), 0.1, LINE_Z);
    startLabel.position.set(xOf(p.start), 0.42, LINE_Z + 0.45);
    flag.position.set(xOf(p.target), 0.1, LINE_Z - 0.15);
    flagLabel.position.set(xOf(p.target), 1.75, LINE_Z - 0.15);
  };

  const drawArcs = (trail: readonly number[]) => {
    const counts = new Map<number, number>();
    for (const m of arcs.values()) m.count = 0;
    for (let i = 1; i < trail.length; i++) {
      const from = trail[i - 1] ?? 0;
      const to = trail[i] ?? 0;
      const size = Math.abs(to - from);
      const m = arcs.get(size);
      if (!m) continue;
      const x0 = clampX(xOf(from));
      const x1 = clampX(xOf(to));
      const h = 0.35 + Math.log10(size) * 0.2;
      let n = counts.get(size) ?? 0;
      for (let k = 1; k <= DOTS; k++) {
        const f = k / (DOTS + 1);
        m4.makeTranslation(x0 + (x1 - x0) * f, 0.2 + Math.sin(f * Math.PI) * h, LINE_Z);
        if (n < MAX_TRAIL * DOTS) m.setMatrixAt(n++, m4);
      }
      counts.set(size, n);
    }
    for (const [size, m] of arcs) {
      m.count = counts.get(size) ?? 0;
      m.instanceMatrix.needsUpdate = true;
    }
  };

  const build = (p: HopPuzzle, s: KangarooState) => {
    for (const k of keyViews.values()) disposeTree(k.group);
    keyViews.clear();
    proxies.length = 0;
    const n = p.sizes.length;
    hopKeys(p).forEach((k, i) => {
      const g = new Group();
      g.userData.press = true;
      const fwd = k.step > 0;
      const color = fwd ? '#8ee6a8' : '#ff9fb8';
      const body = new Mesh(roundedBox(0.9, 0.2, 0.62, 0.1), toyMaterial(color));
      body.position.y = 0.1;
      body.castShadow = true;
      const nose = new Mesh(softTriangle(0.17, 0.16), toyMaterial(color));
      nose.rotation.set(-Math.PI / 2, 0, fwd ? -Math.PI / 2 : Math.PI / 2);
      nose.position.set(fwd ? 0.55 : -0.55, 0.12, 0);
      g.add(body, nose);
      const label = new NumberLabel(`${fwd ? '+' : '-'}${Math.abs(k.step)}`, {
        size: 0.34,
        tint: placeColor(k.step),
        placeColors: false,
      });
      label.centreOn(0, 0.14, 0, 0.35);
      g.add(label);
      const proxy = hitCylinder(0.5, 0.34, k.id); // low: a tall one hid the key behind it (+10 gave −10)
      proxy.position.y = 0.17;
      g.add(proxy);
      proxies.push(proxy);
      const col = i % n;
      g.position.set((col - (n - 1) / 2) * 1.3, 0.05, fwd ? 0.75 : -0.45);
      panel.add(g);
      keyViews.set(k.id, { id: k.id, group: g, label, pulse: 0 });
    });
    startLabel.set(p.start);
    flagLabel.set(p.asksSpot ? '?' : p.target);
    layoutLine(p, s.spot);
    hopT = 1;
    shownX = xOf(s.spot);
    trailRef = [];
    tall = null;
  };

  const fitView = () => {
    const now = world.camera.aspect < 0.8;
    if (now === tall) return;
    tall = now;
    W = now ? NARROW : WIDE;
    strip.scale.x = (W + 1.2) / (WIDE + 1.2);
    panel.position.z = now ? 2.2 : 1.8;
    const four = (puzzleRef?.sizes.length ?? 2) > 3; // four keys side by side on a phone: a little smaller
    // wide screen, four keys: "+1000" lay half under the help card at the lower left (audit at the big numbers)
    panel.position.x = !now && four ? 0.35 : 0;
    panel.scale.setScalar(now ? (four ? 1.14 : 1.3) : four ? 1.26 : 1.4); // big keys: the numbers grow on a small screen, and covered them
    if (puzzleRef) {
      layoutLine(puzzleRef, lastSpot);
      trailRef = [];
      hopT = 1;
    }
    if (now) {
      fitCameraToPoints(
        world,
        [
          ...boxPoints({ x: -W / 2 - 0.4, y: 0, z: LINE_Z - 0.4 }, { x: W / 2 + 0.4, y: 2, z: LINE_Z + 0.5 }),
          ...boxPoints({ x: -2.3, y: 0, z: 1.6 }, { x: 2.3, y: 0.6, z: 3.0 }),
        ],
        44,
        { top: 0.2, bottom: 0.14, side: 0.02 },
      );
    } else {
      // the line is what to read: it fills the width, close up (it lay small in a wide empty meadow, V3 7.3)
      fitCameraToPoints(
        world,
        [
          ...boxPoints(
            { x: -W / 2 - 0.6, y: 0, z: LINE_Z - 0.4 },
            { x: W / 2 + 0.6, y: 2.4, z: LINE_Z + 0.5 },
          ),
          ...boxPoints({ x: -2.3, y: 0, z: 0.8 }, { x: 2.3, y: 0.6, z: 3.0 }),
        ],
        36,
        { top: 0.235, bottom: 0.15, side: 0.04 },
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
        hand.cancel(); // solved by key while the mouse still held it: letting go now must not count
        if (p) build(p, state);
      }
      if (!p) return;
      lastSpot = state.spot;
      fitView();
      // the kangaroo went off the shown part of the line: widen the window (ticks and arcs follow)
      if (state.spot < lo || state.spot > hi) {
        layoutLine(p, state.spot);
        trailRef = [];
        shownX = clampX(xOf(prev?.spot ?? state.spot));
      }
      if (state.trail !== trailRef) {
        trailRef = state.trail;
        drawArcs(state.trail);
      }
      // a new hop: from where it is drawn now to the new spot
      if (prev && prev.puzzle === p && prev.spot !== state.spot) {
        const size = Math.abs(state.spot - prev.spot);
        hopFrom = shownX;
        hopTo = xOf(state.spot);
        hopT = 0;
        hopH = 0.5 + Math.log10(Math.max(1, size)) * 0.25;
        audio.play('pop', { pitch: 0.8 + Math.min(0.8, Math.log10(Math.max(1, size)) * 0.2) });
        rooSpring.impulse(4);
        const id = hopKeys(p).find((k) => k.step === state.spot - prev.spot)?.id;
        const kv = id !== undefined ? keyViews.get(id) : undefined;
        if (kv) kv.pulse = 1;
        hopLabel.setTint(placeColor(size)); // the colour of its key
        hopLabel.set(`${state.spot > prev.spot ? '+' : '-'}${size}`);
        hopLabel.visible = true;
        hopLabel.position.set((clampX(hopFrom) + clampX(hopTo)) / 2, 1.25 + hopH * 0.5, LINE_Z); // over the tick numbers
        if (isRound(state.spot)) {
          star.visible = true;
          starT = 0;
          star.position.set(clampX(hopTo), 1.9, LINE_Z);
          audio.play('star', { delay: 0.12 });
          star.getWorldPosition(tmp);
          world.particles.emit('sparkle', tmp, 10);
        }
      }
      hopT = Math.min(1, hopT + vdt / HOP_TIME);
      const e = ctx.reducedMotion ? 1 : hopT;
      shownX = clampX(hopFrom + (hopTo - hopFrom) * e);
      if (hopT >= 1) shownX = clampX(xOf(state.spot));
      const lift = ctx.reducedMotion ? 0 : Math.sin(e * Math.PI) * hopH;

      if (prev && prev.phase === 'play' && state.phase !== 'play') {
        roo.getWorldPosition(tmp).setY(tmp.y + 1.4);
        if (state.phase === 'land') {
          audio.play('tada');
          celebrate(world, tmp, state.core.streak, !!state.core.asked?.question.tags.includes('SIX_SEVEN'));
          rooSpring.impulse(8);
        } else {
          audio.play('wrong.boing');
          hitStop.trigger(50);
          rooSpring.impulse(3);
        }
      }
      // joy jumps on the right spot, a look down at the number on a wrong one
      let joy = 0;
      // there: the kangaroo's own number says it, and the flag's "?" would only stand behind it
      flagLabel.visible = state.phase !== 'land' && state.phase !== 'done';
      // the kangaroo stands right by the flag: its number and the flag's never share one spot
      const near = Math.abs(shownX - flag.position.x) < W * 0.15;
      flagLabel.position.y += ((near ? 2.55 : 1.75) - flagLabel.position.y) * (1 - Math.exp(-dt * 10));
      if (state.phase === 'land' && !ctx.reducedMotion) joy = Math.abs(Math.sin(t * 9)) * 0.45;
      // pulled back like a slingshot: it leans after the hand, and the hop it would make is drawn ahead
      const pull = hand.held !== null && hand.moved && state.phase === 'play' ? pulled(p, state.spot) : null;
      const key = pull?.key ?? null;
      const far = pull ? Math.min(1, Math.hypot(pull.dx, pull.dy) / 2) : 0;
      stretch += (far - stretch) * Math.min(1, dt * 18);
      const leanX = pull && !ctx.reducedMotion ? Math.max(-0.7, Math.min(0.7, pull.dx * 0.35)) : 0;
      aimDots.visible = aimLabel.visible = key !== null;
      if (key) {
        const x0 = clampX(xOf(state.spot));
        const x1 = clampX(xOf(Math.max(0, state.spot + key.step)));
        const h = 0.75 + Math.log10(Math.abs(key.step)) * 0.25;
        for (let k = 0; k < DOTS + 2; k++) {
          const f = (k + 1) / (DOTS + 2);
          m4.makeTranslation(x0 + (x1 - x0) * f, 0.2 + Math.sin(f * Math.PI) * h, LINE_Z + 0.15);
          aimDots.setMatrixAt(k, m4);
        }
        aimDots.instanceMatrix.needsUpdate = true;
        aimDots.material = toyMaterial(SIZE_COLOR[Math.abs(key.step)] ?? '#ffffff', { rimStrength: 0.6 });
        aimLabel.setTint(placeColor(key.step));
        aimLabel.set(`${key.step > 0 ? '+' : '-'}${Math.abs(key.step)}`);
        // over its head, on the side it will hop to
        aimLabel.position.set(shownX + Math.sign(key.step) * 1.2, 2.45, LINE_Z + 0.2);
      }
      if ((key?.step ?? null) !== aimed) {
        aimed = key?.step ?? null;
        if (key) audio.play('ui.tap', { pitch: 0.8 + Math.log10(Math.abs(key.step)) * 0.25 });
      }
      grip.position.set(shownX, 0.95, LINE_Z);
      roo.position.set(shownX + leanX, 0.12 + lift + joy, LINE_Z);
      roo.rotation.x = state.phase === 'oops' ? 0.35 : 0;
      roo.rotation.z = leanX * 0.5;
      roo.rotation.y = key ? (key.step > 0 ? 0.9 : -0.9) : hopT < 1 ? (hopTo > hopFrom ? 0.9 : -0.9) : 0;
      const ks = squashScale(rooSpring.update(vdt) * 0.12);
      roo.scale.set(SIZE * ks.x * (1 + stretch * 0.12), SIZE * ks.y * (1 - stretch * 0.08), SIZE * ks.z);
      joey.position.y = 0.42 + (ctx.reducedMotion ? 0 : Math.abs(Math.sin(t * 2.4)) * 0.04 + joy * 0.1);
      // a wrong spot: the baby shoots out of the pouch to look round for the flag, spinning (V3 7.3)
      const peek =
        state.phase === 'oops' && !ctx.reducedMotion
          ? Math.sin(Math.PI * Math.min(1, (OOPS_TICKS - state.phaseLeft) / OOPS_TICKS))
          : 0;
      joey.position.y += peek * 0.75;
      joey.position.z = 0.24 + peek * 0.25;
      joey.rotation.y = peek > 0 ? Math.sin(t * 7) * 0.9 : 0;
      joey.scale.setScalar(1 + peek * 0.35);
      spotLabel.set(state.spot);
      // standing on the start stone: one number is enough (the one over its head)
      startLabel.visible = Math.abs(shownX - xOf(p.start)) > 0.5;
      spotLabel.position.set(shownX, 1.85 + lift + joy, LINE_Z + 0.1);
      if (star.visible) {
        starT += vdt;
        star.position.y = 1.9 + starT * 1.2;
        star.scale.setScalar(Math.max(0.01, 1 - starT));
        if (starT > 1) star.visible = false;
      }
      if (hopLabel.visible && hopT >= 1 && Math.floor(t * 2) % 8 === 7) hopLabel.visible = false;

      for (const [id, k] of keyViews) {
        k.pulse = Math.max(0, k.pulse - dt * 4);
        const glow = glowId === id ? 1 + Math.abs(Math.sin(t * 4)) * 0.12 : 1;
        k.group.scale.setScalar((cursorId === id ? 1.1 : 1) * glow * (1 - k.pulse * 0.12));
        if (glow > 1 && Math.floor(t * 6) % 4 === 0) {
          k.group.getWorldPosition(tmp);
          world.particles.emit('sparkle', tmp.setY(tmp.y + 0.6), 2);
        }
      }
    },
    pointer(ptr: PointerInfo, state, emit) {
      const up = hand.pointer(ptr, state.phase === 'play');
      const p = state.puzzle;
      if (up && p && up.travel >= DRAG_NDC) {
        const key = pulled(p, state.spot).key;
        if (key) emit({ t: 'hop', id: key.id });
      }
      if (ptr.type !== 'down' || state.phase !== 'play' || hand.held !== null) return;
      const id = hitId(proxies, ptr.raycaster);
      if (id !== null) emit({ t: 'hop', id });
    },
    holding: () => hand.held !== null,
    screenPos(_s, id) {
      const k = keyViews.get(id >= PULL ? id - PULL : id);
      if (id === ROO) grip.getWorldPosition(tmp);
      else if (!k || !puzzleRef) return null;
      else if (id >= PULL) {
        // back and a little down, as far as this hop's size needs
        const step = hopKeys(puzzleRef).find((h) => h.id === id - PULL)?.step ?? 1;
        const far = PULL_MIN + PULL_STEP * (Math.round(Math.log10(Math.abs(step))) + 0.5);
        grip.getWorldPosition(tmp);
        tmp.x -= Math.sign(step) * far * 0.8;
        tmp.y -= far * 0.6;
      } else k.label.getWorldPosition(tmp);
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
