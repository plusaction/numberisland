/**
 * An island in its festival outfit (V3 3.5, D103): the ground, the crown, the bushes and the meadow change colour,
 * a few big props and a scatter of small ones stand in the free places, and petals, leaves or snow drift down.
 * Loaded only when an island wears a season. Draws: one mesh of props, one instanced mesh of falling bits.
 */
import {
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicNodeMaterial,
  Quaternion,
  Vector3,
} from 'three/webgpu';
import type { SeasonId } from '../../domain/festival';
import type { Rng } from '../../domain/rng/rng';
import type { IslandId } from '../../domain/stage/types';
import { markStatic, mergeStatic } from '../../engine/geo/merge';
import { ball, capsule } from '../../engine/geo/shapes';
import { PALETTE } from '../../engine/palette';
import { toyMaterial } from '../../engine/tsl/materials';
import type { Obstacle } from './wander';

export interface SeasonLook {
  ground: string;
  /** Crown colour; null keeps the island's own (snow only lies on top of it). */
  crown: string | null;
  bush: readonly string[];
  /** Meadow blades lean toward this colour. */
  blade: string;
}

/** Colours per season; the crown must differ from the island's own one (island 2 is pink, 3 is golden). */
export function seasonLook(season: SeasonId, island: IslandId): SeasonLook {
  if (season === 'spring')
    return {
      ground: '#b4e07f',
      crown: island === 2 ? '#ffe27a' : '#ffb0cd',
      bush: ['#ffb9d4', '#ffe08a', '#f7d3ff'],
      blade: '#8fdc6a',
    };
  if (season === 'autumn')
    return {
      ground: '#e2b45a',
      crown: '#ff9a52',
      bush: ['#f0a04a', '#d9683c', '#ecc04e'],
      blade: '#e0a03c',
    };
  // the two pastel islands are lit brighter: a white lawn would wash out there
  const ground = island === 1 ? '#dce8f7' : '#bdd2e8';
  return { ground, crown: null, bush: ['#f4f9ff', '#dbe9f7'], blade: '#c6dfec' };
}

/** One satin look for every part, so all props become one mesh. */
const satin = (hex: string) => toyMaterial(hex, { finish: 'satin' });
type Geo = ConstructorParameters<typeof Mesh>[0];
function part(
  g: Group,
  geo: Geo,
  hex: string,
  x: number,
  y: number,
  z: number,
  scale?: [number, number, number],
) {
  const m = new Mesh(geo, satin(hex));
  m.position.set(x, y, z);
  if (scale) m.scale.set(...scale);
  m.castShadow = true;
  g.add(m);
  return m;
}

const FLOWERS = ['#ff7fa8', '#ffd23f', '#ffffff', '#c49bff'] as const;

