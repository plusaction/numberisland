/**
 * 🐠 물고기 떼 길 diorama (V3 5.2): three coral gates in a row and the shoals in front of them — really as many
 * fish as the story says, up to ninety-nine. The second shoal comes in, or turns to leave, or waits beside the
 * first. A gate carries a sentence, later a number; the shoal swims through the gate the child opens. Red fish
 * are round with bands and blue ones long and plain, and each shoal has its number over it (P9).
 */
import { Group, InstancedMesh, Matrix4, Mesh, Quaternion, TorusGeometry, Vector3 } from 'three/webgpu';
import { HitStop, Spring, squashScale } from '../../engine/fx/juice';
import { bakeParts } from '../../engine/geo/merge';
import { ball, roundedBox } from '../../engine/geo/shapes';
import { reefFish } from '../../engine/life/sea';
import { badgeWidth, NumberLabel } from '../../engine/numbers/number-label';
import { toyMaterial } from '../../engine/tsl/materials';
import type { RenderWorld } from '../../engine/world';
import { audio } from '../../infra/audio/audio';
import type { PointerInfo } from '../../scenes/common/controller';
import { boxPoints, disposeTree, fitCameraToPoints, hitId, hitSphere, stageCamera } from '../_shared/diorama';
import { celebrate } from '../_shared/fx';
import { juiceKit } from '../_shared/juice-kit';
import type { StageCtx, StageScene } from '../_shared/module';
import { reefStage } from '../_shared/reef';
import { dressShoal, SHOAL_LOOKS, type ShoalLook } from './maps';
import {
  HOME_TICKS,
  LOST_TICKS,
  type ShoalAction,
  type ShoalPuzzle,
  type ShoalState,
  TOLD_TICKS,
} from './rules';

const GATE_X = 2.75;
const GATE_Z = -1.7;
/** Seconds until a shoal at the wrong gate bumps into it. */
const BONK = 0.45;
/** Middle of the heart the shoal draws after a right answer. */
const HEART_Z = 1.25;
const SIGN_Y = 1.72;
const SIGN_SIZE = 0.66;
/** More fish than a child can count: the shoal is just "many" and its number says how many. */
const MOST = 99;

const smooth = (k: number) => {
  const x = Math.max(0, Math.min(1, k));
  return x * x * (3 - 2 * x);
};

