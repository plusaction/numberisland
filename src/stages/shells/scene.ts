/**
 * 🐚 조개 가족 diorama (V3 5.2): a big scallop with a face stands behind a tray with three nests and the signs
 * between them (□ − □ = □). The pearls wait in front, each with its number; a touched pearl hops into the next
 * nest. A true sentence goes up on the shell; with both of them the shell claps. Not true: it shuts, and "퉤" —
 * the pearls fly back. Every pearl is a ball with a number; colour says nothing here (P9).
 */
import { CylinderGeometry, Group, Mesh, TorusGeometry, Vector3 } from 'three/webgpu';
import { HitStop, Spring, squashScale } from '../../engine/fx/juice';
import { bakeParts } from '../../engine/geo/merge';
import { ball, roundedBox } from '../../engine/geo/shapes';
import { eyes } from '../../engine/life/eyes';
import { scallop } from '../../engine/life/sea';
import { NumberLabel } from '../../engine/numbers/number-label';
import { toyMaterial } from '../../engine/tsl/materials';
import type { RenderWorld } from '../../engine/world';
import { audio } from '../../infra/audio/audio';
import type { PointerInfo } from '../../scenes/common/controller';
import { boxPoints, disposeTree, fitCameraToPoints, hitId, hitSphere, stageCamera } from '../_shared/diorama';
import { celebrate } from '../_shared/fx';
import { juiceKit } from '../_shared/juice-kit';
import type { StageCtx, StageScene } from '../_shared/module';
import { reefStage } from '../_shared/reef';
import { dressShells, SHELLS_LOOKS, type ShellsLook } from './maps';
import { type ShellsAction, type ShellsPuzzle, type ShellsState, SLOTS, SPIT_TICKS } from './rules';

const PEARL_R = 0.52;
const NEST = 2.15;
const TRAY_Z = 0.15;
const TRAY_Y = 0.42;
/** The upright half leans back a little; shut it lies over the lower one. */
const OPEN = -1.78;
const SHUT = -0.16;
const SHELL_SCALE = 3.1;

