/**
 * Walking the monster friend round the island (v4.0) — pure maths, unit-tested. The child steers it with the keys
 * or sends it to a spot with a press; it slides round whatever stands in the way and never walks through a thing or
 * off the island. It only moves the friend: nothing here counts, wins or loses (P2, P5).
 */
import type { Action } from '../../infra/input/actions';
import { type Ground, isFree, openSpot, planPath, pushOut, type Spot } from './paths';

export const WALK = {
  /** Units a second. */
  speed: 3.3,
  /** Speeding up and slowing down (1/s). */
  start: 9,
  stop: 12,
  /** Turning the body (1/s). */
  turn: 11,
  /** A way point this close counts as reached. */
  arrive: 0.16,
  /** Give up on a route after this long without getting nearer. */
  stuckAfter: 1.2,
} as const;

export interface WalkState {
  x: number;
  z: number;
  /** Facing (radians, 0 = +Z, like Object3D.rotation.y). */
  heading: number;
  speed: number;
  /** The route being walked (empty = standing, or steered by the keys). */
  path: Spot[];
  /** What to face at the end of the route. */
  face: Spot | null;
  /** Seconds since the last step. */
  still: number;
  /** The view's angle when ↑ or ↓ went down: held, the friend keeps its line while the view swings round. */
  line: number | null;
  best: number;
  stuck: number;
  /** It gave up on its last route. */
  lost: boolean;
}

export const standAt = (x: number, z: number, heading: number): WalkState => ({
  x,
  z,
  heading,
  speed: 0,
  path: [],
  face: null,
  still: 0,
  line: null,
  best: Number.POSITIVE_INFINITY,
  stuck: 0,
  lost: false,
});

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * The way the held keys point on the ground, or null. `view` is the camera's angle round the island (it stands at
 * (cos, sin) · r and looks in): ↑ goes away from it, → goes to the right of the screen. Mutates only `s.line`.
 */
export function keyWay(s: WalkState, keys: ReadonlySet<Action>, view: number): Spot | null {
  const on = (a: Action) => (keys.has(a) ? 1 : 0);
  const ahead = on('up') - on('down');
  const side = on('right') - on('left');
  if (!ahead) s.line = null;
  else s.line ??= view;
  if (!ahead && !side) return null;
  const a = s.line ?? view;
  const x = -Math.cos(a) * ahead + Math.sin(view) * side;
  const z = -Math.sin(a) * ahead - Math.cos(view) * side;
  const d = Math.hypot(x, z);
  return d < 0.2 ? null : { x: x / d, z: z / d };
}

/** Send it to a spot (round the things in between). False when there is no way there. */
export function walkTo(s: WalkState, w: Ground, to: Spot, face: Spot | null = null): boolean {
  const path = planPath(w, s.x, s.z, to.x, to.z);
  if (!path.length) return false;
  s.path = path;
  s.face = face;
  s.best = Number.POSITIVE_INFINITY;
  s.stuck = 0;
  s.lost = false;
  return true;
}