export function createShoalScene(world: RenderWorld, ctx: StageCtx): StageScene<ShoalState, ShoalAction> {
  const root = new Group();
  root.name = 'stage-shoal';
  world.scene.add(root);
  stageCamera(world, 11.5, 7, 40, 0.8);
  const env = reefStage(world, root, ctx, 'shoal', SHOAL_LOOKS);
  const look = env.look as ShoalLook;
  dressShoal(env.map, root);
  const juice = juiceKit(ctx, world.camera);

  // ── three gates: a coral arch each, with a board for the sentence or the number
  const proxies: Mesh[] = [];
  const gates = [0, 1, 2].map((i) => {
    const group = new Group();
    group.userData.press = true;
    group.position.set((i - 1) * GATE_X, 0, GATE_Z);
    const arch = new Group();
    const bow = new Mesh(new TorusGeometry(0.95, 0.17, 12, 34, Math.PI), toyMaterial(look.gate));
    bow.position.y = 0.55;
    arch.add(bow);
    for (const s of [-1, 1]) {
      const leg = new Mesh(roundedBox(0.36, 0.7, 0.36, 0.15), toyMaterial(look.gate));
      leg.position.set(s * 0.95, 0.3, 0);
      arch.add(leg);
      for (let k = 0; k < 3; k++) {
        const a = 0.35 + k * 0.42;
        const knob = new Mesh(ball(0.13, 12), toyMaterial(look.knob, { finish: 'satin' }));
        knob.position.set(s * Math.cos(a) * 1.02, 0.55 + Math.sin(a) * 1.02, 0.12);
        arch.add(knob);
      }
    }
    arch.traverse((o) => {
      o.castShadow = true;
      o.receiveShadow = true;
    });
    bakeParts(arch);
    const label = new NumberLabel('', { size: SIGN_SIZE, placeColors: true });
    label.position.set(0, SIGN_Y, 0.32);
    const proxy = hitSphere(1.36, i);
    proxy.position.y = 1.35;
    proxies.push(proxy);
    group.add(arch, label, proxy);
    root.add(group);
    return {
      group,
      arch,
      label,
      /** The sign's own scale: long sentences are drawn smaller. */
      fit: 1,
      pop: new Spring(1, 200, 13),
      hop: new Spring(0, 220, 10),
      shut: new Spring(0, 160, 15),
    };
  });

  // ── the shoals: one baked fish each, drawn many times
  const school = (color: string, band: string) => {
    const model = reefFish(1, color, band);
    const parts: InstancedMesh[] = [];
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
      const m = new InstancedMesh(geo, o.material, MOST);
      m.count = 0;
      m.frustumCulled = false;
      m.castShadow = true;
      root.add(m);
      parts.push(m);
    });
    const tag = new NumberLabel(1, { size: 0.62, placeColors: true });
    root.add(tag);
    return { parts, tag, pop: new Spring(0, 200, 14), n: 0, at: new Vector3() };
  };
  const red = school('#ff6b63', '#ffd98a');
  const blue = school('#4f9dff', '#4f9dff');
  const dim = [new Vector3(1, 1, 1), new Vector3(0.72, 0.62, 1.12)];

  const hitStop = new HitStop();
  let puzzleRef: ShoalPuzzle | null = null;
  let foundRef = false;
  let tall: boolean | null = null;
  let cursorId: number | null = null;
  let glowId: number | null = null;
  let t = 0;
  /** Seconds since the story began (the second shoal's entrance). */
  let told = 0;
  const m4 = new Matrix4();
  const quat = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const lean = new Quaternion();
  const ahead = new Vector3(0, 0, 1);
  const pos = new Vector3();
  const scale = new Vector3();
  const tmp = new Vector3();

  const fitView = () => {
    const now = world.camera.aspect < 0.8;
    if (now === tall) return;
    tall = now;
    fitCameraToPoints(
      world,
      [
        ...boxPoints({ x: -4, y: 0, z: GATE_Z - 0.2 }, { x: 4, y: 2.15, z: GATE_Z + 0.4 }),
        ...boxPoints({ x: -3.7, y: 0, z: 0 }, { x: 3.7, y: 1.4, z: 3 }),
      ],
      now ? 42 : 30,
      now ? { top: 0.24, bottom: 0.15, side: 0.02 } : { top: 0.25, bottom: 0.09, side: 0.03 },
    );
  };

  /** Where fish `i` of `n` waits: rows of five in small stories, rows of ten (a ten to see) in the others. */
  const spot = (i: number, n: number, cx: number, few: boolean, out: Vector3) => {
    const cols = few ? 5 : 10;
    const gap = 3.3 / cols;
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, n - row * cols);
    const rows = Math.ceil(n / cols);
    return out.set(
      cx + ((i % cols) - (inRow - 1) / 2) * gap,
      0.45 + (rows - 1 - row) * (few ? 0.12 : 0.07),
      2.5 - (rows - 1 - row) * (few ? 0.75 : 0.3) - (rows < 3 ? 0.5 : 0),
    );
  };

  return {
    sync(state, prev, dt) {
      env.update(dt);
      const vdt = hitStop.filter(juice.step(state, prev, dt));
      t += vdt;
      told += vdt;
      const p = state.puzzle;
      if (!p) return;
      fitView();
      const fresh = p !== puzzleRef;
      if (fresh || foundRef !== state.found) {
        if (fresh) {
          told = 0;
          red.n = Math.min(MOST, p.a);
          blue.n = Math.min(MOST, p.b);
          red.tag.set(p.a);
          blue.tag.set(p.b);
          red.pop.value = 0;
          blue.pop.value = 0;
        }
        puzzleRef = p;
        foundRef = state.found;
        gates.forEach((g, i) => {
          const s = p.sentences[i];
          const v = p.answers[i];
          const text = state.found && v ? String(v.value) : s ? `${s.a}${s.op}${s.b}` : '';
          if (text) g.label.set(text);
          // three long sentences (1300 + 600) share the width of the row; on a narrow phone the middle one
          // stands higher, as the digits may not get smaller there
          g.fit = Math.min(1, (GATE_X * 0.95) / badgeWidth(text.length, SIGN_SIZE));
          const crowded = text.length > 5 && world.camera.aspect < 0.8;
          g.label.position.y = SIGN_Y + (crowded && i === 1 ? 0.8 : 0);
          g.pop.value = 0.3;
        });
      }
      const same = prev && prev.puzzle === p;
      if (same && prev.phase !== state.phase) {
        const g = gates[state.gate ?? 1];
        g?.group.getWorldPosition(tmp).setY(1.4);
        if (state.phase === 'told') {
          audio.play('correct');
          world.particles.emit('sparkle', tmp, 26);
          g?.pop.impulse(3);
          g?.hop.impulse(6);
        } else if (state.phase === 'home') {
          audio.play('tada', { delay: 0.2 });
          g?.hop.impulse(8);
          celebrate(world, tmp, state.core.streak, false);
          env.cheer({ x: tmp.x, z: GATE_Z });
        } else if (state.phase === 'lost') {
          audio.play('wrong.boing', { delay: BONK });
          audio.play('wrong.pfft', { delay: BONK + 0.15 });
          hitStop.trigger(50);
        }
      }

      // ── the story in fish: who is where, and which way they look
      const act = state.phase === 'told' ? smooth(1 - state.phaseLeft / TOLD_TICKS) : state.found ? 1 : 0;
      const enter = ctx.reducedMotion ? 1 : smooth(told / 1.1);
      const enterB = ctx.reducedMotion ? 1 : smooth((told - 0.9) / 1.2);
      const few = p.a <= 10 && p.b <= 10;
      const apart = few ? 1.85 : 1.95;
      // leaving: the first shoal is what stays, the second (same colour) is what goes
      const leaving = p.kind === 'leave';
      const nA = leaving ? Math.min(MOST, p.a - p.b) : red.n;
      const heads = Math.max(1, leaving ? nA : nA + blue.n);
      const trip =
        state.phase === 'home'
          ? 1 - state.phaseLeft / HOME_TICKS
          : state.phase === 'lost'
            ? 1 - state.phaseLeft / LOST_TICKS
            : 0;
      const gx = ((state.gate ?? 1) - 1) * GATE_X;
      const draw = (who: 0 | 1) => {
        // the second shoal of "8, 5 more came" and "5 went away" has the first one's colour
        const second = who === 1;
        const s = second && (p.kind === 'whole' || p.kind === 'more') ? blue : red;
        const base = second && s === red ? nA : 0;
        const n = second ? blue.n : nA;
        const room = MOST - base;
        const size = dim[s === blue ? 1 : 0] as Vector3;
        const cx = second ? apart : -apart;
        for (let i = 0; i < Math.min(n, room); i++) {
          spot(i, n, cx, few, pos);
          let turn = second ? -Math.PI / 2 : Math.PI / 2;
          let dizzy = 0;
          if (p.kind === 'join' && second) pos.x += (1 - enterB) * 6;
          else if (leaving && second) {
            turn = enterB > 0.02 ? Math.PI / 2 : turn;
            pos.x += enterB * 0.5 + act * 7;
          } else pos.x += (second ? 1 : -1) * (1 - enter) * 6;
          // the two become one shoal once the sentence is found
          if (p.kind === 'join' || p.kind === 'whole') pos.x += (second ? -1 : 1) * act * 0.32;
          const wave = ctx.reducedMotion ? 0 : Math.sin(t * 2.2 + i * 1.3 + who) * 0.045;
          pos.y += wave;
          if (trip > 0 && !(leaving && second)) {
            // through the gate one after another; home goes on into the blue, lost turns round behind the gate
            const lag = (i / Math.max(1, n)) * 0.18 + (second ? 0.1 : 0);
            const home = state.phase === 'home';
            const k = home
              ? smooth((trip - lag) / 0.7)
              : smooth(Math.sin(Math.min(1, trip * 1.05) * Math.PI) * 1.25 - lag);
            const jx = (((i * 0.618) % 1) - 0.5) * 0.85;
            const jy = (((i * 0.381 + 0.2) % 1) - 0.5) * 0.6;
            if (k < 0.55) {
              const u = smooth(k / 0.55);
              pos.lerp(tmp.set(gx + jx, 0.85 + jy, home ? GATE_Z : GATE_Z + 0.55), u);
            } else {
              const u = (k - 0.55) / 0.45;
              if (home) {
                // round and back through the gate: the whole shoal draws a heart on the open sand
                const h = (((second ? nA : 0) + i) / heads) * Math.PI * 2;
                const inner = i % 3 === 2 && n > 14 ? 0.62 : 1;
                const hx = 16 * Math.sin(h) ** 3;
                const hy = 13 * Math.cos(h) - 5 * Math.cos(2 * h) - 2 * Math.cos(3 * h) - Math.cos(4 * h);
                pos.set(gx + jx, 0.85 + jy, GATE_Z);
                pos.lerp(tmp.set(hx * 0.095 * inner, 0.7, HEART_Z - hy * 0.095 * inner), smooth(u));
                pos.y += Math.sin(u * Math.PI) * 0.25;
              } else {
                // bonk! the gate is shut: they bounce off it and drift about, dizzy (V3 7.3)
                pos.set(
                  gx + jx * (1 + u * 2.4),
                  0.85 + jy * (1 + u * 0.8) + Math.sin(u * Math.PI) * 0.35,
                  GATE_Z + 0.55 + u * (0.7 + ((i * 0.733) % 1) * 1.1),
                );
                dizzy = u;
              }
            }
            const going = home || trip < 0.5;
            turn =
              home && k > 0.55
                ? Math.PI * (1 - smooth((k - 0.55) / 0.3))
                : k > 0.02
                  ? (going ? Math.PI : 0) + (going ? 1 : -1) * wave * 4
                  : turn;
          }
          const big = few ? 1.06 : 0.55;
          quat.setFromAxisAngle(up, turn + wave * 1.5 + (ctx.reducedMotion ? 0 : dizzy * (t * 7 + i)));
          // on its side while its head spins
          if (dizzy > 0) quat.multiply(lean.setFromAxisAngle(ahead, dizzy * (i % 2 ? 1 : -1) * 1.1));
          m4.compose(pos, quat, scale.copy(size).multiplyScalar(big));
          for (const part of s.parts) part.setMatrixAt(base + i, m4);
        }
        return { s, last: base + Math.min(n, room) };
      };
      const one = draw(0);
      const two = draw(1);
      red.parts.forEach((m) => {
        m.count = Math.max(one.last, two.s === red ? two.last : 0);
        m.instanceMatrix.needsUpdate = true;
      });
      blue.parts.forEach((m) => {
        m.count = two.s === blue ? two.last : 0;
        m.instanceMatrix.needsUpdate = true;
      });

      // the number of each shoal stands before it while the story is told
      const still = trip === 0 && !state.found; // later the sentence has them, and the gates carry numbers
      const tags = [
        { q: red, x: leaving ? 0 : -apart, on: enter > 0.8 },
        { q: blue, x: apart, on: enterB > 0.8 && !(leaving && act > 0) },
      ];
      for (const { q, x, on } of tags) {
        q.pop.target = on && still && !(leaving && q === red && act > 0) ? 1 : 0;
        const k = q.pop.update(vdt);
        q.tag.visible = k > 0.05;
        q.tag.scale.setScalar(Math.max(0.01, k));
        // in front of its fish, on the open sand: over them it leaned on a gate's post and read as the gate's (V3.1)
        q.tag.position.set(x, 0.42, few ? 3.45 : 3.3);
      }

      const open = state.phase === 'pick' || state.phase === 'last';
      gates.forEach((g, i) => {
        const tried = state.tried.includes(i) && state.phase !== 'lost';
        g.shut.target = tried ? 1 : 0;
        const shut = g.shut.update(vdt);
        const glow = glowId === i && !ctx.reducedMotion ? Math.abs(Math.sin(t * 4)) * 0.09 : 0;
        g.pop.target = 1;
        const k = g.pop.update(vdt);
        g.label.visible = shut < 0.6 && (open || i === state.gate || state.phase === 'lost');
        g.label.scale.setScalar(Math.max(0.2, k) * (cursorId === i ? 1.14 : 1) * (1 + glow) * g.fit);
        // the right gate hops for joy; a tried one ducks
        const sq = squashScale(g.hop.update(vdt) * 0.12);
        g.arch.scale.set(sq.x, sq.y * (1 - shut * 0.45), sq.z);
      });
    },
    pointer(ptr: PointerInfo, state, emit) {
      if (ptr.type !== 'down' || (state.phase !== 'pick' && state.phase !== 'last')) return;
      const id = hitId(proxies, ptr.raycaster);
      if (id !== null && !state.tried.includes(id)) emit({ t: 'gate', id });
    },
    screenPos(_s, id) {
      const g = gates[id];
      if (!g) return null;
      const v = g.group.getWorldPosition(tmp).setY(1.4).project(world.camera);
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