/** A flower as tall as the friend: a stalk, two leaves, eight petals round a smiling middle. */
function bigFlower(i: number): Group {
  const g = new Group();
  part(g, capsule(0.05, 0.75), '#4fae57', 0, 0.42, 0);
  for (const s of [-1, 1]) {
    const leaf = part(g, ball(0.16, 10), '#5fc463', s * 0.17, 0.3, 0, [1.2, 0.3, 0.6]);
    leaf.rotation.z = s * 0.6;
  }
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    part(
      g,
      ball(0.14, 10),
      FLOWERS[i % FLOWERS.length] as string,
      Math.cos(a) * 0.24,
      0.98 + Math.sin(a) * 0.24,
      0,
      [1, 1, 0.5],
    );
  }
  part(g, ball(0.17, 14), i % FLOWERS.length === 1 ? '#ff9a5c' : '#ffc93c', 0, 0.98, 0.05, [1, 1, 0.6]);
  for (const s of [-1, 1]) part(g, ball(0.022, 8), PALETTE.ink, s * 0.06, 1.01, 0.155);
  return g;
}
function tulip(i: number): Group {
  const g = new Group();
  for (let k = 0; k < 3; k++) {
    const a = k * 2.1 + i;
    const x = Math.cos(a) * 0.11;
    const z = Math.sin(a) * 0.11;
    const h = 0.22 + (k % 2) * 0.07;
    part(g, new CylinderGeometry(0.014, 0.018, h, 6), '#4fae57', x, h / 2, z);
    part(g, ball(0.06, 10), FLOWERS[(i + k) % FLOWERS.length] as string, x, h + 0.04, z, [1, 1.35, 1]);
  }
  return g;
}
function pumpkin(): Group {
  const g = new Group();
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2;
    part(
      g,
      ball(0.2, 14),
      k % 2 ? '#ff8f3a' : '#f77f2a',
      Math.cos(a) * 0.17,
      0.24,
      Math.sin(a) * 0.17,
      [0.95, 1.15, 0.95],
    );
  }
  const stem = part(g, capsule(0.04, 0.12), '#5b8a3c', 0.01, 0.52, 0);
  stem.rotation.z = 0.25;
  return g;
}
function mushrooms(i: number): Group {
  const g = new Group();
  for (let k = 0; k < 2; k++) {
    const x = k * 0.15 - 0.07;
    const h = 0.13 + ((i + k) % 2) * 0.07;
    part(g, capsule(0.035, h * 0.6), '#fff3df', x, h / 2, k * 0.06);
    part(g, ball(0.09, 12), k ? '#e2603f' : '#d98a3c', x, h + 0.02, k * 0.06, [1, 0.62, 1]);
    part(g, ball(0.018, 6), '#fff3df', x + 0.035, h + 0.065, k * 0.06 + 0.03);
  }
  return g;
}
function snowman(i: number): Group {
  const g = new Group();
  part(g, ball(0.32, 18), '#ffffff', 0, 0.27, 0, [1, 0.92, 1]);
  part(g, ball(0.23, 18), '#ffffff', 0, 0.7, 0);
  for (const s of [-1, 1]) {
    part(g, ball(0.028, 8), PALETTE.ink, s * 0.08, 0.76, 0.205);
    const arm = part(g, new CylinderGeometry(0.014, 0.018, 0.34, 6), '#8a5a3c', s * 0.38, 0.46, 0);
    arm.rotation.z = s * -0.9;
  }
  const nose = part(g, new ConeGeometry(0.035, 0.16, 8), '#ff8f3a', 0, 0.7, 0.29);
  nose.rotation.x = Math.PI / 2;
  const scarf = i % 2 ? '#4fb3ff' : '#ff5f7e';
  part(g, ball(0.2, 16), scarf, 0, 0.52, 0, [1.12, 0.28, 1.12]);
  part(g, capsule(0.045, 0.16), scarf, 0.12, 0.42, 0.24);
  part(g, new CylinderGeometry(0.2, 0.2, 0.03, 18), PALETTE.ink, 0, 0.89, 0);
  part(g, new CylinderGeometry(0.13, 0.14, 0.18, 18), PALETTE.ink, 0, 0.98, 0);
  return g;
}
function pine(): Group {
  const g = new Group();
  part(g, new CylinderGeometry(0.07, 0.09, 0.25, 8), '#8a5a3c', 0, 0.12, 0);
  for (let k = 0; k < 3; k++) {
    const r = 0.38 - k * 0.09;
    const y = 0.4 + k * 0.27;
    part(g, new ConeGeometry(r, 0.42, 16), '#3f9a6b', 0, y, 0);
    part(g, new ConeGeometry(r * 0.72, 0.29, 16), '#ffffff', 0, y + 0.085, 0);
  }
  return g;
}
function snowball(i: number): Group {
  const g = new Group();
  part(g, ball(0.15, 12), '#ffffff', 0, 0.05, 0, [1.4, 0.6, 1.1]);
  if (i % 2) part(g, ball(0.09, 10), '#f4f9ff', 0.13, 0.05, 0.1);
  return g;
}

