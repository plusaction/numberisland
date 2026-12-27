/**
 * Three, five and eight right answers in a row (v3.2): the whole place joins in, each island in its own way —
 * balloons, a rainbow of beads, hot-air balloons, a passing school of fish. It always comes at the same counts
 * (nothing drawn by chance), is never taken back, and stands behind the play top, so no number is covered.
 */
import {
  Color,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  type Object3D,
  type PerspectiveCamera,
  Quaternion,
  Vector3,
} from 'three/webgpu';
import { type IslandId, islandOf, type StageId } from '../../domain/stage/types';
import { markStatic, mergeStatic } from '../../engine/geo/merge';
import { releaseTree } from '../../engine/geo/release';
import { ball } from '../../engine/geo/shapes';
import { reefFish } from '../../engine/life/sea';
import { toyMaterial } from '../../engine/tsl/materials';
import { airBalloon } from './cloud-sea';

/** The same counts as the combo badge. */
export const SHOW_AT = [3, 5, 8] as const;
export const SHOW_S = 5;

/** 0 (no show), or 1–3: how big. Only when the count has just been reached. */
export function showLevel(before: number, now: number): 0 | 1 | 2 | 3 {
  if (now <= before) return 0;
  const i = SHOW_AT.indexOf(now as (typeof SHOW_AT)[number]);
  return i < 0 ? 0 : ((i + 1) as 1 | 2 | 3);
}

const CANDY = ['#ff8fa3', '#ffd166', '#7fd3f0', '#8ee6a8', '#c7b3ff', '#ffa94d'] as const;
/** Softer than the numbers' own colours: the bow is behind them, not beside them. */
const RAINBOW = ['#ff9fb4', '#ffc986', '#ffeb9c', '#a6e8b6', '#9ad4f8', '#cdb8fa'] as const;
const FISH = ['#ff9ec0', '#ffd76a', '#8fd8ff', '#b9a5ff', '#ffb27a'] as const;

/** Which show: an island's own, or pearls of air where the puzzle itself counts fish. */
export type ShowKind = IslandId | 'pearls';
export const showKind = (stage: StageId): ShowKind => (stage === 'shoal' ? 'pearls' : islandOf(stage));

/** One body's place on the screen (NDC), its size as a share of the screen's height, and its turn. */
export interface Spot {
  x: number;
  y: number;
  size: number;
  yaw: number;
  roll: number;
}

const ease = (k: number) => {
  const c = Math.min(1, Math.max(0, k));
  return c * c * (3 - 2 * c);
};
const frac = (n: number) => n - Math.floor(n);
/** Comes up small, stays, and leaves small again: no pop, no flash. */
const inOut = (t: number, from: number, to: number) => ease((t - from) / 0.45) * (1 - ease((t - to) / 0.5));

export const COUNTS: Record<ShowKind, readonly [number, number, number]> = {
  1: [8, 13, 20],
  2: [216, 216, 216], // a whole bow every time: half a rainbow is no prize
  3: [4, 6, 9],
  4: [8, 13, 20],
  pearls: [10, 16, 24],
};

/** Where body `i` of `n` is, `t` seconds in (pure: the same every time). */
export function spotAt(island: ShowKind, i: number, n: number, t: number, out: Spot): Spot {
  const h = frac(i * 0.618 + 0.13);
  if (island === 2) {
    const bands = RAINBOW.length;
    const b = i % bands;
    const per = Math.max(1, Math.ceil(n / bands) - 1);
    const k = Math.floor(i / bands) / per;
    const a = Math.PI * (1 - k);
    out.x = Math.cos(a) * (0.95 - b * 0.062);
    out.y = -0.25 + Math.sin(a) * (1.16 - b * 0.1);
    out.size = 0.062 * inOut(t, 0.1 + k * 1.3, SHOW_S - 0.95 + b * 0.05);
    out.yaw = 0;
    out.roll = 0;
    return out;
  }
  if (island === 4) {
    // two files cross over, one each way
    const way = i % 2 ? -1 : 1;
    const u = t / SHOW_S - (Math.floor(i / 2) / Math.max(1, n / 2)) * 0.42;
    out.x = way * (-1.25 + u * 4.3);
    out.y = 0.42 + (i % 2) * 0.26 + Math.sin(t * 2.1 + i * 0.9) * 0.05 + (h - 0.5) * 0.12;
    out.size = 0.1 + h * 0.04;
    out.yaw = (way * Math.PI) / 2 + Math.sin(t * 7 + i) * 0.16;
    out.roll = 0;
    return out;
  }
  const side = i % 2 ? 1 : -1;
  const late = (i / n) * 1.5;
  const u = (t - late) / (SHOW_S - 1.5);
  out.x = side * (0.5 + 0.46 * h) + Math.sin(t * 1.3 + i * 2) * 0.015;
  // quick in, lingering beside the sum, quick out: at one speed they were off the screen before a child looked
  out.y = -0.5 + (u + Math.sin(u * Math.PI * 2) * 0.13) * 1.95;
  out.size = (island === 3 ? 0.21 : 0.1) * (0.85 + frac(i * 0.37) * 0.35);
  out.yaw = i * 1.1 + t * 0.3;
  out.roll = Math.sin(t * 1.5 + i) * 0.1;
  return out;
}

