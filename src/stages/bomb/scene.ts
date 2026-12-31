/** ① 폭탄 해체반 diorama: workbench, toy bomb with N, striped/dotted wires; defuse → gift box (signature). */

import { color, float, fract, mix, step, uv } from 'three/tsl';
import {
  AdditiveBlending,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicNodeMaterial,
  MeshStandardNodeMaterial,
  PointLight,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three/webgpu';
import { nextToy, TOY_IDS } from '../../domain/toys';
import { FlashGuard, HitStop, Shake, Spring, squashScale } from '../../engine/fx/juice';
import { createSmoke } from '../../engine/fx/smoke';
import { ball, capsule, roundedBox } from '../../engine/geo/shapes';
import { NumberLabel } from '../../engine/numbers/number-label';
import { PALETTE, PLACE_COLORS } from '../../engine/palette';
import { metalMaterial, toyMaterial, woodMaterial } from '../../engine/tsl/materials';
import type { RenderWorld } from '../../engine/world';
import { audio } from '../../infra/audio/audio';
import type { PointerInfo } from '../../scenes/common/controller';
import { disposeTree, hitCylinder, hitId, hitSphere, mapDiorama, stageCamera } from '../_shared/diorama';
import { celebrate } from '../_shared/fx';
import type { StageCtx, StageScene } from '../_shared/module';
import { startStageMap } from '../_shared/stagemap';
import { BOMB_LOOKS, BOMB_MOODS, dressBomb } from './maps';
import { type BombAction, type BombState, DEFUSE_TICKS } from './rules';
import { toyModel } from './toys3d';

// green and blue are reserved for place value (일·십) — wires use other hues + patterns
export const WIRE_COLORS = ['#ff6f91', '#ffc93c', '#a77bff', '#ff9a52', '#c98a5c', '#ff8fd0'];

/** Wire material: colour + pattern (solid / stripes / dots) so colour is never the only cue (P9). */
function wireMaterial(hex: string, pattern: number) {
  const m = new MeshStandardNodeMaterial({ roughness: 0.45 });
  const base = color(new Color(hex));
  const light = color(new Color('#ffffff'));
  if (pattern === 1) m.colorNode = mix(base, light, step(0.5, fract(uv().x.mul(18))).mul(0.55));
  else if (pattern === 2)
    m.colorNode = mix(
      base,
      light,
      step(0.75, fract(uv().x.mul(30)))
        .mul(step(0.5, fract(uv().y.mul(2))))
        .mul(0.7),
    );
  else m.colorNode = base;
  m.emissiveNode = base.mul(float(0.08));
  return m;
}

interface WireView {
  whole: Mesh;
  stubA: Mesh;
  stubB: Mesh;
  label: NumberLabel;
  post: Mesh;
  proxy: Mesh;
  wireProxy: Mesh;
  end: Vector3;
  /** Where the scissors snip (the gap between the two stubs). */
  row: number;
  cutAt: Vector3;
}

/** Toy safety scissors: two metal blades + two red finger loops on a pivot; `open` 0 = closed. */
function scissors() {
  const g = new Group();
  const steel = metalMaterial('#cfd6e4', 0.2);
  const grip = toyMaterial(PALETTE.berry);
  const half = (side: number) => {
    const h = new Group();
    const blade = new Mesh(roundedBox(0.9, 0.12, 0.05, 0.03), steel);
    blade.position.x = 0.45;
    const loop = new Mesh(new TorusGeometry(0.16, 0.05, 8, 20), grip);
    loop.position.set(-0.32, side * 0.12, 0);
    const arm = new Mesh(roundedBox(0.22, 0.08, 0.06, 0.03), grip);
    arm.position.set(-0.12, side * 0.05, 0);
    h.add(blade, loop, arm);
    return h;
  };
  const a = half(1);
  const b = half(-1);
  b.position.z = 0.06;
  const pin = new Mesh(ball(0.06, 12), steel);
  pin.position.z = 0.03;
  g.add(a, b, pin);
  return {
    group: g,
    setOpen(open: number) {
      a.rotation.z = open * 0.5;
      b.rotation.z = -open * 0.5;
    },
  };
}

export function createBombScene(world: RenderWorld, ctx: StageCtx): StageScene<BombState, BombAction> {
  const root = new Group();
  root.name = 'stage-bomb';
  world.scene.add(root);
  stageCamera(world, 13, 6.6, 42, 2.2);
  // the place (D62): ground, bench colour, sky, surroundings and life — defusing works the same
  const env = startStageMap(world, root, ctx, BOMB_MOODS);
  const look = BOMB_LOOKS[env.map] as (typeof BOMB_LOOKS)[number];
  root.add(mapDiorama(look.shape, look.ground, 7));
  dressBomb(env.map, root, env.life);
  const bench = new Mesh(roundedBox(11, 0.6, 7, 0.25), toyMaterial(look.bench));
  bench.position.y = 0.3;
  bench.receiveShadow = true;
  root.add(bench);

  const bombG = new Group();
  bombG.position.set(0, 2.05, -1.6);
  const bomb = new Mesh(ball(1.25), metalMaterial('#3f4470', 0.3));
  bomb.castShadow = true;
  const cap = new Mesh(new CylinderGeometry(0.35, 0.4, 0.4, 16), toyMaterial('#8a8fb8'));
  cap.position.y = 1.25;
  const FUSE_HALF = 0.3 + 0.06; // capsule half length + radius: the tip in the fuse's own space
  const fuseTip = new Vector3();
  const fuse = new Mesh(capsule(0.06, 0.6), toyMaterial(PALETTE.cocoa));
  fuse.position.set(0.25, 1.65, 0);
  fuse.rotation.z = -0.5;
  bombG.add(bomb, cap, fuse);
  root.add(bombG);
  const gift = new Group();
  const box = new Mesh(roundedBox(1.8, 1.6, 1.8, 0.2), toyMaterial(PALETTE.berry));
  const ribbonA = new Mesh(roundedBox(0.3, 1.65, 1.85, 0.05), toyMaterial(PALETTE.sun));
  const ribbonB = new Mesh(roundedBox(1.85, 1.65, 0.3, 0.05), toyMaterial(PALETTE.sun));
  const bow = new Mesh(ball(0.3), toyMaterial(PALETTE.sun));
  bow.position.y = 0.95;
  gift.add(box, ribbonA, ribbonB, bow);
  gift.position.copy(bombG.position);
  gift.scale.setScalar(0.001);
  root.add(gift);
  // cartoon KABOOM (wrong answer): fireball flash, chain blasts, shockwave rings, rising smoke, a warm light pulse.
  // Big and loud but friendly — the bomb pops back wobbling, nothing is lost (P2).
  const boomAt = bombG.position.clone();
  const fireMat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  // toy colours: a peach and butter puff, not a wall of fire (V3 7.3)
  fireMat.color = new Color('#ffc9a8');
  const fireball = new Mesh(ball(1, 32), fireMat);
  fireball.position.copy(boomAt);
  fireball.visible = false;
  const coreMat = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  coreMat.color = new Color('#ffd23f');
  const core = new Mesh(ball(1, 24), coreMat);
  core.position.copy(boomAt);
  core.visible = false;
  const ringMat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  ringMat.color = new Color('#fff1d0');
  const shockwave = new Mesh(new TorusGeometry(1, 0.08, 8, 64), ringMat);
  shockwave.rotation.x = Math.PI / 2;
  shockwave.position.set(boomAt.x, 0.65, boomAt.z);
  shockwave.visible = false;
  // realistic smoke: soft noise-edged billboards, one instanced draw call (engine/fx/smoke.ts)
  const smokeFx = createSmoke();
  const flash = new PointLight('#ffb35c', 0, 14, 1.6); // always present (intensity 0): no shader recompiles
  flash.position.copy(boomAt).add(new Vector3(0, 0.5, 1.5));
  root.add(fireball, core, shockwave, smokeFx.object, flash);
  let boomT = -1;
  // a second, later ring and three small follow-up blasts make it a "chain" explosion
  const ring2Mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  ring2Mat.color = new Color('#ffd23f');
  const shockwave2 = new Mesh(shockwave.geometry, ring2Mat);
  shockwave2.rotation.x = Math.PI / 2;
  shockwave2.position.copy(shockwave.position);
  shockwave2.visible = false;
  const miniMat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  miniMat.color = new Color('#ffd98a');
  const MINI = [
    { at: 0.45, off: new Vector3(-1.6, 0.6, 0.6) },
    { at: 0.75, off: new Vector3(1.7, 0.9, 0.3) },
    { at: 1.05, off: new Vector3(0.2, 1.8, 0.8) },
  ].map((m) => {
    const mesh = new Mesh(ball(1, 20), miniMat);
    mesh.visible = false;
    mesh.position.copy(boomAt).add(m.off);
    root.add(mesh);
    return { ...m, mesh, fired: false, lit: false };
  });
  root.add(shockwave2);
  let flashGuard = new FlashGuard();
  /** Whole show ≈ 2.6 s (rules hold the "puff" phase as long), so the child can actually watch it. */
  const updateBoom = (dt: number) => {
    if (boomT < 0) return;
    boomT += dt;
    const big = ctx.reducedMotion ? 0.6 : 1;
    const k = boomT;
    // main fireball: swells over 0.45 s (butter → peach → pink), lingers, fades by 1.5 s
    const grow = 1 - (1 - Math.min(1, k / 0.45)) ** 3;
    fireball.visible = core.visible = k < 1.5;
    fireball.scale.setScalar((1 + grow * 1.9 + Math.sin(k * 18) * 0.06) * big);
    core.scale.setScalar((0.5 + grow * 1.2) * big * Math.max(0.2, 1 - k / 1.1));
    fireMat.opacity = Math.max(0, 0.95 * (1 - (k / 1.5) ** 2));
    fireMat.color.set(k < 0.3 ? '#ffe08a' : k < 0.7 ? '#ffc48f' : '#ffb3b8');
    coreMat.opacity = Math.max(0, 1 - k / 0.9);
    // two shockwaves rolling across the bench
    shockwave.visible = k < 1.2;
    shockwave.scale.setScalar((0.5 + (k / 1.2) * 7) * big);
    ringMat.opacity = Math.max(0, 0.85 * (1 - k / 1.2));
    const k2 = k - 0.35;
    shockwave2.visible = k2 > 0 && k2 < 1.2;
    shockwave2.scale.setScalar((0.5 + (Math.max(0, k2) / 1.2) * 5.5) * big);
    ring2Mat.opacity = Math.max(0, 0.7 * (1 - Math.max(0, k2) / 1.2));
    // warm flash that flickers with each blast
    // (photosensitivity, SPEC §14: each flicker asks the guard — at most 3 bright flashes a second — and
    // with reduced motion there is no flicker at all, only the smooth fade)
    const flick = MINI.some((m) => m.lit && k > m.at && k < m.at + 0.15) ? 25 : 0;
    flash.intensity = (Math.max(0, 70 * (1 - k / 0.9)) + flick) * big;
    // chain blasts: small fireballs pop around the bomb with their own sparkle showers
    for (const m of MINI) {
      const mk = k - m.at;
      m.mesh.visible = mk > 0 && mk < 0.5;
      if (m.mesh.visible)
        m.mesh.scale.setScalar((0.3 + Math.min(1, mk / 0.15) * 0.9) * big * (1 - mk / 0.5 + 0.2));
      if (!m.fired && mk > 0) {
        m.fired = true;
        m.lit = !ctx.reducedMotion && flashGuard.allow(k * 1000);
        audio.play('wrong.pfft', { pitch: 0.8 + Math.random() * 0.4 });
        world.particles.emit('sparkle', m.mesh.position, 70);
        world.particles.emit('confetti', m.mesh.position, 60);
        smokeFx.emit(m.mesh.position, 10, { heat: 0.8, spread: 0.6, size: 0.7 });
        shake.add(0.35 * ctx.shakeIntensity);
      }
    }
    miniMat.opacity = 0.9;
    const life = 1.7; // blast meshes; the smoke keeps drifting on its own afterwards
    if (k > life) {
      boomT = -1;
      flash.intensity = 0;
    }
  };
  const kaboom = () => {
    boomT = 0;
    flashGuard = new FlashGuard();
    flashGuard.allow(0); // the big flash itself
    for (const m of MINI) m.fired = m.lit = false;
    slowmo = ctx.reducedMotion ? 0 : 0.35; // a moment of slow motion as it goes off
    audio.play('fuse');
    audio.play('boom', { delay: 0.12 });
    audio.play('wrong.duck', { delay: 1.6 });
    hitStop.trigger(120);
    spring.impulse(14);
    shake.add(1.4 * ctx.shakeIntensity);
    world.particles.emit('sparkle', boomAt, 200);
    world.particles.emit('dust', boomAt, 200);
    smokeFx.emit(boomAt, 44, { heat: 1, spread: 1.3, size: 1.1 });
    world.particles.emit('confetti', { x: boomAt.x, y: boomAt.y + 0.5, z: boomAt.z }, 240);
    world.burst('pebble', boomAt, 30);
    world.burst('candy', boomAt, 14, ['#ff8fab', '#ffd166', '#b9a6f2', '#6fd0e3']);
  };

  const label = new NumberLabel(0, { size: 1.1, placeColors: true });
  label.position.set(0, 2.42, -0.15);
  root.add(label);

  const wires = new Map<number, WireView>();
  const proxies: Mesh[] = [];
  let puzzleRef: BombState['puzzle'] = null;
  const spring = new Spring(0, 160, 8);
  const hitStop = new HitStop();
  const shake = new Shake(!ctx.reducedMotion && ctx.shakeIntensity > 0);
  let cursorId: number | null = null;
  let glowId: number | null = null;
  let giftT = 0;
  let slowmo = 0;
  let t = 0;
  // snip! toy scissors pop in at the wire, snap shut, then hop away (one shared pair)
  const snips = scissors();
  snips.group.visible = false;
  root.add(snips.group);
  let snipT = -1;
  // toy shelf along the back of the bench: the toys won so far, and a glowing "?" spot for the next one —
  // the gift of the LAST bomb in this round pops it out and it hops onto the shelf
  const owned = TOY_IDS.filter((id) => ctx.toys?.includes(id));
  const prize = nextToy(ctx.toys ?? []);
  const shelfX = (i: number) => (i < 5 ? -1 : 1) * (1.95 + (i % 5) * 0.86);
  const SHELF_SCALE = 1.3;
  const SHELF_Y = 0.95;
  const SHELF_Z = -3.0;
  // two little wooden shelf units (legs, a back board, a top rail) — not planks floating in the air
  const shelfWood = woodMaterial('#c98a5c');
  const shelfDark = woodMaterial('#a86f45');
  for (const side of [-1, 1]) {
    const cx = side * 3.7;
    const plank = new Mesh(roundedBox(4.4, 0.12, 0.8, 0.05), shelfWood);
    plank.position.set(cx, SHELF_Y - 0.06, SHELF_Z);
    plank.receiveShadow = true;
    plank.castShadow = true;
    const backBoard = new Mesh(roundedBox(4.4, 1.5, 0.1, 0.04), toyMaterial('#f3e2c7', { finish: 'matte' }));
    backBoard.position.set(cx, SHELF_Y + 0.62, SHELF_Z - 0.42);
    backBoard.receiveShadow = true;
    const rail = new Mesh(roundedBox(4.5, 0.12, 0.5, 0.04), shelfDark);
    rail.position.set(cx, SHELF_Y + 1.4, SHELF_Z - 0.2);
    rail.castShadow = true;
    root.add(plank, backBoard, rail);
    for (const dx of [-2.1, 2.1]) {
      const leg = new Mesh(roundedBox(0.16, SHELF_Y + 1.45, 0.7, 0.05), shelfDark);
      leg.position.set(cx + dx, (SHELF_Y + 1.45) / 2 - 0.05, SHELF_Z - 0.05);
      leg.castShadow = true;
      root.add(leg);
    }
  }
  owned.forEach((id) => {
    const m = toyModel(id);
    m.position.set(shelfX(TOY_IDS.indexOf(id)), SHELF_Y, SHELF_Z);
    m.rotation.y = 0.35;
    m.scale.setScalar(SHELF_SCALE);
    root.add(m);
  });
  const prizeSlot = prize ? TOY_IDS.indexOf(prize) : -1;
  const spot = new Mesh(ball(0.22, 16), toyMaterial(PALETTE.sun, { rimStrength: 0.8 }));
  spot.scale.set(1, 0.18, 1);
  spot.position.set(prizeSlot >= 0 ? shelfX(prizeSlot) : 0, SHELF_Y + 0.02, SHELF_Z);
  spot.visible = prizeSlot >= 0;
  root.add(spot);
  const prizeModel = prize ? toyModel(prize) : null;
  if (prizeModel) {
    prizeModel.visible = false;
    root.add(prizeModel);
  }
  let prizeT = -1;
  const PRIZE_SECS = 1.5;
  const snipAt = new Vector3();
  const SNIP_SECS = 0.55;

  let tightRow = false;
  const build = (s: BombState) => {
    for (const w of wires.values())
      for (const m of [w.whole, w.stubA, w.stubB, w.post, w.proxy, w.wireProxy]) disposeTree(m);
    for (const w of wires.values()) w.label.removeFromParent();
    wires.clear();
    proxies.length = 0;
    const p = s.puzzle;
    if (!p) return;
    label.set(p.target);
    const n = p.wires.length;
    tightRow = n > 4 && p.wires.some((w) => w.value >= 1000);
    p.wires.forEach((w, i) => {
      const spacing = Math.min(1.5, 9 / n);
      const x = (i - (n - 1) / 2) * spacing;
      const start = new Vector3((i - (n - 1) / 2) * 0.42, 1.02, -0.75); // under the number, never over it
      const end = new Vector3(x, 0.75, 2.4);
      const curve = new CatmullRomCurve3([
        start,
        new Vector3((start.x + end.x) / 2, 1.12 + (i % 2) * 0.3, 0.6),
        end,
      ]);
      const mat = wireMaterial(WIRE_COLORS[w.color] ?? '#ffffff', w.pattern);
      const whole = new Mesh(new TubeGeometry(curve, 40, 0.11, 10), mat);
      whole.castShadow = true;
      const stubCurveA = new CatmullRomCurve3(curve.getPoints(20).slice(0, 8));
      const stubCurveB = new CatmullRomCurve3(curve.getPoints(20).slice(13));
      const stubA = new Mesh(new TubeGeometry(stubCurveA, 12, 0.11, 10), mat);
      const stubB = new Mesh(new TubeGeometry(stubCurveB, 12, 0.11, 10), mat);
      stubA.visible = stubB.visible = false;
      const groupColor =
        w.group !== undefined ? (PLACE_COLORS[Math.min(3, w.group)] as string) : PALETTE.peach;
      const post = new Mesh(roundedBox(0.9, 0.5, 0.7, 0.12), toyMaterial(groupColor));
      post.position.set(end.x, 0.85, end.z + 0.2);
      post.castShadow = true;
      const lab = new NumberLabel(w.value, { size: 0.6, placeColors: true });
      lab.position.set(end.x, 1.65, end.z + 0.4);
      // tap targets: a column over the number badge + its plug (where children actually tap), plus the
      // wire's lower part. Columns are narrower than the wire spacing, so neighbours never overlap.
      const proxy = hitCylinder(Math.min(0.72, spacing * 0.47), 2.1, w.id);
      proxy.position.set(end.x, 1.3, end.z + 0.3);
      const wireProxy = hitSphere(0.45, w.id);
      wireProxy.position.copy(curve.getPoint(0.82));
      // V2 2.4: a press squashes the plug post and shows the wire's number above the finger
      for (const q of [proxy, wireProxy]) Object.assign(q.userData, { press: post, label: lab });
      proxies.push(proxy, wireProxy);
      root.add(whole, stubA, stubB, post, lab, proxy, wireProxy);
      wires.set(w.id, {
        whole,
        stubA,
        stubB,
        label: lab,
        post,
        proxy,
        wireProxy,
        end,
        row: i,
        cutAt: curve.getPoint(0.52),
      });
    });
  };

  return {
    sync(state, prev, dt) {
      env.update(dt);
      const vdt = hitStop.filter(dt) * (slowmo > 0 ? 0.25 : 1);
      slowmo = Math.max(0, slowmo - dt);
      t += vdt;
      if (state.puzzle !== puzzleRef) {
        puzzleRef = state.puzzle;
        build(state);
        giftT = 0;
        bow.position.y = 0.95;
        bow.visible = true;
      }
      if (prev && state.cut.length > prev.cut.length) {
        audio.play('snip', { pitch: 1 + state.cut.length * 0.08 });
        hitStop.trigger(35);
        const w = wires.get(state.cut[state.cut.length - 1] as number);
        if (w) {
          snipAt.copy(w.cutAt);
          snipT = 0;
          world.particles.emit('sparkle', snipAt, 24);
          world.particles.emit('dust', snipAt, 6);
        }
      }
      if (prev && prev.phase !== 'defuse' && state.phase === 'defuse') {
        slowmo = 0.3; // signature: 0.3 s slow motion on the last snip, then gift box
        audio.play('gift', { delay: 0.3 });
        audio.play('correct.big', { delay: 0.45 });
        world.burst('candy', { x: 0, y: 2.6, z: -1.6 }, 22, [
          '#ff8fab',
          '#ffd166',
          '#8bd48f',
          '#6fd0e3',
          '#b9a6f2',
        ]);
        celebrate(
          world,
          { x: 0, y: 3, z: -1.6 },
          state.core.streak,
          !!state.core.asked?.question.tags.includes('SIX_SEVEN'),
        );
      }
      if (
        prev &&
        prev.phase !== 'defuse' &&
        state.phase === 'defuse' &&
        state.core.index + 1 >= state.core.puzzles &&
        prizeModel
      ) {
        prizeT = 0; // the last gift of the round holds the new toy
        audio.play('levelup', { delay: 0.5 });
      }
      if (prev && prev.phase !== 'puff' && state.phase === 'puff') kaboom();
      updateBoom(vdt);
      smokeFx.update(vdt);
      for (const [id, w] of wires) {
        const cut = state.cut.includes(id) || state.phase === 'defuse';
        w.whole.visible = !cut;
        w.stubA.visible = w.stubB.visible = cut;
        const lift = cursorId === id && !cut ? 0.15 + Math.sin(t * 6) * 0.06 : 0;
        // five long numbers side by side are wider than an upright phone: there every other one stands lower
        const low = tightRow && w.row % 2 === 0 && world.camera.aspect < 0.8;
        w.label.position.x = w.end.x * (tightRow && world.camera.aspect < 0.8 ? 0.93 : 1);
        w.label.position.y = (low ? 1 : 1.65) + lift;
        w.label.position.z = w.end.z + (low ? 0.75 : 0.4);
        const glow = glowId === id && !cut ? 1 + Math.abs(Math.sin(t * 4)) * 0.25 : 1;
        w.post.scale.setScalar((cursorId === id ? 1.12 : 1) * glow);
        if (glow > 1 && Math.floor(t * 6) % 4 === 0) world.particles.emit('sparkle', w.post.position, 2);
      }
      // bomb puff / defuse
      const s = squashScale(spring.update(vdt) * 0.08);
      const breathe = ctx.reducedMotion ? 1 : 1 + Math.sin(t * 2) * 0.015;
      if (state.phase === 'defuse') {
        giftT = Math.min(1, giftT + vdt / (DEFUSE_TICKS / 60 / 2));
        bombG.scale.setScalar(Math.max(0.001, 1 - giftT));
        gift.scale.setScalar(Math.max(0.001, giftT * (1 + Math.sin(giftT * Math.PI) * 0.15)));
        label.visible = giftT < 0.5;
      } else {
        // the bomb vanishes inside the fireball, then pops back wobbling (spring) — funny, not scary
        const gone = boomT >= 0 && boomT < 1.0;
        const back = gone ? 0.001 : 1;
        bombG.scale.set(s.x * breathe * back, s.y * breathe * back, s.z * breathe * back);
        gift.scale.setScalar(0.001);
        label.visible = !gone;
      }
      // fuse sparks come from the very tip of the fuse (follows the bomb as it breathes and wobbles)
      if (
        !ctx.reducedMotion &&
        Math.floor(t * 8) % 3 === 0 &&
        bombG.scale.y > 0.5 &&
        state.phase !== 'defuse'
      ) {
        bombG.updateMatrixWorld();
        world.particles.emit('sparkle', fuseTip.set(0, FUSE_HALF, 0).applyMatrix4(fuse.matrixWorld), 1);
      }
      // the shelf's "?" spot breathes; the prize toy pops out of the gift, spins, then hops to its spot
      spot.scale.set(1, 0.18, 1).multiplyScalar(ctx.reducedMotion ? 1 : 1 + Math.sin(t * 3) * 0.12);
      if (prizeT >= 0 && prizeModel) {
        prizeT += dt;
        const k = Math.min(1, prizeT / PRIZE_SECS);
        const rise = Math.min(1, k / 0.4);
        const hop = Math.max(0, (k - 0.45) / 0.55);
        const from = { x: gift.position.x, y: gift.position.y + 0.9 + rise * 1.3, z: gift.position.z + 0.6 };
        const to = { x: spot.position.x, y: SHELF_Y, z: SHELF_Z };
        prizeModel.position.set(
          from.x + (to.x - from.x) * hop,
          from.y + (to.y - from.y) * hop + Math.sin(hop * Math.PI) * 1.4,
          from.z + (to.z - from.z) * hop,
        );
        prizeModel.scale.setScalar((0.3 + rise * 1.9) * (1 - hop) + SHELF_SCALE * hop);
        prizeModel.rotation.y = ctx.reducedMotion ? 0.35 : prizeT * 7 * (1 - hop) + 0.35;
        prizeModel.visible = true;
        bow.position.y = 0.95 + rise * 1.4; // the bow pops off the lid
        bow.visible = hop < 0.2;
        if (Math.floor(t * 20) % 2 === 0) world.particles.emit('sparkle', prizeModel.position, 3);
        if (k >= 1) {
          prizeT = -2; // landed: stays on the shelf
          spot.visible = false;
          audio.play('pop');
          world.particles.emit('confetti', prizeModel.position, 30);
        }
      }
      // scissors: open wide at the wire → snap shut (snip) → hop up and away
      if (snipT >= 0) {
        snipT += dt; // real time: the snip reads the same even during hit-stop / slow motion
        const k = Math.min(1, snipT / SNIP_SECS);
        const close = Math.min(1, k / 0.35);
        snips.setOpen(1 - close * close);
        const away = Math.max(0, (k - 0.55) / 0.45);
        snips.group.position.set(snipAt.x + 0.15, snipAt.y + 0.25 + away * 1.2, snipAt.z + 0.35);
        snips.group.rotation.set(-0.5, 0.3, -0.9 + (ctx.reducedMotion ? 0 : away * 1.4));
        snips.group.scale.setScalar(1.4 * (1 - away * away));
        snips.group.visible = k < 1;
        if (k >= 1) snipT = -1;
      }
      const sh = shake.update(dt);
      world.camera.position.x = sh.x;
      world.camera.position.y = 6.6 + sh.y;
    },
    pointer(p: PointerInfo, _state, emit) {
      if (p.type !== 'down') return;
      const id = hitId(proxies, p.raycaster);
      if (id !== null) emit({ t: 'cut', id });
    },
    screenPos(_s, id) {
      const w = wires.get(id);
      if (!w) return null;
      // the number badge is what a child taps (tutorial hand and tests point there)
      const v = w.label.position.clone().project(world.camera);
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
      for (const w of wires.values()) w.label.removeFromParent();
      disposeTree(root);
    },
  };
}
