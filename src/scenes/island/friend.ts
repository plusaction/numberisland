/**
 * "괴물 친구" — the friendly jelly monster who greets the child on the first screens and reacts to
 * placement answers (jump + sparkles when right, a puzzled wobble when not — never scary, P2).
 */
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  type Color,
  ConeGeometry,
  GreaterDepth,
  Group,
  Mesh,
  MeshBasicNodeMaterial,
  TorusGeometry,
  Vector3,
} from 'three/webgpu';

const FORWARD = new Vector3(0, 0, 1);

import { Spring } from '../../engine/fx/juice';
import { markStatic, mergeStatic } from '../../engine/geo/merge';
import { ball } from '../../engine/geo/shapes';
import { canLaugh } from '../../engine/life/eyes';
import { PALETTE } from '../../engine/palette';
import { jellyMaterial, toyMaterial } from '../../engine/tsl/materials';

export interface Friend {
  group: Group;
  /** Its plain shape, seen only where something stands in front of it (the island adds and places it). */
  ghost: Mesh;
  update(dt: number, t: number, reducedMotion: boolean): void;
  cheer(ok: boolean): void;
  /** Where to look (a world point), or null to look straight ahead. The pupils glide there. */
  lookAt(target: Vector3 | null): void;
  /** Walking: how far through its steps (radians, a foot down at every π), how brisk 0–1, how far it leans in a turn. */
  gait(steps: number, pace: number, bank: number): void;
  /** A jump: `hard` 0 = taking off (it stretches), else how hard it lands (it squashes). */
  leap(hard: number): void;
  /** Wide eyes for a moment (a near bump, a snack). */
  surprise(): void;
  /** What `treats.ts` changes when it eats: its colour, its feet, what it wears, how full it is (0–1). */
  look: { body: Mesh; skin: Color; feet: readonly Mesh[]; full: number };
  /** One bite: a squash. */
  chew(): void;
}

/** Its round body and two horns as one plain shape. */
function mergeGhost() {
  const body = ball(0.62, 24);
  body.scale(1, 0.88, 1);
  const horns = [-0.3, 0.3].map((x) => {
    const h = new ConeGeometry(0.1, 0.28, 10);
    h.rotateZ(-x * 0.8);
    h.translate(x, 0.52, 0.05);
    return h;
  });
  const parts = [body, ...horns].map((p) => (p.index ? p.toNonIndexed() : p));
  return mergeGeometries(parts, false) ?? body;
}

function ghostMaterial() {
  const m = new MeshBasicNodeMaterial({ color: '#d5c8ff', fog: false, depthWrite: false });
  m.depthFunc = GreaterDepth;
  return m;
}

