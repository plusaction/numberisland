/**
 * The 🫧 bubble set: the two big bubbles on their dishes and the little twin pair, with the puzzle, cursor
 * and glow. Everything lives under `group`, laid out in its own coordinates (the scene places the group).
 */
import { CylinderGeometry, Group, Mesh, type Raycaster, Vector3 } from 'three/webgpu';
import { ball, disc, ring } from '../../engine/geo/shapes';
import { NumberLabel } from '../../engine/numbers/number-label';
import { type JellyMaterial, jellyMaterial, toyMaterial } from '../../engine/tsl/materials';
import type { RenderWorld } from '../../engine/world';
import { audio } from '../../infra/audio/audio';
import { boxPoints, hitCylinder, hitId } from '../_shared/diorama';
import { celebrate } from '../_shared/fx';
import type { StageCtx } from '../_shared/module';
import {
  type BubblePuzzle,
  type BubbleState,
  LEFT,
  POP_TICKS,
  RIGHT,
  type Side,
  sideValue,
  TWIN,
  WOBBLE_TICKS,
} from './rules';

export const R = 1.7;
const HEIGHT = 2.9;
const TWIN_R = 0.5;
/** Seconds a new bubble takes to blow up. */
const BLOW = 0.45;

/** The 3D text of one side: the atlas has no spaces and uses the ASCII minus. */
const sideLabel = (s: Side) => (s.op === null ? `${s.a}` : `${s.a}${s.op === '+' ? '+' : '-'}${s.b}`);

interface BubbleView {
  g: Group;
  body: Mesh;
  jelly: JellyMaterial;
  label: NumberLabel;
  /** Its real worth, shown over the bubble after a wrong pick. */
  worth: NumberLabel;
  dish: Group;
}

function soapDish(color: string) {
  const g = new Group();
  const dish = new Mesh(disc(0.95, 0.16, 28), toyMaterial(color));
  dish.position.y = 0.1;
  dish.receiveShadow = true;
  dish.castShadow = true;
  const foam = new Mesh(disc(0.75, 0.06, 24), toyMaterial('#ffffff', { finish: 'matte' }));
  foam.position.y = 0.2;
  // the wand loop the bubble was blown from, standing up behind the dish
  const stick = new Mesh(new CylinderGeometry(0.04, 0.04, 0.9, 6), toyMaterial('#fffaf0'));
  stick.position.set(0, 0.6, -0.75);
  const loop = new Mesh(ring(0.26, 0.05), toyMaterial(color));
  loop.position.set(0, 1.15, -0.75);
  g.add(dish, foam, stick, loop);
  return g;
}

export interface LaneLook {
  soap: readonly string[];
  stand: string;
}

export interface BubbleLane {
  group: Group;
  /** Lay out for a tall (stacked) or wide screen; returns the lane-space points the camera must see. */
  layout(tall: boolean): { x: number; y: number; z: number }[];
  sync(state: BubbleState, dt: number, t: number): void;
  /** The tap under the pointer (LEFT / RIGHT / TWIN) or null. */
  hit(ray: Raycaster): number | null;
  screenPos(id: number, camera: RenderWorld['camera']): { x: number; y: number } | null;
  setCursor(id: number | null): void;
  setGlow(id: number | null): void;
}

