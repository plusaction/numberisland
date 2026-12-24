/** ④ 슬라임 합체 diorama: jelly tray, drag-to-merge, overshoot squash on merge (signature). */
import { float, smoothstep, uv } from 'three/tsl';
import {
  Group,
  Mesh,
  MeshBasicNodeMaterial,
  Plane,
  PlaneGeometry,
  TorusGeometry,
  Vector3,
} from 'three/webgpu';
import { HitStop, Shake, Spring, squashScale } from '../../engine/fx/juice';
import { ball, ring, roundedBox } from '../../engine/geo/shapes';
import { NumberLabel } from '../../engine/numbers/number-label';
import { PALETTE } from '../../engine/palette';
import { createJelly, type Jelly } from '../../engine/physics/jelly';
import { type JellyMaterial, jellyMaterial, toyMaterial } from '../../engine/tsl/materials';
import type { RenderWorld } from '../../engine/world';
import { audio } from '../../infra/audio/audio';
import type { PointerInfo } from '../../scenes/common/controller';
import { declutter, type Tag } from '../_shared/declutter';
import {
  boxPoints,
  disposeTree,
  fitCameraToPoints,
  hitCylinder,
  mapDiorama,
  stageCamera,
} from '../_shared/diorama';
import { celebrate } from '../_shared/fx';
import type { StageCtx, StageScene } from '../_shared/module';
import { startStageMap } from '../_shared/stagemap';
import { dressSlime, SLIME_LOOKS, SLIME_MOODS } from './maps';
import type { SlimeAction, SlimeState } from './rules';

const COLORS = [
  PALETTE.sea,
  PALETTE.leaf,
  PALETTE.sun,
  PALETTE.lavender,
  PALETTE.peach,
  PALETTE.mint,
  '#ffb3c7',
];
/**
 * Where the eight cushions lie: two rows of four on a wide screen, four rows of two on an upright one (V3 7.3 —
 * a phone cut the outer slimes in half: "73" read as "3", with half of the screen empty below the tray).
 */
const slotPos = (slot: number, tall: boolean) => {
  if (tall) return new Vector3(((slot % 2) - 0.5) * 3.1, 0.75, (Math.floor(slot / 2) - 1.5) * 2.75);
  const cols = 4;
  const row = Math.floor(slot / cols);
  const col = slot % cols;
  return new Vector3((col - 1.5) * 2.3 + (row % 2 ? 0.55 : -0.55), 0.75, (row - 0.5) * 3.0);
};
const radiusFor = (v: number) => 0.5 + Math.min(0.55, Math.log10(v + 1) * 0.22);

type Face = 'idle' | 'happy' | 'wow' | 'wink' | 'sleepy';
const MOODS: readonly Face[] = ['happy', 'wow', 'wink', 'sleepy', 'happy'];
const UP = new Vector3(0, 1, 0);
const SMILE = new TorusGeometry(0.13, 0.032, 8, 20, Math.PI);
SMILE.userData.shared = true;

interface SlimeView {
  group: Group;
  body: Mesh;
  jelly: JellyMaterial;
  /** The living skin (Rust, D114); the face rides its front. */
  soft: Jelly;
  face: Group;
  eyes: Mesh[];
  shines: Mesh[];
  smile: Mesh;
  oMouth: Mesh;
  mood: { kind: Face; until: number; nextAt: number; blinkAt: number; blinkUntil: number; joyUntil: number };
  pokeAt: number;
  lastPos: Vector3;
  lastVel: Vector3;
  accel: Vector3;
  label: NumberLabel;
  /** The badge's own height above the slime, and its float-up when a nearer slime's badge covers it. */
  labelY: number;
  tag: Tag;
  proxy: Mesh;
  /** How far it is lifted off the tray right now (eased, so picking up never pops). */
  lift: number;
  /** A quick swell after a merge (decays), on top of the squash spring. */
  punch: number;
  spring: Spring;
  home: Vector3;
  value: number;
}