/** One step. `way` = the keys' direction (it takes over from a route), or null. Mutates `s`, returns the ground covered. */
export function stepWalk(s: WalkState, w: Ground, way: Spot | null, dt: number): number {
  if (dt <= 0) return 0;
  let dir: Spot | null = way;
  if (way) {
    s.path = [];
    s.face = null;
  } else {
    let to = s.path[0];
    while (to && Math.hypot(to.x - s.x, to.z - s.z) < WALK.arrive) {
      s.path.shift();
      s.best = Number.POSITIVE_INFINITY;
      to = s.path[0];
    }
    if (to) {
      const d = Math.hypot(to.x - s.x, to.z - s.z);
      dir = { x: (to.x - s.x) / d, z: (to.z - s.z) / d };
      if (d < s.best - 0.01) {
        s.best = d;
        s.stuck = 0;
      } else s.stuck += dt;
      if (s.stuck > WALK.stuckAfter) {
        s.path = [];
        s.lost = true;
        dir = null;
      }
    }
  }
  const want = dir ? WALK.speed : 0;
  s.speed += (want - s.speed) * Math.min(1, dt * (dir ? WALK.start : WALK.stop));
  if (!dir && s.speed < 0.05) s.speed = 0;
  const turnTo = dir
    ? Math.atan2(dir.x, dir.z)
    : s.face && s.speed < 0.4
      ? Math.atan2(s.face.x - s.x, s.face.z - s.z)
      : s.heading;
  s.heading = wrap(s.heading + wrap(turnTo - s.heading) * Math.min(1, dt * WALK.turn));
  const x0 = s.x;
  const z0 = s.z;
  if (dir) {
    // on the last stretch of a route it never oversteps the end
    const end = !way && s.path.length === 1 ? s.path[0] : undefined;
    const left = end ? Math.hypot(end.x - s.x, end.z - s.z) : Number.POSITIVE_INFINITY;
    const step = Math.min(s.speed * dt, left);
    s.x += dir.x * step;
    s.z += dir.z * step;
    const hit = pushOut(w, s);
    // walking straight at something: slip round the side that is nearer instead of standing against it
    if (hit && step > 0) {
      const gone = (s.x - x0) * dir.x + (s.z - z0) * dir.z;
      if (gone < step * 0.6) {
        const nx = s.x - hit.x;
        const nz = s.z - hit.z;
        const n = Math.hypot(nx, nz) || 1;
        const round = nz * dir.x - nx * dir.z >= 0 ? 1 : -1;
        s.x += (nz / n) * round * step * 0.7;
        s.z += (-nx / n) * round * step * 0.7;
        pushOut(w, s);
      }
    }
    // a gap too narrow for it: it stays where it stood
    if (!isFree(w, s.x, s.z, -0.01) && isFree(w, x0, z0, -0.01)) {
      s.x = x0;
      s.z = z0;
    }
  } else pushOut(w, s); // something was put down on this very spot
  const gone = Math.hypot(s.x - x0, s.z - z0);
  s.still = gone > dt * 0.12 ? 0 : s.still + dt;
  return gone;
}

const gapTo = (w: Ground, o: { r: number }, gap: number) => o.r + w.body + gap;

/** Where the friend may stand beside a round thing, the side seen from the shore first (the card is right). */
function* roundIt(w: Ground, o: Spot & { r: number }, gap: number): Generator<Spot> {
  const out = Math.atan2(o.z, o.x);
  const d = gapTo(w, o, gap);
  // beside a small thing (another friend) it stands at its side, so neither hides the other
  const sides = o.r < 0.45 ? [90, -90, 70, -70, 110, -110] : [];
  for (const deg of [...sides, 48, 62, 34, 78, 20, -48, -34, -62, 95, -78, 0, 115, -95, 140, -115, 180]) {
    const a = out + (deg * Math.PI) / 180;
    yield { x: o.x + Math.cos(a) * d, z: o.z + Math.sin(a) * d };
  }
}
/** A place it can stand in and walk away from again. */
const roomy = (w: Ground, p: Spot) => {
  if (!isFree(w, p.x, p.z, 0.02)) return false;
  const open = openSpot(w, p.x, p.z);
  return Math.hypot(open.x - p.x, open.z - p.z) < 0.45;
};

/** A free spot beside a round thing: a little to its left as seen from the shore, else the next best one. */
export function besideSpot(w: Ground, o: Spot & { r: number }, gap = 0.2): Spot {
  let near: Spot | null = null;
  let tight: Spot | null = null;
  for (const p of roundIt(w, o, gap)) {
    near ??= p;
    if (roomy(w, p)) return p;
    if (isFree(w, p.x, p.z, 0.02)) tight ??= p;
  }
  if (tight) return tight;
  // all round it is taken (the boat, off the beach): the open ground nearest to it
  const open = openSpot(w, o.x, o.z);
  return Math.hypot(open.x - o.x, open.z - o.z) < gapTo(w, o, gap) + 0.5 ? open : (near ?? open);
}