export function createBubbleLane(world: RenderWorld, ctx: StageCtx, look: LaneLook): BubbleLane {
  const group = new Group();
  const views: BubbleView[] = look.soap.map((soap) => {
    const g = new Group();
    const jelly = jellyMaterial(soap);
    jelly.material.opacity = 0.78;
    const body = new Mesh(ball(R, 40), jelly.material);
    body.castShadow = true;
    // a soft white shine at the top left, like light on a soap film
    const shine = new Mesh(ball(0.32, 12), toyMaterial('#ffffff', { finish: 'satin' }));
    shine.scale.set(1, 0.6, 0.3);
    shine.position.set(-R * 0.48, R * 0.52, R * 0.62);
    shine.rotation.z = 0.6;
    body.add(shine);
    // the number floats on the bubble's front, toward the child
    const label = new NumberLabel('', { size: 0.78, placeColors: true });
    label.position.set(0, 0, R + 0.12);
    const worth = new NumberLabel('', { size: 0.62, placeColors: true });
    worth.position.set(0, R + 0.55, 0.4);
    worth.visible = false;
    g.add(body, label, worth);
    const dish = soapDish(look.stand);
    group.add(g, dish);
    return { g, body, jelly, label, worth, dish };
  });
  // the twins: two little bubbles holding hands with "=" in front
  const twin = new Group();
  const twinJelly = jellyMaterial('#ffe08a');
  twinJelly.material.opacity = 0.82;
  for (const sx of [-1, 1]) {
    const b = new Mesh(ball(TWIN_R, 24), twinJelly.material);
    b.position.x = sx * TWIN_R * 0.95;
    b.castShadow = true;
    twin.add(b);
  }
  const eq = new NumberLabel('=', { size: 0.62 });
  eq.position.set(0, 0, TWIN_R + 0.2);
  twin.add(eq);
  const twinDish = soapDish(look.stand);
  twinDish.scale.setScalar(0.6);
  group.add(twin, twinDish);

  const proxies: Mesh[] = [];
  const proxyOf = new Map<number, Mesh>();
  for (const [id, parent, r, h] of [
    [LEFT, views[0]?.g, R, R * 2.2],
    [RIGHT, views[1]?.g, R, R * 2.2],
    [TWIN, twin, TWIN_R * 2.1, TWIN_R * 2.6],
  ] as const) {
    if (!parent) continue;
    const p = hitCylinder(r, h, id);
    parent.add(p);
    proxies.push(p);
    proxyOf.set(id, p);
  }

  let size = 1;
  const homes = [new Vector3(), new Vector3()];
  const twinHome = new Vector3();

  let puzzleRef: BubblePuzzle | null = null;
  let cursorId: number | null = null;
  let glowId: number | null = null;
  /** Seconds since the current puzzle's bubbles were blown. */
  let blowT = 0;
  let lastPhase = 'play';
  const tmp = new Vector3();
  const posOf = (id: number) => (id === TWIN ? twin : (views[id]?.g ?? twin));

  return {
    group,
    layout(tall) {
      // a tall phone stacks the bubbles (first on top, second below) with the twins beside them: side by side
      // the two sums would have to share the narrow width and every number would shrink
      const gap = 2.7;
      size = tall ? 0.95 : 1;
      const boost = tall ? 1.6 : 1.2;
      const r = R * size;
      if (tall) {
        homes[0]?.set(-0.6, 2.3 + r * 2 + 0.35, -0.4);
        homes[1]?.set(-0.6, 2.3, 0.4);
        twinHome.set(2.3, 3.0, 1.2);
      } else {
        homes[0]?.set(-gap, HEIGHT, 0);
        homes[1]?.set(gap, HEIGHT, 0);
        twinHome.set(0, 1.0, 1.1);
      }
      views.forEach((v, i) => {
        const h = homes[i] as Vector3;
        v.dish.position.set(h.x, 0, h.z);
        v.dish.scale.setScalar(size);
        // the upper bubble floats free on a phone: only the lower one has a dish under it
        v.dish.visible = !(tall && i === 0);
        v.label.scale.setScalar(boost);
        v.worth.scale.setScalar(boost);
      });
      twinDish.position.set(twinHome.x, 0, twinHome.z);
      twinDish.visible = !tall;
      eq.scale.setScalar(boost);
      const top = (homes[0] as Vector3).y + r + 0.9;
      return tall
        ? [...boxPoints({ x: -0.6 - r - 0.5, y: 0, z: -1.2 }, { x: 3.1, y: top, z: 1.9 })]
        : [
            ...boxPoints({ x: -(gap + r + 0.3), y: 0, z: -1.2 }, { x: gap + r + 0.3, y: top, z: 1.9 }),
            ...boxPoints({ x: -1.2, y: 0, z: 1.0 }, { x: 1.2, y: 1.6, z: 2.0 }),
          ];
    },
    sync(state, dt, t) {
      blowT += dt;
      const p = state.puzzle;
      if (p !== puzzleRef) {
        puzzleRef = p;
        blowT = 0;
        if (p) {
          views.forEach((v, i) => {
            const side = p.sides[i] as Side;
            v.label.set(sideLabel(side));
            v.worth.set(sideValue(side));
          });
          if (!ctx.reducedMotion) audio.play('pop', { pitch: 1.4 });
        }
      }
      if (!p) return;
      const phase = state.phase;
      const popping = phase === 'pop';
      const wobbling = phase === 'wobble';
      const total = popping ? POP_TICKS : WOBBLE_TICKS;
      const e = popping || wobbling ? (total - state.phaseLeft) / 60 : 0;
      if (phase !== lastPhase) {
        if (popping) {
          audio.play('pop');
          audio.play('tada', { delay: 0.2 });
          posOf(state.picked ?? TWIN).getWorldPosition(tmp);
          celebrate(world, tmp, state.core.streak, false);
          world.particles.emit('sparkle', tmp, 40);
          world.particles.emit('droplet', tmp, 30); // the big bubble bursts into droplets (V2 5.1)
          world.particles.emit('droplet', tmp, 30);
        } else if (wobbling) {
          audio.play('wrong.boing');
          audio.play('wrong.pfft', { delay: 0.1, pitch: 1.3 });
          audio.play('slide', { delay: 0.4, pitch: 1.3 });
        }
        lastPhase = phase;
      }
      const blow = Math.min(1, blowT / BLOW);
      const grow = ctx.reducedMotion ? 1 : 1 - (1 - blow) ** 3;
      views.forEach((v, i) => {
        const id = i === 0 ? LEFT : RIGHT;
        const home = homes[i] as Vector3;
        const bob = ctx.reducedMotion ? 0 : Math.sin(t * 1.4 + i * 2.1) * 0.12;
        const lift = cursorId === id ? 0.22 : 0;
        v.g.position.set(home.x, home.y + bob + lift, home.z);
        // the wrong one lets some air out and whizzes round like a balloon, then hangs still to be read (V3 7.3)
        const whizz =
          wobbling && !ctx.reducedMotion && (state.picked === id || state.picked === TWIN) && e < 1
            ? Math.sin(e * Math.PI)
            : 0;
        if (whizz > 0) {
          v.g.position.x += Math.sin(e * 15) * 0.55 * whizz;
          v.g.position.y += (1 - Math.cos(e * 15)) * 0.32 * whizz;
        }
        const popped = popping && (state.picked === id || state.picked === TWIN) && e > 0.12;
        v.g.visible = !popped;
        // a soft squash-and-stretch while it floats; a big wobble after a wrong pick
        const wob =
          wobbling && !ctx.reducedMotion ? Math.sin(e * 14 + i) * 0.1 * Math.max(0, 1 - e / 1.8) : 0;
        const breathe = ctx.reducedMotion ? 0 : Math.sin(t * 2 + i) * 0.02;
        const glow = glowId === id && phase === 'play' ? 1 + Math.abs(Math.sin(t * 4)) * 0.08 : 1;
        const s = size * grow * glow * (cursorId === id ? 1.06 : 1) * (1 - whizz * 0.3);
        v.body.scale.set(s * (1 + wob + breathe), s * (1 - wob - breathe), s);
        v.label.position.z = (R + 0.12) * s;
        v.worth.position.y = (R + 0.55) * s;
        v.worth.visible = wobbling;
        v.jelly.wobble.value = wobbling ? 1 : 0.15;
        if (glow > 1 && Math.floor(t * 6) % 4 === 0) {
          v.label.getWorldPosition(tmp);
          world.particles.emit('sparkle', tmp, 2);
        }
      });
      const tb = ctx.reducedMotion ? 0 : Math.sin(t * 1.9) * 0.08;
      twin.position.set(twinHome.x, twinHome.y + tb + (cursorId === TWIN ? 0.18 : 0), twinHome.z);
      const twinPopped = popping && state.picked === TWIN && e > 0.12;
      twin.visible = !twinPopped;
      const tg = glowId === TWIN && phase === 'play' ? 1 + Math.abs(Math.sin(t * 4)) * 0.1 : 1;
      twin.scale.setScalar(size * grow * tg * (cursorId === TWIN ? 1.1 : 1));
      twinJelly.wobble.value = wobbling && state.picked === TWIN ? 1 : 0.2;
      for (const [id, px] of proxyOf) px.visible = phase === 'play' && posOf(id).visible;
    },
    hit: (ray) => hitId(proxies, ray),
    screenPos(id, camera) {
      if (id === TWIN) eq.getWorldPosition(tmp);
      else {
        const v = views[id];
        if (!v) return null;
        v.label.getWorldPosition(tmp);
      }
      const v = tmp.project(camera);
      return { x: v.x, y: v.y };
    },
    setCursor(id) {
      cursorId = id;
    },
    setGlow(id) {
      glowId = id;
    },
  };
}