const BIG: Record<SeasonId, (i: number) => Group> = {
  spring: bigFlower,
  autumn: pumpkin,
  winter: (i) => (i % 2 ? pine() : snowman(i / 2)),
};
const SMALL: Record<SeasonId, (i: number) => Group> = { spring: tulip, autumn: mushrooms, winter: snowball };
const FALL: Record<
  SeasonId,
  { colors: string[]; scale: [number, number, number]; speed: number; sway: number }
> = {
  spring: { colors: ['#ffb0cd', '#ffd6e6', '#ff8fb8'], scale: [1, 0.25, 0.7], speed: 0.42, sway: 0.5 },
  autumn: { colors: ['#f0a04a', '#d9683c', '#ecc04e'], scale: [1.4, 0.2, 0.8], speed: 0.55, sway: 0.7 },
  winter: { colors: ['#ffffff', '#e6f1ff'], scale: [0.7, 0.7, 0.7], speed: 0.5, sway: 0.25 },
};
/** Falling bits: from this height down to the grass, over the whole island. */
const TOP = 5.5;
const FLOOR = 0.3;

export interface SeasonDress {
  group: Group;
  obstacles: Obstacle[];
  update(t: number): void;
}

export function createSeasonDress(o: {
  season: SeasonId;
  /** Places already taken (props keep clear of them), and the portal angles props never stand in front of. */
  taken: readonly { x: number; z: number; r: number }[];
  portalAngles: readonly number[];
  rng: Rng;
  low: boolean;
  calm: boolean;
}): SeasonDress {
  const group = new Group();
  group.name = `season-${o.season}`;
  const obstacles: Obstacle[] = [];
  const taken = [...o.taken];
  const inFront = (a: number) =>
    o.portalAngles.some((p) => Math.abs(Math.atan2(Math.sin(a - p), Math.cos(a - p))) < 0.24);
  const place = (make: (i: number) => Group, count: number, r: number, rMin: number, rMax: number) => {
    let n = 0;
    for (let tries = 0; n < count && tries < 400; tries++) {
      // go round the island in even steps, so the props do not end up on one side
      const a = ((n + o.rng.float()) / count) * Math.PI * 2;
      const d = rMin + o.rng.float() * (rMax - rMin);
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      const stuck = tries > 120 && tries % 40 === 0;
      if (stuck) n++;
      if ((d > 4.2 && inFront(a)) || taken.some((k) => Math.hypot(x - k.x, z - k.z) < k.r + r)) continue;
      const p = make(n);
      p.position.set(x, 0.25, z);
      p.rotation.y = Math.atan2(x, z);
      group.add(p);
      taken.push({ x, z, r });
      if (r > 0.3) obstacles.push({ x, z, r, interesting: true });
      n++;
    }
  };
  place(BIG[o.season], 6, 0.42, 2.6, 6.0);
  place(SMALL[o.season], o.low ? 10 : 22, 0.16, 1.7, 6.2);
  mergeStatic(markStatic(group), { colors: true });

  const look = FALL[o.season];
  const count = o.calm ? 0 : o.low ? 20 : 70;
  const bits = count ? new InstancedMesh(ball(0.09, 8), satin('#ffffff'), count) : null;
  const seeds = Array.from({ length: count }, () => ({
    a: o.rng.float() * Math.PI * 2,
    r: Math.sqrt(o.rng.float()) * 7,
    y: o.rng.float() * (TOP - FLOOR),
    v: look.speed * (0.8 + o.rng.float() * 0.5),
    ph: o.rng.float() * 6.28,
    s: 0.75 + o.rng.float() * 0.5,
  }));
  if (bits) {
    const c = new Color();
    for (let i = 0; i < count; i++) bits.setColorAt(i, c.set(look.colors[i % look.colors.length] as string));
    bits.frustumCulled = false;
    group.add(bits);
  }
  const m = new Matrix4();
  const q = new Quaternion();
  const pos = new Vector3();
  const sc = new Vector3();
  const axis = new Vector3(0.6, 0.5, 0.62).normalize();
  const update = (t: number) => {
    if (!bits) return;
    seeds.forEach((s, i) => {
      const fall = (s.y + t * s.v) % (TOP - FLOOR);
      const y = TOP - fall;
      // grows in at the top and melts away just above the grass: nothing pops
      const k = Math.min(1, fall / 0.6, (y - FLOOR) / 0.5) * s.s;
      const sway = Math.sin(t * 1.1 + s.ph) * look.sway;
      pos.set(
        Math.cos(s.a) * s.r + sway,
        y,
        Math.sin(s.a) * s.r + Math.cos(t * 0.8 + s.ph) * look.sway * 0.6,
      );
      q.setFromAxisAngle(axis, t * 1.5 + s.ph);
      bits.setMatrixAt(i, m.compose(pos, q, sc.set(...look.scale).multiplyScalar(Math.max(0.001, k))));
    });
    bits.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { group, obstacles, update };
}

const ROCKETS = 6;
const SPARKS = 34;
/** Seconds between two rockets (far below three flashes a second, S2) and how long one blooms. */
const GAP = 0.8;
const BLOOM = 1.7;
const FIRE = ['#ffd23f', '#ff7fa8', '#4fc3ff', '#7ee08a', '#c49bff', '#ff9a5c'] as const;

export interface Fireworks {
  mesh: InstancedMesh;
  /** False when the last spark is out. */
  update(dt: number): boolean;
}

/**
 * The festival's fireworks: six round flowers of light opening one after another beside the tree, as seen from
 * `eye`. They grow, hang and sink while each spark shrinks away — no flash, no change of brightness on screen.
 */
export function createFireworks(eye: { x: number; z: number }): Fireworks {
  // plain unlit colours: the sparks are light, not things
  const mesh = new InstancedMesh(ball(0.15, 8), new MeshBasicNodeMaterial(), ROCKETS * SPARKS);
  mesh.name = 'fireworks';
  mesh.frustumCulled = false;
  /** Toward the camera: a little in front of the crown, so every bloom stands clear of tree and screen edge. */
  const front = Math.atan2(eye.x, eye.z);
  const c = new Color();
  const centres: Vector3[] = [];
  for (let r = 0; r < ROCKETS; r++) {
    const side = (r % 2 ? 1 : -1) * (1.5 + (r % 3) * 0.75);
    centres.push(
      new Vector3(
        Math.sin(front) * 1.4 + Math.cos(front) * side,
        2.0 + ((r * 2) % 3) * 0.3,
        Math.cos(front) * 1.4 - Math.sin(front) * side,
      ),
    );
    for (let i = 0; i < SPARKS; i++)
      mesh.setColorAt(r * SPARKS + i, c.set(i % 4 ? (FIRE[r % FIRE.length] as string) : '#ffffff'));
  }
  // even directions on a ball (golden-angle spiral)
  const dirs = Array.from({ length: SPARKS }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / SPARKS;
    const q = Math.sqrt(1 - y * y);
    return new Vector3(Math.cos(i * 2.39996) * q, y, Math.sin(i * 2.39996) * q);
  });
  const m = new Matrix4();
  let age = 0;
  const update = (dt: number) => {
    age += dt;
    for (let r = 0; r < ROCKETS; r++) {
      const k = (age - r * GAP) / BLOOM;
      const at = centres[r] as Vector3;
      const on = k > 0 && k < 1;
      const reach = 1.25 * (1 - (1 - k) ** 3);
      const size = on ? Math.min(1, k * 8) * (1 - k) ** 0.7 : 0;
      dirs.forEach((d, i) => {
        const s = Math.max(0.0001, size * (i % 4 ? 1 : 0.7));
        const far = reach * (i % 4 ? 1 : 0.55);
        m.makeScale(s, s, s).setPosition(at.x + d.x * far, at.y + d.y * far - k * k * 0.5, at.z + d.z * far);
        mesh.setMatrixAt(r * SPARKS + i, m);
      });
    }
    mesh.instanceMatrix.needsUpdate = true;
    return age < (ROCKETS - 1) * GAP + BLOOM;
  };
  update(0);
  return { mesh, update };
}