const length = (from: Spot, path: readonly Spot[]) => {
  let at = from;
  let sum = 0;
  for (const p of path) {
    sum += Math.hypot(p.x - at.x, p.z - at.z);
    at = p;
  }
  return path.length ? sum : Number.POSITIVE_INFINITY;
};

/** The spot beside a thing for somebody coming from `from`: the usual one, unless that is a long way round. */
export function besideFrom(w: Ground, o: Spot & { r: number }, from: Spot): Spot {
  const usual = besideSpot(w, o);
  const way = length(from, planPath(w, from.x, from.z, usual.x, usual.z));
  const straight = Math.hypot(o.x - from.x, o.z - from.z);
  if (way < straight * 1.6 + 2) return usual;
  let best = usual;
  let bestWay = way - 2;
  for (const p of roundIt(w, o, 0.2)) {
    if (!roomy(w, p)) continue;
    const d = length(from, planPath(w, from.x, from.z, p.x, p.z));
    if (d >= bestWay) continue;
    best = p;
    bestWay = d;
  }
  return best;
}

/** A value on its way to another one, with the speed it has now. */
export interface Glide {
  at: number;
  v: number;
}
export const glideAt = (at: number): Glide => ({ at, v: 0 });

/**
 * Moves towards `to` the way a hand does: it starts and stops softly, never past it, and a new target or another
 * `time` never makes a jerk — the speed goes on from what it was (v4.1). Behind a moving target it lags `time`
 * seconds. The same way however the seconds are cut into frames (closely enough). Pure but for `g` itself.
 */
export function glide(g: Glide, to: number, time: number, dt: number): number {
  const k = 2 / time;
  const fade = Math.exp(-k * dt);
  const off = g.at - to;
  const push = (g.v + k * off) * dt;
  g.v = (g.v - k * push) * fade;
  g.at = to + (off + push) * fade;
  return g.at;
}

/** Jumping (v4.1, D153): a hop the child asks for with the space bar. It only lifts the friend; nothing counts it. */
export const JUMP = {
  /** Take-off speed and pull (units a second, a second²): up 1.25 units, 0.7 s in the air. */
  up: 7.1,
  pull: 20,
  /** Holding the key keeps it up a little longer: the pull is this much weaker on the way up. */
  float: 0.72,
  /** Reduced motion: a small hop instead of a leap. */
  calm: 0.5,
  /** A press this short before landing still jumps (s). */
  early: 0.14,
} as const;

export interface Air {
  /** Height over the ground, and how fast it goes up. */
  y: number;
  v: number;
  /** Seconds since the last press that has not jumped yet. */
  asked: number;
}
export const onGround = (): Air => ({ y: 0, v: 0, asked: Number.POSITIVE_INFINITY });

/** One step in the air. Mutates `a`; says whether it took off or came down (with what speed) just now. */
export function stepJump(
  a: Air,
  press: boolean,
  held: boolean,
  dt: number,
  calm = false,
): { off: boolean; down: number } {
  a.asked = press ? 0 : a.asked + dt;
  let down = 0;
  if (a.y > 0 || a.v > 0) {
    const pull = JUMP.pull * (held && a.v > 0 && !calm ? JUMP.float : 1);
    a.y += a.v * dt - 0.5 * pull * dt * dt;
    a.v -= pull * dt;
    if (a.y <= 0) {
      down = Math.max(0.01, -a.v);
      a.y = 0;
      a.v = 0;
    }
  }
  const off = a.y === 0 && a.asked <= JUMP.early;
  if (off) {
    a.v = JUMP.up * (calm ? JUMP.calm : 1);
    a.asked = Number.POSITIVE_INFINITY;
  }
  return { off, down };
}
