/**
 * The 🫧 bubble set: the two big bubbles on their dishes and the little twin pair, with the puzzle, cursor
 * and glow. Everything lives under `group`, laid out in its own coordinates (the scene places the group).
 */
import { CylinderGeometry, Group, Mesh, type Raycaster, Vector3 } from 'three/webgpu';
import { ball, disc, ring } from '../../engine/geo/shapes';
import { NumberLabel } from '../../engine/numbers/number-label';
import { createJelly, type Jelly } from '../../engine/physics/jelly';
import { type SoapMaterial, soapMaterial, toyMaterial } from '../../engine/tsl/materials';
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
/** Seconds the film takes to tear open, and when what is left of it is gone. */
const TEAR = 0.16;
const GONE = 0.22;
/** The side of a bubble the child touches. */
const FRONT = new Vector3(0, 0.15, 1);

/** The 3D text of one side: the atlas has no spaces and uses the ASCII minus. */
const sideLabel = (s: Side) => (s.op === null ? `${s.a}` : `${s.a}${s.op === '+' ? '+' : '-'}${s.b}`);

interface BubbleView {
  g: Group;
  body: Mesh;
  film: SoapMaterial;
  /** The living skin (Rust, D114). */
  skin: Jelly;
  /** Where it was and how fast, for the skin's inertia. */
  was: Vector3;
  speed: Vector3;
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
  dispose(): void;
}

export function createBubbleLane(world: RenderWorld, ctx: StageCtx, look: LaneLook): BubbleLane {
  const group = new Group();
  const soft = world.governor.tier !== 'low' && !ctx.reducedMotion;
  const views: BubbleView[] = look.soap.map((soap) => {
    const g = new Group();
    const film = soapMaterial(soap);
    const body = new Mesh(ball(1, 40), film.material);
    body.castShadow = true;
    const skin = createJelly('bubble', soft);
    skin.wear(body);
    // the number floats on the bubble's front, toward the child
    const label = new NumberLabel('', { size: 0.78, placeColors: true });
    label.position.set(0, 0, R + 0.12);
    const worth = new NumberLabel('', { size: 0.62, placeColors: true });
    worth.position.set(0, R + 0.55, 0.4);
    worth.visible = false;
    g.add(body, label, worth);
    const dish = soapDish(look.stand);
    group.add(g, dish);
    return { g, body, film, skin, was: new Vector3(), speed: new Vector3(), label, worth, dish };
  });
  // the twins: two little bubbles holding hands with "=" in front
  const twin = new Group();
  const twinFilm = soapMaterial('#ffd257');
  const twinSkin = createJelly('bubble', soft);
  for (const sx of [-1, 1]) {
    const b = new Mesh(ball(1, 32), twinFilm.material);
    b.scale.set(sx * TWIN_R, TWIN_R, TWIN_R); // one skin for both, mirrored: they wobble like twins
    twinSkin.wear(b);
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
  /** The next little draught that dents a floating bubble. */
  let draught = 1;
  const dir = new Vector3();
  const acc = new Vector3();
  const front = new Vector3();
  const skinOf = (id: number) => (id === TWIN ? twinSkin : views[id]?.skin);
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
          skinOf(state.picked ?? TWIN)?.poke(FRONT, 5); // the finger goes in, then the film tears
        } else if (wobbling) {
          for (const v of views) v.skin.poke(FRONT, 6.5);
          twinSkin.poke(FRONT, 6.5);
          audio.play('wrong.boing');
          audio.play('wrong.pfft', { delay: 0.1, pitch: 1.3 });
          audio.play('slide', { delay: 0.4, pitch: 1.3 });
        }
        lastPhase = phase;
      }
      const blow = Math.min(1, blowT / BLOW);
      const grow = ctx.reducedMotion ? 1 : 1 - (1 - blow) ** 3;
      if (soft && t > draught) {
        draught = t + 0.9 + Math.random() * 1.6;
        skinOf([LEFT, RIGHT, TWIN][Math.floor(Math.random() * 3)] as number)?.poke(
          dir.randomDirection(),
          1.5,
        );
      }
      // the film tears from the touch to the rim in a blink
      const tear = popping && !ctx.reducedMotion ? Math.min(1, Math.max(0, (e - 0.04) / TEAR)) : 0;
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
        const popped = popping && (state.picked === id || state.picked === TWIN) && e > GONE;
        v.g.visible = !popped;
        const mine = state.picked === id || state.picked === TWIN;
        v.film.tear.value = mine ? tear : 0;
        v.label.visible = !(popping && mine && tear > 0.5);
        // a soft squash-and-stretch while it floats; a big wobble after a wrong pick
        const plain = !ctx.reducedMotion && !v.skin.ready;
        const wob = plain && wobbling ? Math.sin(e * 14 + i) * 0.1 * Math.max(0, 1 - e / 1.8) : 0;
        const breathe = plain ? Math.sin(t * 2 + i) * 0.02 : 0;
        const glow = glowId === id && phase === 'play' ? 1 + Math.abs(Math.sin(t * 4)) * 0.08 : 1;
        const s = size * grow * glow * (cursorId === id ? 1.06 : 1) * (1 - whizz * 0.3);
        const b = R * s;
        v.body.scale.set(b * (1 + wob + breathe), b * (1 - wob - breathe), b);
        if (dt > 0) {
          // carried by the air: when it swings round, the film lags behind and stretches
          dir.copy(v.g.position).sub(v.was).divideScalar(dt);
          acc
            .copy(dir)
            .sub(v.speed)
            .divideScalar(dt * R);
          if (acc.length() > 45) acc.setLength(45);
          v.speed.copy(dir);
          v.was.copy(v.g.position);
          v.skin.step(dt, blow < 1 ? acc.set(0, 0, 0) : acc, 0);
        }
        // the number rides on the skin, at half its swing: always easy to read
        v.skin.front(front);
        v.label.position.set(0, 0, b * (1 + Math.max(-0.05, front.z)) + 0.12 * s);
        v.worth.position.y = (R + 0.55) * s;
        v.worth.visible = wobbling;
        if (glow > 1 && Math.floor(t * 6) % 4 === 0) {
          v.label.getWorldPosition(tmp);
          world.particles.emit('sparkle', tmp, 2);
        }
      });
      const tb = ctx.reducedMotion ? 0 : Math.sin(t * 1.9) * 0.08;
      twin.position.set(twinHome.x, twinHome.y + tb + (cursorId === TWIN ? 0.18 : 0), twinHome.z);
      const twinPopped = popping && state.picked === TWIN && e > GONE;
      twinFilm.tear.value = state.picked === TWIN ? tear : 0;
      eq.visible = !(state.picked === TWIN && tear > 0.5);
      twinSkin.step(dt, acc.set(0, 0, 0), 0);
      twin.visible = !twinPopped;
      const tg = glowId === TWIN && phase === 'play' ? 1 + Math.abs(Math.sin(t * 4)) * 0.1 : 1;
      twin.scale.setScalar(size * grow * tg * (cursorId === TWIN ? 1.1 : 1));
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
      if (id !== null && id !== cursorId) skinOf(id)?.poke(FRONT, 2.2);
      cursorId = id;
    },
    setGlow(id) {
      glowId = id;
    },
    dispose() {
      for (const v of views) v.skin.dispose();
      twinSkin.dispose();
    },
  };
}