export function createSlimeScene(world: RenderWorld, ctx: StageCtx): StageScene<SlimeState, SlimeAction> {
  const root = new Group();
  root.name = 'stage-slime';
  world.scene.add(root);
  // look a little above the tray: the board sits lower on screen, clear of the goal box
  // a little steeper and the rows a little further apart, so a front slime's number never lands on the
  // face of the one behind it (D69)
  stageCamera(world, 10, 11, 40, 1.4);
  const tall = world.camera.aspect < 1;
  const SLOT_POS = (slot: number) => slotPos(slot, tall);
  if (tall)
    // the numbers float above the back row; the goal box stands over them, the hint button below the front row
    fitCameraToPoints(world, boxPoints({ x: -2.9, y: 0, z: -5.2 }, { x: 2.9, y: 2.7, z: 5.2 }), 58, {
      top: 0.2,
      bottom: 0.12,
      side: 0.03,
    });
  const camAt = world.camera.position.clone();
  // the place (D62): ground, tray and cushion colours, sky, surroundings and life — the board is the same
  const env = startStageMap(world, root, ctx, SLIME_MOODS);
  const look = SLIME_LOOKS[env.map] as (typeof SLIME_LOOKS)[number];
  root.add(mapDiorama(look.shape, look.ground, 7.2));
  dressSlime(env.map, root, env.life);
  const tray = new Mesh(
    tall ? roundedBox(6.4, 0.5, 11.2, 0.4) : roundedBox(11, 0.5, 6.4, 0.4),
    toyMaterial(look.tray),
  );
  tray.position.y = 0.25;
  tray.receiveShadow = true;
  root.add(tray);
  for (let s = 0; s < 8; s++) {
    const pad = new Mesh(roundedBox(1.6, 0.06, 1.6, 0.3), toyMaterial(look.pad));
    pad.position.copy(SLOT_POS(s)).setY(0.52);
    pad.receiveShadow = true; // the sun shadow falls on the cushions too, not only on the tray
    root.add(pad);
  }

  // soft contact shadow right under each slime (grounds it on every tier, even without shadow maps)
  const contactMat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  contactMat.color.set('#3a2a66');
  contactMat.opacityNode = float(0.38).mul(float(1).sub(smoothstep(0.1, 0.5, uv().sub(0.5).length())));
  const contactGeo = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const contacts = new Map<number, Mesh>();
  const views = new Map<number, SlimeView>();
  const proxies: Mesh[] = [];
  let puzzleRef: SlimeState['puzzle'] = null;
  let dragging: number | null = null;
  const dragPos = new Vector3();
  const plane = new Plane(new Vector3(0, 1, 0), -0.9);
  /** The slime under the finger while another is carried (it perks up: "drop it on me"). */
  let dropId: number | null = null;
  const centre = new Vector3();
  /**
   * Which slime the pointer means: the one whose body (or number badge) the ray passes closest to — not
   * the first tall column it enters, so a front-row slime never steals a tap meant for the row behind.
   */
  const pick = (
    ray: { distanceSqToPoint(p: Vector3): number },
    skip: number | null,
    reach = 1,
  ): number | null => {
    let best: number | null = null;
    let bestD = Number.POSITIVE_INFINITY;
    for (const [id, v] of views) {
      if (id === skip) continue;
      const r = radiusFor(v.value);
      centre.copy(v.home).setY(0.55 + r);
      const body = Math.sqrt(ray.distanceSqToPoint(centre)) / (r * 1.15 + 0.2);
      centre.y = 0.55 + r + r * 1.05 + 0.55;
      const badge = Math.sqrt(ray.distanceSqToPoint(centre)) / 0.5;
      const d = Math.min(body, badge);
      if (d < reach && d < bestD) {
        bestD = d;
        best = id;
      }
    }
    return best;
  };
  const hitStop = new HitStop();
  const shake = new Shake(!ctx.reducedMotion && ctx.shakeIntensity > 0);
  let cursorId: number | null = null;
  let heldId: number | null = null;
  /** Tap-tap merging: the slime picked by a plain tap waits here for the next tap on another slime. */
  let tapped: number | null = null;
  let glowId: number | null = null;
  let lastEventTick = -1;
  let t = 0;

  const makeView = (id: number, value: number, minus: boolean, slot: number, colorIdx: number): SlimeView => {
    const g = new Group();
    const soft = createJelly('slime', world.governor.tier !== 'low');
    const jelly = jellyMaterial(minus ? '#ff6b7f' : (COLORS[colorIdx % COLORS.length] as string));
    const body = new Mesh(ball(1, 40), jelly.material);
    soft.wear(body);
    body.castShadow = true;
    // friendly face: big eyes with highlights, a smile (or a little "o"), blush — expressions swap now and then
    const face = new Group();
    const eyes: Mesh[] = [];
    const shines: Mesh[] = [];
    for (const x of [-0.28, 0.28]) {
      const eye = new Mesh(ball(0.17, 16), toyMaterial(PALETTE.ink));
      eye.position.set(x, 0.22, 0.86);
      const shine = new Mesh(ball(0.06, 10), toyMaterial(PALETTE.white));
      shine.position.set(x + 0.05, 0.3, 1.0);
      const blush = new Mesh(ball(0.1, 12), toyMaterial('#ff9fb8'));
      blush.position.set(x * 1.55, 0.0, 0.84);
      blush.scale.set(1, 0.6, 0.4);
      face.add(eye, shine, blush);
      eyes.push(eye);
      shines.push(shine);
    }
    const smile = new Mesh(SMILE, toyMaterial(PALETTE.ink));
    smile.position.set(0, -0.02, 0.95);
    smile.rotation.z = Math.PI; // the arc opens upward: a smile
    const oMouth = new Mesh(ring(0.12, 0.03), toyMaterial(PALETTE.ink));
    oMouth.position.set(0, -0.08, 0.95);
    oMouth.visible = false;
    face.add(smile, oMouth);
    body.add(face);
    const label = new NumberLabel(minus ? `-${value}` : value, {
      size: 0.68,
      placeColors: true,
    });
    // tap column covers the slime and its number badge above it
    const proxy = hitCylinder(1.1, 3.2, id);
    proxy.position.y = 0.7;
    g.add(body, label, proxy);
    const home = SLOT_POS(slot);
    g.position.copy(home);
    root.add(g);
    proxies.push(proxy);
    const now = t + Math.random() * 3;
    const view: SlimeView = {
      group: g,
      body,
      jelly,
      soft,
      face,
      eyes,
      shines,
      smile,
      oMouth,
      mood: { kind: 'idle', until: 0, nextAt: now + 2, blinkAt: now, blinkUntil: 0, joyUntil: 0 },
      pokeAt: now,
      lastPos: home.clone(),
      lastVel: new Vector3(),
      accel: new Vector3(),
      label,
      labelY: 1,
      tag: {
        o: label,
        base: new Vector3(),
        size: 0.68,
        lift: 0,
      },
      proxy,
      lift: 0,
      punch: 0,
      spring: new Spring(0, 120, 4.2), // soft + low damping = chewy jiggle
      home,
      value,
    };
    view.tag.place = (l) => {
      view.label.position.y = view.labelY + l;
    };
    return view;
  };

  // soft-body jelly: carried inertia (drags slosh), breathing swell, and an idle wobble now and then
  const pokeDir = new Vector3();
  const updateSoft = (v: SlimeView, id: number, r: number, dt: number) => {
    if (dt <= 0) return;
    const vel = pokeDir
      .copy(v.group.position)
      .sub(v.lastPos)
      .multiplyScalar(1 / dt);
    v.accel
      .copy(vel)
      .sub(v.lastVel)
      .multiplyScalar(1 / (dt * r));
    v.accel.y *= 0.5; // a hop must not turn it inside out
    if (v.accel.length() > 24) v.accel.setLength(24);
    v.lastVel.copy(vel);
    v.lastPos.copy(v.group.position);
    if (ctx.reducedMotion) v.accel.set(0, 0, 0);
    else if (t > v.pokeAt) {
      // a little self-wobble: as if it shifted its weight
      v.pokeAt = t + 1.6 + Math.random() * 3;
      v.soft.poke(pokeDir.randomDirection(), 1.6 + Math.random() * 1.4);
    }
    const breath = ctx.reducedMotion ? 0 : 0.09 * Math.sin(t * 2.2 + id);
    v.soft.step(dt, v.accel, breath);
    // the face rides the front of the jelly
    v.soft.front(v.face.position);
    // … but not all the way down as it spreads: the smile stays in sight, a little proud of the skin
    v.face.position.y = v.face.position.y * 0.35 + (v.soft.ready ? 0.04 : 0);
    v.face.position.z += v.soft.ready ? 0.05 : 0;
  };

  // faces: blink, and now and then a new mood (happy ^^, wow "o", wink, sleepy); events override
  const updateFace = (v: SlimeView, id: number, state: SlimeState) => {
    const m = v.mood;
    if (t > m.blinkAt) {
      m.blinkUntil = t + 0.13;
      m.blinkAt = t + 2.2 + Math.random() * 2.8;
    }
    if (t > m.nextAt) {
      m.kind = MOODS[Math.floor(Math.random() * MOODS.length)] as Face;
      m.until = t + 1.3 + Math.random() * 0.8;
      m.nextAt = t + 3.5 + Math.random() * 4;
    }
    let kind: Face = t < m.until ? m.kind : 'idle';
    if (dragging === id) kind = 'wow';
    if (t < m.joyUntil || (state.phase === 'win' && state.winner === id)) kind = 'happy';
    const blink = t < m.blinkUntil && kind !== 'happy';
    const [eyeL, eyeR] = v.eyes as [Mesh, Mesh];
    const open = kind === 'happy' ? 0.3 : kind === 'sleepy' ? 0.45 : 1;
    const big = kind === 'wow' ? 1.22 : 1;
    eyeL.scale.set(big, (blink ? 0.1 : open) * big, big);
    eyeR.scale.set(big, (blink || kind === 'wink' ? 0.1 : open) * big, big);
    // half-closed eyes hang down at the outer ends: level ones looked cross on the round cheeks (V3 7.3)
    const droop = kind === 'happy' || kind === 'sleepy' ? 0.32 : 0;
    eyeL.rotation.z = droop;
    eyeR.rotation.z = -droop;
    v.shines.forEach((sh, i) => {
      sh.visible = !blink && open > 0.5 && !(i === 1 && kind === 'wink');
    });
    v.smile.visible = kind !== 'wow' && kind !== 'sleepy';
    v.smile.scale.setScalar(kind === 'happy' ? 1.45 : kind === 'wink' ? 1.2 : 1);
    v.oMouth.visible = !v.smile.visible;
    v.oMouth.scale.setScalar(kind === 'wow' ? 1.1 : 0.6);
  };

  const drop = (v: SlimeView) => {
    disposeTree(v.group);
    v.soft.dispose();
  };
  const rebuild = (s: SlimeState) => {
    for (const c of contacts.values()) c.removeFromParent();
    contacts.clear();
    for (const v of views.values()) drop(v);
    views.clear();
    proxies.length = 0;
    s.slimes.forEach((sl, i) => {
      views.set(sl.id, makeView(sl.id, sl.value, sl.minus, sl.slot, i));
    });
  };

  const ghosts: { v: SlimeView; to: number; t: number }[] = [];
  const ABSORB = 0.28;
  const updateGhosts = (dt: number) => {
    for (let i = ghosts.length - 1; i >= 0; i--) {
      const g = ghosts[i] as (typeof ghosts)[number];
      g.t += dt;
      const target = views.get(g.to);
      const k = Math.min(1, g.t / ABSORB);
      if (target) g.v.group.position.lerp(target.group.position, 1 - Math.exp(-dt * 22));
      const r = radiusFor(g.v.value);
      const ease = 1 - k * k;
      // stretched toward the partner like pulled taffy, then gone
      g.v.body.scale.set(r * ease * 0.8, r * (ease + 0.35 * Math.sin(k * Math.PI)), r * ease * 0.8);
      g.v.label.visible = k < 0.3;
      if (k >= 1) {
        drop(g.v);
        ghosts.splice(i, 1);
      }
    }
  };

  const syncSlimes = (s: SlimeState) => {
    const ids = new Set(s.slimes.map((x) => x.id));
    for (const [id, v] of views) {
      if (!ids.has(id)) {
        proxies.splice(proxies.indexOf(v.proxy), 1);
        views.delete(id);
        contacts.get(id)?.removeFromParent(); // its shadow goes with it
        contacts.delete(id);
        // merged away: the slime is sucked into its partner (stretch + shrink) instead of vanishing
        const ev = s.event;
        if (ev?.kind === 'merge' && ev.from === id) ghosts.push({ v, to: ev.to, t: 0 });
        else drop(v);
      }
    }
    s.slimes.forEach((sl, i) => {
      const v = views.get(sl.id);
      if (!v) {
        views.set(sl.id, makeView(sl.id, sl.value, sl.minus, sl.slot, i));
        return;
      }
      if (v.value !== sl.value) {
        v.value = sl.value;
        v.label.set(sl.minus ? `-${sl.value}` : sl.value);
      }
    });
  };

  /** The carried slime rides a plane at its own held height, so it stays right under the finger. */
  const holdPlane = (id: number) => {
    const v = views.get(id);
    const r = v ? radiusFor(v.value) : 0.6;
    plane.constant = -(0.55 + r + 0.55 + r * 0.3);
  };

  return {
    sync(state, _prev, dt) {
      env.update(dt);
      const vdt = hitStop.filter(dt);
      t += vdt;
      if (state.puzzle !== puzzleRef) {
        puzzleRef = state.puzzle;
        rebuild(state);
      } else syncSlimes(state);
      const ev = state.event;
      if (ev && ev.tick !== lastEventTick) {
        lastEventTick = ev.tick;
        const v = views.get(ev.to);
        if (ev.kind === 'merge' && v) {
          // gooey squelch (bigger slimes sound a little lower)
          audio.play('slime.squish', { pitch: 1.15 - Math.min(0.35, v.value / 150) });
          audio.play('merge', { pitch: 0.9 + Math.min(0.5, v.value / 200), delay: 0.08 });
          audio.play('slime.squish', { pitch: 0.8, delay: 0.16 });
          v.spring.impulse(-16); // deep squash → chewy overshoot → long wobbly settle (signature)
          v.punch = ctx.reducedMotion ? 0 : 0.34; // swallows its partner: swells, then settles
          v.soft.poke(UP, 6);
          v.mood.joyUntil = t + 1.8;
          v.jelly.wobble.value = 1;
          hitStop.trigger(70);
          shake.add(0.22 * ctx.shakeIntensity);
          world.particles.emit('sparkle', v.group.position, 40);
          world.burst('drop', v.group.position, 16, ['#ff8fab', '#b9a6f2', '#a8ebd8', '#ffc93c']);
          // the tray feels it: the neighbours jiggle, nearer ones more
          for (const [oid, o] of views) {
            if (oid === ev.to) continue;
            const near = Math.max(0, 1 - o.home.distanceTo(v.home) / 4.5);
            o.spring.impulse(-5 * near);
            o.jelly.wobble.value = Math.max(o.jelly.wobble.value, 0.6 * near);
          }
        } else if (ev.kind === 'split' && v) {
          audio.play('slime.split');
          v.spring.impulse(5);
          v.jelly.wobble.value = 0.8;
          world.particles.emit('dust', v.group.position, 30);
        } else if (ev.kind === 'bounce') {
          audio.play('wrong.boing');
          shake.add(0.3 * ctx.shakeIntensity);
          views.get(ev.from)?.spring.impulse(6);
        } else if (ev.kind === 'undo') {
          audio.play('whoosh');
        }
      }
      if (state.phase === 'win' && state.phaseLeft === 74) {
        audio.play('correct.big');
        const w = state.winner !== null ? views.get(state.winner) : undefined;
        if (w) {
          w.spring.impulse(-9);
          w.soft.poke(UP, 3);
          w.mood.joyUntil = t + 3;
        }
        celebrate(
          world,
          w ? w.group.position : { x: 0, y: 2, z: 0 },
          state.core.streak,
          !!state.core.asked?.question.tags.includes('SIX_SEVEN'),
        );
      }
      updateGhosts(vdt);
      for (const [id, v] of views) {
        const r = radiusFor(v.value);
        const sq = squashScale(v.spring.update(vdt) * (v.soft.ready ? 0.09 : 0.16)); // the skin does most of it;
        const breathe = 0; // breathing now lives in the soft-body shell
        // held up by the finger: hangs a little longer and thinner, like soft mochi
        const held = dragging === id;
        v.lift += ((held ? 1 : 0) - v.lift) * (1 - Math.exp(-vdt * 14));
        v.punch *= Math.exp(-vdt * 5);
        const hang = 1 + v.lift * 0.12;
        const thin = 1 / Math.sqrt(hang);
        v.body.scale.set(
          r * sq.x * (1 - breathe) * thin * (1 + v.punch),
          r * sq.y * (1 + breathe) * hang * (1 + v.punch * 0.6),
          r * sq.z * (1 - breathe) * thin * (1 + v.punch),
        );
        v.jelly.wobble.value *= Math.exp(-vdt * 1.3);
        const target = dragging === id ? dragPos : v.home;
        const px = v.group.position.x;
        const pz = v.group.position.z;
        v.group.position.lerp(target, 1 - Math.exp(-vdt * (held ? 22 : 10)));
        // carried: it leans into the move like something soft being swung (settles upright when still)
        const lean = ctx.reducedMotion || vdt <= 0 ? 0 : v.lift;
        const vx = vdt > 0 ? (v.group.position.x - px) / vdt : 0;
        const vz = vdt > 0 ? (v.group.position.z - pz) / vdt : 0;
        const ease = 1 - Math.exp(-vdt * 9);
        v.body.rotation.z += (Math.max(-0.45, Math.min(0.45, -vx * 0.06)) * lean - v.body.rotation.z) * ease;
        v.body.rotation.x += (Math.max(-0.45, Math.min(0.45, vz * 0.06)) * lean - v.body.rotation.x) * ease;
        v.group.position.y =
          0.55 +
          r +
          v.lift * (0.55 + r * 0.3) +
          (cursorId === id || heldId === id || tapped === id ? 0.25 : 0);
        // the one about to be merged into perks up under the carried slime
        if (dropId === id) v.group.position.y += 0.12 + Math.abs(Math.sin(t * 6)) * 0.08;
        v.label.scale.setScalar(1 + v.punch * 0.9);
        v.labelY = r * (v.soft.ready ? 0.92 : 1.05) + 0.58; // it spreads on the tray: its top is lower
        v.label.position.y = v.labelY + v.tag.lift;
        v.tag.base.set(v.group.position.x, v.group.position.y + v.labelY, v.group.position.z);
        v.tag.size = 0.68 * (1 + v.punch * 0.9);
        if (state.phase === 'win' && state.winner === id && !ctx.reducedMotion)
          v.group.position.y += Math.abs(Math.sin(t * 7)) * 0.4;
        if (glowId === id) {
          v.group.position.y += 0.2 + Math.abs(Math.sin(t * 4)) * 0.2;
          if (Math.floor(t * 6) % 4 === 0) world.particles.emit('sparkle', v.group.position, 2);
        }
        updateSoft(v, id, r, vdt);
        let shadow = contacts.get(id);
        if (!shadow) {
          shadow = new Mesh(contactGeo, contactMat);
          shadow.raycast = () => {};
          shadow.renderOrder = 0;
          root.add(shadow);
          contacts.set(id, shadow);
        }
        // lifted (held, hovered, hopping) → the shadow shrinks and fades
        const lift = Math.max(0, v.group.position.y - (0.55 + r));
        const k = 1 / (1 + lift * 1.4);
        shadow.visible = v.group.visible;
        shadow.position.set(v.group.position.x, 0.565, v.group.position.z);
        shadow.scale.setScalar(r * 1.15 * k);
        updateFace(v, id, state);
      }
      // a slime in front never hides the number of the one behind it (D69)
      declutter(
        [...views.values()].map((v) => v.tag),
        world.camera,
        world.camera.aspect,
        vdt,
      );
      const sh = shake.update(dt);
      world.camera.position.x = camAt.x + sh.x;
      world.camera.position.y = camAt.y + sh.y;
    },
    pointer(p: PointerInfo, state, emit) {
      if (tapped !== null && !state.slimes.some((x) => x.id === tapped)) tapped = null;
      if (p.type === 'down') {
        const id = pick(p.raycaster.ray, null);
        if (id === null) tapped = null;
        if (id !== null && state.phase === 'play') {
          dragging = id;
          holdPlane(id);
          p.raycaster.ray.intersectPlane(plane, dragPos);
          audio.play('slime.grab');
          const v = views.get(id);
          if (v) {
            v.spring.impulse(4); // stretches up as it is pulled off the tray
            v.soft.kick(UP, 1.2);
            v.jelly.wobble.value = 0.7;
          }
        }
      } else if (p.type === 'move' && dragging !== null) {
        p.raycaster.ray.intersectPlane(plane, dragPos);
        const over = pick(p.raycaster.ray, dragging, 1.5);
        if (over !== dropId) {
          dropId = over;
          const o = over !== null ? views.get(over) : undefined;
          if (o) {
            o.spring.impulse(2.5);
            o.jelly.wobble.value = Math.max(o.jelly.wobble.value, 0.5);
          }
        }
      } else if (p.type === 'up' && dragging !== null) {
        const from = dragging;
        dragging = null;
        dropId = null;
        // drop target: the slime under the finger (a little generous — small hands)
        const best = pick(p.raycaster.ray, from, 1.5);
        const v = views.get(from);
        if (v) {
          v.spring.impulse(-4); // lands with a soft plop
          v.jelly.wobble.value = 0.6;
        }
        if (best !== null) {
          tapped = null;
          emit({ t: 'merge', from, to: best });
        } else if (pick(p.raycaster.ray, null) === from) {
          // a plain tap (no drag): first tap picks this slime up, a tap on another one merges them
          if (tapped !== null && tapped !== from) {
            emit({ t: 'merge', from: tapped, to: from });
            tapped = null;
          } else tapped = tapped === from ? null : from;
        }
      }
    },
    screenPos(_s, id) {
      const v = views.get(id);
      if (!v) return null;
      const p = v.group.position.clone().project(world.camera);
      return { x: p.x, y: p.y };
    },
    setCursor(id, held) {
      cursorId = id;
      heldId = held;
    },
    setGlow(id) {
      glowId = id;
    },
    dispose() {
      env.dispose();
      for (const v of views.values()) drop(v);
      for (const g of ghosts) drop(g.v);
      disposeTree(root);
    },
  };
}