export function createShellsScene(world: RenderWorld, ctx: StageCtx): StageScene<ShellsState, ShellsAction> {
  const root = new Group();
  root.name = 'stage-shells';
  world.scene.add(root);
  stageCamera(world, 11.5, 7, 40, 0.8);
  const env = reefStage(world, root, ctx, 'shells', SHELLS_LOOKS);
  const look = env.look as ShellsLook;
  dressShells(env.map, root, env.life);
  const juice = juiceKit(ctx, world.camera);

  // ── the shell: a lower half on the sand, an upper half on a hinge, a face in between
  const shell = new Group();
  shell.position.set(0, 0.32, -2.5);
  root.add(shell);
  const lower = scallop(look.shell, look.rib);
  lower.scale.set(SHELL_SCALE * 0.86, SHELL_SCALE, SHELL_SCALE * 0.5);
  const upper = scallop(look.shell, look.rib);
  upper.scale.set(SHELL_SCALE, SHELL_SCALE, SHELL_SCALE * 0.98);
  upper.rotation.x = OPEN;
  const face = new Group();
  const cushion = new Mesh(ball(0.62, 22), toyMaterial('#ff8fa0', { finish: 'satin' }));
  cushion.scale.set(1.5, 0.62, 0.8);
  cushion.position.set(0, 0.24, 0.55);
  face.add(cushion);
  eyes(face, 0.62, 0.82, 0.3, 0.17, 0.46);
  const smile = new Mesh(new TorusGeometry(0.13, 0.035, 8, 18, Math.PI), toyMaterial('#c94f68'));
  smile.rotation.z = Math.PI;
  smile.position.set(0, 0.4, 1.03);
  face.add(smile);
  shell.add(lower, upper, bakeParts(face));
  shell.traverse((o) => {
    o.castShadow = true;
    o.receiveShadow = true;
  });
  // the finished sentences, one above the other on the upright half
  const lines = [0, 1].map((i) => {
    const l = new NumberLabel('', { size: 0.56, placeColors: true });
    l.position.set(0, 2.2 - i * 0.8, 0.3);
    l.visible = false;
    shell.add(l);
    return { l, pop: new Spring(0, 220, 13) };
  });

  // ── the sentence tray: three nests and two signs
  const tray = new Group();
  tray.position.set(0, 0, TRAY_Z);
  root.add(tray);
  const bar = new Mesh(
    roundedBox(NEST * 2 + 1.75, 0.34, 1.45, 0.17),
    toyMaterial(look.tray, { finish: 'satin' }),
  );
  bar.position.y = 0.17;
  tray.add(bar);
  for (let i = 0; i < SLOTS; i++) {
    const x = (i - 1) * NEST;
    const cup = new Mesh(new CylinderGeometry(0.52, 0.52, 0.03, 28), toyMaterial('#fffaf0'));
    cup.position.set(x, 0.35, 0);
    const rim = new Mesh(new TorusGeometry(0.56, 0.07, 10, 32), toyMaterial('#ffffff', { finish: 'satin' }));
    rim.rotation.x = Math.PI / 2;
    rim.position.set(x, 0.36, 0);
    tray.add(cup, rim);
  }
  tray.traverse((o) => {
    o.castShadow = true;
    o.receiveShadow = true;
  });
  bakeParts(tray);
  const sign = new NumberLabel('-', { size: 1.05, badge: false });
  sign.position.set(-NEST / 2, 0.55, 0.15);
  const equal = new NumberLabel('=', { size: 1.05, badge: false });
  equal.position.set(NEST / 2, 0.55, 0.15);
  tray.add(sign, equal);
  // where the next pearl goes: a soft ring that breathes
  const next = new Mesh(
    new TorusGeometry(0.68, 0.055, 10, 34),
    toyMaterial('#ff7a3d', { finish: 'satin', rimStrength: 0.7 }),
  );
  next.rotation.x = Math.PI / 2;
  next.position.y = 0.4;
  tray.add(next);

  // an empty plate asks for its number: "? − ? = ?" (the sum above is whole, so nothing else said what to do)
  const asks = [-1, 0, 1].map((k) => {
    const l = new NumberLabel('?', { size: 0.62 });
    l.position.set(k * NEST, 0.55, 0.15);
    tray.add(l);
    return l;
  });

  // ── the pearls
  const TINT = ['#fff3f8', '#f1f6ff', '#fff9e8', '#f2fff4'] as const;
  const proxies: Mesh[] = [];
  const pearls = TINT.map((hex, i) => {
    const group = new Group();
    group.userData.press = true;
    const body = new Mesh(ball(PEARL_R, 28), toyMaterial(hex, { rimStrength: 0.5 }));
    body.castShadow = true;
    const label = new NumberLabel(0, { size: 0.6, placeColors: true });
    label.centreOn(0, 0, 0, PEARL_R + 0.12);
    const proxy = hitSphere(PEARL_R * 1.35, i);
    proxies.push(proxy);
    group.add(body, label, proxy);
    root.add(group);
    return { group, label, from: new Vector3(), at: new Vector3(), k: 1, dest: new Vector3() };
  });

  const hitStop = new HitStop();
  const hop = new Spring(0, 220, 10);
  const lid = new Spring(OPEN, 150, 13);
  let puzzleRef: ShellsPuzzle | null = null;
  let tall: boolean | null = null;
  let homeZ = 2.2;
  let cursorId: number | null = null;
  let glowId: number | null = null;
  let t = 0;
  const tmp = new Vector3();
  const want = new Vector3();

  const fitView = () => {
    const now = world.camera.aspect < 0.8;
    if (now === tall) return;
    tall = now;
    homeZ = now ? 2.75 : 2.1;
    fitCameraToPoints(
      world,
      [
        ...boxPoints({ x: -3.1, y: 0, z: -3 }, { x: 3.1, y: 3.35, z: -2.2 }),
        ...boxPoints({ x: -3.1, y: 0, z: -0.6 }, { x: 3.1, y: 0.8, z: now ? 3.4 : 2.75 }),
      ],
      now ? 40 : 33,
      now ? { top: 0.2, bottom: 0.15, side: 0.03 } : { top: 0.2, bottom: 0.14, side: 0.03 },
    );
  };

  return {
    sync(state, prev, dt) {
      env.update(dt);
      const vdt = hitStop.filter(juice.step(state, prev, dt));
      t += vdt;
      const p = state.puzzle;
      if (!p) return;
      fitView();
      const fresh = p !== puzzleRef;
      if (fresh) {
        puzzleRef = p;
        sign.set(p.op);
        pearls.forEach((q, i) => {
          const v = p.pearls[i];
          q.group.visible = v !== undefined;
          if (v !== undefined) q.label.set(v);
        });
      }
      const same = prev && prev.puzzle === p;
      if (
        same &&
        state.placed.length !== prev.placed.length &&
        state.phase === 'play' &&
        prev.phase === 'play'
      )
        audio.play('pop', { pitch: state.placed.length > prev.placed.length ? 1.15 : 0.9 });
      if (same && prev.phase !== state.phase) {
        shell.getWorldPosition(tmp).setY(3);
        if (state.phase === 'first') {
          audio.play('correct');
          world.particles.emit('sparkle', tmp, 26);
          hop.impulse(5);
        } else if (state.phase === 'family') {
          audio.play('tada', { delay: 0.15 });
          celebrate(world, tmp, state.core.streak, false);
          env.cheer({ x: 0, z: -3.9 });
          hop.impulse(8);
        } else if (state.phase === 'spit') {
          audio.play('wrong.pfft');
          hitStop.trigger(50);
        } else if (state.phase === 'twice') {
          audio.play('zombie.nope');
          hop.impulse(3);
        }
      }

      // pearls: at home in front, or in their nest; every move is one hop
      const n = p.pearls.length;
      const held = state.phase === 'spit' && state.phaseLeft < SPIT_TICKS * 0.66 ? [] : state.placed;
      pearls.forEach((q, i) => {
        if (!q.group.visible) return;
        const slot = held.indexOf(i);
        if (slot >= 0) want.set((slot - 1) * NEST, TRAY_Y + PEARL_R * 0.8, TRAY_Z);
        else want.set((i - (n - 1) / 2) * (n > 3 ? 1.6 : 1.9), PEARL_R, homeZ);
        if (fresh) {
          q.at.copy(want);
          q.dest.copy(want);
          q.k = 1;
        } else if (q.dest.distanceToSquared(want) > 1e-4) {
          q.from.copy(q.at);
          q.dest.copy(want);
          q.k = 0;
        }
        q.k = Math.min(1, q.k + vdt * (ctx.reducedMotion ? 8 : 3.4));
        const e = q.k * q.k * (3 - 2 * q.k);
        q.at.lerpVectors(q.from, q.dest, q.k < 1 ? e : 1);
        q.group.position.copy(q.at);
        q.group.position.y += Math.sin(q.k * Math.PI) * (ctx.reducedMotion ? 0.2 : 0.95) * (q.k < 1 ? 1 : 0);
        const glow = glowId === i ? 1 + Math.abs(Math.sin(t * 4)) * 0.12 : 1;
        q.group.scale.setScalar((cursorId === i ? 1.12 : 1) * glow);
      });
      asks.forEach((l, k) => {
        l.visible = state.phase === 'play' && k >= state.placed.length;
      });
      next.visible = state.phase === 'play' && state.placed.length < SLOTS;
      next.position.x = (state.placed.length - 1) * NEST;
      next.scale.setScalar(1 + (ctx.reducedMotion ? 0 : Math.sin(t * 3.2) * 0.05));

      lines.forEach((line, i) => {
        const m = state.made[i];
        line.pop.target = m ? 1 : 0;
        if (m) line.l.set(`${m[0]}${p.op}${m[1]}=${m[2]}`);
        else if (fresh) line.pop.value = 0;
        const s = line.pop.update(vdt);
        line.l.visible = s > 0.05;
        line.l.scale.setScalar(Math.max(0.01, s));
      });

      // the shell: breathing; it claps for a family and shuts to spit
      const e = SPIT_TICKS - state.phaseLeft;
      lid.target = state.phase === 'spit' && e < SPIT_TICKS * 0.34 ? SHUT : OPEN;
      if (state.phase === 'family' && !ctx.reducedMotion) lid.target = OPEN + Math.abs(Math.sin(t * 7)) * 0.3;
      upper.rotation.x = Math.max(OPEN - 0.12, Math.min(SHUT, lid.update(vdt)));
      const sq = squashScale(hop.update(vdt) * 0.14);
      shell.scale.set(sq.x, sq.y, sq.z);
      if (!ctx.reducedMotion) shell.rotation.y = Math.sin(t * 0.6) * 0.06;
    },
    pointer(ptr: PointerInfo, state, emit) {
      if (ptr.type !== 'down' || state.phase !== 'play') return;
      const id = hitId(proxies.slice(0, state.puzzle?.pearls.length ?? 0), ptr.raycaster);
      if (id !== null) emit({ t: 'pearl', id });
    },
    screenPos(_s, id) {
      const q = pearls[id];
      if (!q) return null;
      q.group.getWorldPosition(tmp);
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