export function createFriend(): Friend {
  const g = new Group();
  g.name = 'monster-friend';
  const jelly = jellyMaterial('#9b7cf0');
  const body = new Mesh(ball(0.62, 40), jelly.material);
  body.castShadow = true;
  body.position.y = 0.6;
  body.scale.set(1, 0.88, 1);
  // face parts sit ON the jelly: each is placed on the body's surface and turned to face out along it,
  // so from the side they hug the body instead of sticking out like marbles
  const face = new Group();
  const R = 0.62;
  const onSurface = (o: Group | Mesh, x: number, y: number, sink: number) => {
    const n = new Vector3(x, y, Math.sqrt(Math.max(0.05, 1 - x * x - y * y))).normalize();
    o.position.copy(n).multiplyScalar(R - sink);
    o.quaternion.setFromUnitVectors(FORWARD, n);
  };
  const eyes: { group: Group; pupil: Mesh; shine: Mesh }[] = [];
  const cheeks: Mesh[] = [];
  const horns: Mesh[] = [];
  const feet: Mesh[] = [];
  for (const x of [-0.36, 0.36]) {
    const eye = new Group();
    const white = new Mesh(ball(0.17, 24), toyMaterial(PALETTE.white));
    white.scale.set(1, 1.12, 0.42);
    const pupil = new Mesh(ball(0.09, 18), toyMaterial(PALETTE.ink));
    pupil.scale.set(1, 1.1, 0.45);
    pupil.position.z = 0.055;
    const shine = new Mesh(ball(0.032, 10), toyMaterial(PALETTE.white));
    shine.position.set(0.035, 0.045, 0.09);
    eye.add(white, pupil, shine);
    onSurface(eye, x, 0.2, 0.035);
    face.add(eye);
    eyes.push({ group: eye, pupil, shine });
    const cheek = new Mesh(ball(0.085, 12), toyMaterial('#ff9fb8', { finish: 'matte' }));
    cheeks.push(cheek);
    cheek.scale.set(1, 0.6, 0.3);
    const cheekHold = new Group();
    cheekHold.add(cheek);
    onSurface(cheekHold, x * 1.45, -0.08, 0.01);
    face.add(cheekHold);
  }
  // a smile (the lower half of a ring), on every screen it shows up (P2)
  const mouth = new Mesh(new TorusGeometry(0.085, 0.024, 8, 16, Math.PI), toyMaterial(PALETTE.ink));
  mouth.rotation.z = Math.PI;
  const mouthHold = new Group();
  mouthHold.add(mouth);
  onSurface(mouthHold, 0, -0.1, 0.0);
  face.add(mouthHold);
  body.add(face);
  canLaugh(face, { y: 0.12, z: 0.55, r: 0.1, gap: 0.2, mouthY: -0.03 });
  for (const x of [-0.3, 0.3]) {
    const horn = new Mesh(new ConeGeometry(0.09, 0.26, 16), toyMaterial(PALETTE.sun));
    horn.position.set(x, 0.58, 0.05);
    horn.rotation.z = -x * 0.8;
    horn.castShadow = true;
    body.add(horn);
    horns.push(horn);
    const foot = new Mesh(ball(0.17, 16), toyMaterial('#7d5fd6'));
    foot.position.set(x * 0.9, 0.1, 0.18);
    foot.scale.set(1, 0.55, 1.2);
    feet.push(foot);
    g.add(foot);
  }
  // the parts that never move on their own become one mesh per look (V3 1.4): cheeks, mouth and horns ride
  // on the body — the feet step, the eyes blink and the pupils look round, so they stay apart
  for (const o of [mouth, ...cheeks, ...horns]) markStatic(o);
  mergeStatic(body, { colors: true });
  g.add(body);
  // drawn after the island, before the friend: where something stands in front, its shape shows through (v4.0)
  const ghost = new Mesh(mergeGhost(), ghostMaterial());
  ghost.name = 'friend-ghost';
  ghost.renderOrder = 1;
  g.traverse((o) => {
    o.renderOrder = 2;
  });
  const squash = new Spring(0, 170, 9);
  let jumpT = 1;
  let shakeT = 1;
  let blinkIn = 1.5;
  let blinkT = 1;
  let wide = 0;
  let steps = 0;
  let pace = 0;
  let bank = 0;
  let gazeX = 0;
  let gazeY = 0;
  let wantX = 0;
  let wantY = 0;
  const local = new Vector3();
  const look = { body, skin: jelly.material.color, feet, full: 0 };
  return {
    group: g,
    look,
    ghost,
    update(dt, t, reduced) {
      const s = squash.update(dt);
      const breathe = reduced ? 0 : Math.sin(t * 2.4) * 0.025;
      // at every step it presses down on the foot and springs off it, a jelly through and through
      const up = Math.abs(Math.sin(steps));
      const press = (up - 0.55) * 0.13 * pace;
      body.scale.set(
        1 - s * 0.12 - breathe - press * 0.6 + look.full * 0.16,
        0.88 + s * 0.16 + breathe + press + look.full * 0.03,
        1 - s * 0.12 - breathe - press * 0.6 + look.full * 0.16,
      );
      jumpT = Math.min(1, jumpT + dt * 1.6);
      shakeT = Math.min(1, shakeT + dt * 1.8);
      const hop = reduced ? 0 : Math.sin(jumpT * Math.PI) * 0.9;
      body.position.y = 0.6 + hop + up * 0.15 * pace;
      body.rotation.set(0.13 * pace, 0, Math.sin(steps) * 0.09 * pace + bank);
      feet.forEach((f, i) => {
        // one foot in the air while the other carries; both dangle a little in a hop
        const swing = i ? Math.sin(steps) : -Math.sin(steps);
        const stride = (i ? -1 : 1) * Math.cos(steps);
        f.position.y = 0.1 + hop * 0.9 + Math.max(0, swing) * 0.17 * pace;
        f.position.z = 0.18 + stride * 0.17 * pace;
        f.rotation.x = -Math.max(0, swing) * 0.5 * pace;
      });
      g.rotation.z = reduced ? 0 : Math.sin(shakeT * Math.PI * 4) * (1 - shakeT) * 0.25;
      // blinking (now and then, sometimes twice) and the pupils gliding toward what it looks at
      blinkIn -= dt;
      if (blinkIn <= 0) {
        blinkT = 0;
        blinkIn = 2.2 + ((((Math.sin(t * 12.9898) * 43758.5453) % 1) + 1) % 1) * 3;
        if (blinkIn > 4.6) blinkIn = 0.25; // a double blink
      }
      blinkT += dt;
      const lid = blinkT < 0.14 ? 1 - Math.sin((blinkT / 0.14) * Math.PI) * 0.9 : 1;
      wide += (0 - wide) * Math.min(1, dt * 2.5);
      gazeX += (wantX - gazeX) * Math.min(1, dt * 8);
      gazeY += (wantY - gazeY) * Math.min(1, dt * 8);
      for (const e of eyes) {
        e.group.scale.set(1 + wide * 0.18, lid * (1 + wide * 0.22), 1);
        e.pupil.position.set(gazeX * 0.065, gazeY * 0.06, 0.055);
        e.pupil.scale.set(1 - wide * 0.25, (1 - wide * 0.25) * 1.1, 0.45);
        e.shine.position.set(0.035 + gazeX * 0.04, 0.045 + gazeY * 0.035, 0.09);
      }
      jelly.wobble.value *= Math.exp(-dt * 2.5);
    },
    lookAt(target) {
      if (!target) {
        wantX = wantY = 0;
        return;
      }
      // the target in the body's own frame: left/right and up/down of straight ahead
      body.updateWorldMatrix(true, false);
      local.copy(target);
      body.worldToLocal(local);
      const len = Math.hypot(local.x, local.y, local.z) || 1;
      wantX = Math.max(-1, Math.min(1, (local.x / len) * 1.8));
      wantY = Math.max(-1, Math.min(1, ((local.y - 0.2) / len) * 1.8));
      // behind it: eyes glance to that side
      if (local.z < 0) wantX = Math.sign(local.x || 1);
    },
    gait(at, brisk, lean) {
      // coming to a stop: the jelly runs on for a moment
      if (pace > 0.5 && brisk <= 0.5) {
        squash.impulse(-2.6);
        jelly.wobble.value = Math.max(jelly.wobble.value, 0.7);
      }
      steps = at;
      pace = brisk;
      bank = lean;
    },
    leap(hard) {
      squash.impulse(hard ? -7 * hard : 5.5);
      jelly.wobble.value = Math.max(jelly.wobble.value, 0.5 + hard * 0.5);
      if (!hard) wide = 0.7;
    },
    surprise() {
      wide = 1;
    },
    chew() {
      squash.impulse(-2.4);
      jelly.wobble.value = Math.max(jelly.wobble.value, 0.35);
    },
    cheer(ok) {
      if (ok) {
        jumpT = 0;
        squash.impulse(-6);
        jelly.wobble.value = 1;
      } else {
        shakeT = 0;
        jelly.wobble.value = 0.6;
      }
    },
  };
}