/** A small party balloon, 1 tall, white: the instance colour paints it. */
function partyBalloon(): Group {
  const g = new Group();
  const m = toyMaterial('#ffffff', { finish: 'satin' });
  const orb = new Mesh(ball(0.38, 18), m);
  orb.scale.set(0.92, 1.12, 0.92);
  orb.position.y = 0.1;
  const knot = new Mesh(ball(0.06, 8), m);
  knot.position.y = -0.34;
  g.add(orb, knot);
  return g;
}

function bodies(island: ShowKind): { model: Group; tall: number; paint: readonly string[] | null } {
  if (island === 1) return { model: partyBalloon(), tall: 1, paint: CANDY };
  if (island === 3) return { model: airBalloon('#ff8fa3', '#fff3dc'), tall: 3.6, paint: null };
  if (island === 4) return { model: reefFish(1, '#d6d6d6', '#ffffff'), tall: 0.52, paint: FISH };
  const bead = new Group();
  bead.add(new Mesh(ball(0.5, 12), toyMaterial('#ffffff', { finish: 'satin' })));
  return { model: bead, tall: 1, paint: island === 'pearls' ? FISH : RAINBOW };
}

const m4 = new Matrix4();
const q = new Quaternion();
const roll = new Quaternion();
const pos = new Vector3();
const scl = new Vector3();
const dir = new Vector3();
const UP = new Vector3(0, 1, 0);
const FRONT = new Vector3(0, 0, 1);
const spot: Spot = { x: 0, y: 0, size: 0, yaw: 0, roll: 0 };

export interface StreakShow {
  start(level: 1 | 2 | 3): void;
  update(dt: number): void;
  readonly playing: boolean;
  dispose(): void;
}

export function streakShow(o: {
  root: Object3D;
  camera: PerspectiveCamera;
  island: ShowKind;
  low: boolean;
  calm: boolean;
}): StreakShow {
  let group: Group | null = null;
  let t = SHOW_S;
  let n = 0;
  const meshes: InstancedMesh[] = [];
  let tall = 1;
  /** Built the first time it is needed; one or two draws. */
  const build = () => {
    const b = bodies(o.island);
    tall = b.tall;
    const most = COUNTS[o.island][2];
    group = new Group();
    group.name = 'streak-show';
    markStatic(b.model);
    b.model.updateMatrixWorld(true);
    mergeStatic(b.model, { colors: b.paint === null || b.paint === FISH });
    const c = new Color();
    b.model.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      const im = new InstancedMesh(part.geometry, part.material as Material, most);
      if (b.paint)
        for (let i = 0; i < most; i++) im.setColorAt(i, c.set(b.paint[i % b.paint.length] as string));
      im.frustumCulled = false;
      im.raycast = () => {};
      meshes.push(im);
    });
    for (const im of meshes) group.add(im);
    o.root.add(group);
  };
  const place = () => {
    const cam = o.camera;
    cam.updateMatrixWorld();
    // the wall the show plays on: behind the middle of what the camera looks at
    dir.set(0, 0, -1).transformDirection(cam.matrixWorld);
    const reach = dir.y < -0.05 ? -cam.position.y / dir.y : 14;
    const wall = cam.position.z + dir.z * reach - 8;
    const high = 2 * Math.tan((cam.fov * Math.PI) / 360);
    for (let i = 0; i < n; i++) {
      // calm: everybody stands still, comes and goes gently
      spotAt(o.island, i, n, o.calm ? SHOW_S * 0.55 : t, spot);
      const show = o.calm ? inOut(t, 0.1, SHOW_S - 0.7) : 1;
      dir.set(spot.x, spot.y, 0.5).unproject(cam).sub(cam.position).normalize();
      const d = dir.z < -0.02 ? Math.min(60, (wall - cam.position.z) / dir.z) : 60;
      pos.copy(cam.position).addScaledVector(dir, d);
      const s = (spot.size * show * high * d) / tall;
      q.setFromAxisAngle(UP, spot.yaw).multiply(roll.setFromAxisAngle(FRONT, spot.roll));
      m4.compose(pos, q, scl.set(s, s, s));
      for (const im of meshes) im.setMatrixAt(i, m4);
    }
    for (const im of meshes) {
      im.count = n;
      im.instanceMatrix.needsUpdate = true;
    }
  };
  return {
    get playing() {
      return t < SHOW_S;
    },
    start(level) {
      if (!group) build();
      const full = COUNTS[o.island][level - 1] as number;
      n = o.low && o.island !== 3 && o.island !== 2 ? Math.ceil(full * 0.6) : full;
      t = 0;
      if (group) group.visible = true;
      place();
    },
    update(dt) {
      if (t >= SHOW_S) return;
      t += dt;
      if (t >= SHOW_S) {
        if (group) group.visible = false;
        return;
      }
      place();
    },
    dispose() {
      if (group) releaseTree(group);
      group = null;
      meshes.length = 0;
    },
  };
}
