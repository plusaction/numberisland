/**
 * The monster friend as the child's own walker on the island (v4.0): keys and presses move it (`walk.ts`), the
 * camera follows from the shore side, and whatever it stands beside — a game, the tree, the boat — is told to the
 * island screen, which shows its card.
 */
import { Vector3 } from 'three/webgpu';
import type { StageId } from '../../domain/stage/types';
import type { ActionSnapshot } from '../../infra/input/input';
import type { Friend } from './friend';
import { type Ground, isFree, openSpot, planPath, pushOut, type Spot, shutIn } from './paths';
import {
  besideFrom,
  besideSpot,
  glide,
  glideAt,
  JUMP,
  keyWay,
  onGround,
  standAt,
  stepJump,
  stepWalk,
  type WalkState,
  walkTo,
} from './walk';

/** What the friend can stand beside. */
export type PlaceId = StageId | 'tree' | 'boat' | 'favor';

export interface Place {
  x: number;
  z: number;
  /** Radius of the thing. */
  r: number;
  /** Beside it from this far (centre to centre). */
  reach: number;
}

export interface HeroOptions {
  friend: Friend;
  ground: Ground;
  places: ReadonlyMap<PlaceId, Place>;
  start: PlaceId;
  calm: boolean;
  /** The lawn's rim: past it the friend walks on the lower sand. */
  lawn: { r: number; y: number; sand: number };
  /** The place it stands beside or is on its way to (null: out for a walk). */
  onPlace(id: PlaceId | null): void;
  /** A step was taken (for dust and footprints). */
  onStep?(at: Vector3, way: number): void;
  /** It jumped (`down` 0) or landed again (`down` = how hard, 0–1). */
  onJump?(at: Vector3, down: number): void;
}

export interface Hero {
  readonly state: Readonly<WalkState>;
  readonly place: PlaceId | null;
  /** The view's angle round the island. */
  readonly view: number;
  size(scale: number): void;
  /** Height over the ground in a jump. */
  readonly air: number;
  /** Walk to a place. */
  goTo(id: PlaceId): void;
  /** Walk to a point on the ground (the nearest free one). Returns where it will stop. */
  goToPoint(x: number, z: number): { x: number; z: number };
  /** Turn the view by hand (radians added); it swings back while the friend walks. */
  turn(yaw: number): void;
  /** The hand let go: keep the view where it is. */
  release(): void;
  update(dt: number, t: number, input: ActionSnapshot | null): void;
  /** Something new stands there: the view goes to it for a moment (no card), walking ends it. */
  admire(x: number, z: number): void;
  /** Shows the whole island from above for so many seconds; walking ends it. */
  show(seconds: number): void;
  /** Places the friend could not walk to from here (tests: always none). */
  cutOff(): PlaceId[];
  /** Where the camera wants to stand and look. */
  camera(aspect: number, pos: Vector3, look: Vector3): void;
}

const BODY = 0.36;
/** A hop out of a corner that new things have shut (seconds, height). */
const HOP = { time: 0.55, high: 1.5 };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * From which side a new thing is best seen: round from the outside, the direction with the least standing
 * between it and the camera (pure).
 */
export function openView(obstacles: Ground['obstacles'], x: number, z: number, far = 5): number {
  const out = Math.atan2(z, x);
  let best = out;
  let least = Number.POSITIVE_INFINITY;
  for (const turn of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2]) {
    const cos = Math.cos(out + turn);
    const sin = Math.sin(out + turn);
    let cost = Math.abs(turn) * 0.25;
    for (const ob of obstacles) {
      const along = (ob.x - x) * cos + (ob.z - z) * sin;
      // the thing itself, what is behind it and what is behind the camera do not count
      if (along < 0.45 || along > far + 0.6) continue;
      const aside = Math.abs((ob.z - z) * cos - (ob.x - x) * sin);
      cost += Math.max(0, 1 - Math.max(0, aside - ob.r) / 0.6) * (along > 3.2 ? 1.4 : 1);
    }
    if (cost < least) {
      least = cost;
      best = out + turn;
    }
  }
  return best;
}

export function createHero(o: HeroOptions): Hero {
  const ground: Ground = { ...o.ground, body: BODY };
  const first = o.places.get(o.start);
  const at = first ? besideSpot(ground, first) : openSpot(ground, 0, 5.8);
  const s = standAt(at.x, at.z, first ? Math.atan2(first.x - at.x, first.z - at.z) : 0);
  let place: PlaceId | null = first ? o.start : null;
  let goal: PlaceId | null = null;
  // the view sits outside the island and looks in; it follows the friend round
  let view = first ? Math.atan2(first.z, first.x) : Math.atan2(at.z, at.x);
  let hand = 0;
  let kept = 0;
  let scale = 0.75;
  let want = 0.75;
  let steps = 0;
  let facing = s.heading;
  let brisk = 0;
  let bank = 0;
  let y = o.lawn.y;
  /** 1 while a card is up beside the view, eased. */
  const card = glideAt(place ? 1 : 0);
  const ADMIRE = 3.4;
  let admiring = 0;
  const wonder = new Vector3();
  let clearSide = 0;
  let showing = 0;
  /** 0 = behind the friend, 1 = the whole island. */
  const up = glideAt(0);
  /** 1 = close to the new thing. */
  const close = glideAt(0);
  const focusX = glideAt(at.x);
  const focusZ = glideAt(at.z);
  /** How far the view lags behind: close on a walk, unhurried over to a door, the tree or a new thing. */
  const lag = glideAt(0.26);
  /** How fast the view swings round now (radians per second). */
  let swing = 0;
  const aim = new Vector3();
  const gaze = new Vector3();
  const foot = new Vector3();
  const wideAt = new Vector3();
  /** How many things stood there when it was last looked at whether the friend can still get away. */
  let things = ground.obstacles.length;
  let last = ground.obstacles[things - 1];
  const air = onGround();
  let hop: { from: Spot; to: Spot; t: number } | null = null;
  /** Where it was sent, to go on after a hop or a route that failed (once). */
  let sent: { to: Spot; face: Spot | null; id: PlaceId | null; again: boolean } | null = null;

  /** Shut in (a favour's thing went up right beside it): over the things onto the open ground. */
  const getOut = (): boolean => {
    if (hop || !shutIn(ground, s.x, s.z)) return false;
    const to = openSpot(ground, s.x, s.z);
    hop = { from: { x: s.x, z: s.z }, to, t: 0 };
    s.path = [];
    s.speed = 0;
    s.lost = false;
    return true;
  };
  /** What it came for: its card stays up although something else stands nearer, until it walks on. */
  let came: PlaceId | null = null;
  const send = (to: Spot, face: Spot | null, id: PlaceId | null, again = false) => {
    sent = { to, face, id, again };
    admiring = 0; // a press ends the look at the new thing
    const ok = !hop && walkTo(s, ground, to, face);
    goal = ok || hop ? id : null;
    came = goal;
    if (goal) tell(goal);
  };

  const tell = (id: PlaceId | null) => {
    if (id === place) return;
    place = id;
    o.onPlace(id);
  };
  const beside = (): PlaceId | null => {
    const mine = came && o.places.get(came);
    if (mine && Math.hypot(mine.x - s.x, mine.z - s.z) < mine.reach) return came;
    let best: PlaceId | null = null;
    let bestD = Number.POSITIVE_INFINITY;
    for (const [id, p] of o.places) {
      const d = Math.hypot(p.x - s.x, p.z - s.z) / (p.reach * (id === place ? 1.12 : 1));
      if (d < 1 && d < bestD) {
        bestD = d;
        best = id;
      }
    }
    return best;
  };

  const hero: Hero = {
    get state() {
      return s;
    },
    get place() {
      return place;
    },
    get view() {
      return view + kept + hand;
    },
    get air() {
      return air.y;
    },
    size(k) {
      want = k;
    },
    goTo(id) {
      const p = o.places.get(id);
      if (!p) return;
      send(besideFrom(ground, p, s), p, id);
    },
    goToPoint(x, z) {
      const to = { x, z };
      pushOut(ground, to);
      send(to, null, null);
      return to;
    },
    turn(yaw) {
      hand = yaw;
    },
    release() {
      kept = wrap(kept + hand);
      hand = 0;
    },
    update(dt, t, input) {
      const keys = input ? new Set([...input.held, ...input.pressed]) : null;
      const way = keys ? keyWay(s, keys, hero.view) : null;
      if (way) {
        goal = null;
        sent = null;
        came = null;
      }
      if (things !== ground.obstacles.length || last !== ground.obstacles[things - 1]) {
        things = ground.obstacles.length;
        last = ground.obstacles[things - 1];
        getOut();
      }
      let gone = 0;
      if (hop) {
        hop.t = Math.min(1, hop.t + dt / HOP.time);
        s.x = hop.from.x + (hop.to.x - hop.from.x) * hop.t;
        s.z = hop.from.z + (hop.to.z - hop.from.z) * hop.t;
        s.still = 0;
        if (hop.t === 1) {
          hop = null;
          if (sent) send(sent.to, sent.face, sent.id, true);
        }
      } else gone = stepWalk(s, ground, way, dt);
      if (s.lost) {
        // it gave up: out of a corner with no way on, else once more from where it stands now
        s.lost = false;
        const to = sent;
        if (!getOut() && to && !to.again) send(to.to, to.face, to.id, true);
      }
      if (goal && !s.path.length && !hop) goal = null;
      showing = gone > dt * 0.6 ? 0 : Math.max(0, showing - dt);
      glide(up, showing ? 1 : 0, 1, dt);
      if (showing && !o.calm) kept = wrap(kept + dt * 0.22);
      admiring = gone > dt * 0.6 && way ? 0 : Math.max(0, admiring - dt);
      tell(admiring || showing ? null : (goal ?? beside()));

      // the view: round the island after the friend, slowly near the middle where a small step is a big angle
      const leap = stepJump(
        air,
        !!input?.pressed.has('primary') && !hop,
        !!input?.held.has('primary'),
        dt,
        o.calm,
      );
      if (leap.off || leap.down) {
        const hard = Math.min(1, leap.down / JUMP.up);
        if (leap.off) admiring = showing = 0;
        o.friend.leap(hard);
        o.onJump?.(foot.set(s.x, y, s.z), hard);
      }
      const r = Math.hypot(s.x, s.z);
      const near = Math.min(1, Math.max(0, (r - 0.9) / 2.4));
      const to = admiring ? clearSide : Math.atan2(s.z, s.x);
      const turn = Math.max(-1.7, Math.min(1.7, wrap(to - view) * 2.6 * (admiring ? 1 : near)));
      swing += (turn - swing) * (1 - Math.exp(-dt * 11));
      view = wrap(view + swing * dt);
      if (gone > 0 && hand === 0) kept *= Math.exp(-dt * 0.9);
      glide(card, place ? 1 : 0, 0.5, dt);
      const p = place && !s.path.length ? o.places.get(place) : null;
      aim.set(p ? s.x * 0.45 + p.x * 0.55 : s.x, 0, p ? s.z * 0.45 + p.z * 0.55 : s.z);
      if (admiring) aim.copy(wonder);
      glide(lag, p || admiring ? 0.6 : 0.26, 0.4, dt);
      glide(focusX, aim.x, lag.at, dt);
      glide(focusZ, aim.z, lag.at, dt);
      glide(close, admiring ? 1 : 0, 0.8, dt);

      // the body: a bouncy waddle
      const g = o.friend.group;
      scale += (want - scale) * (1 - Math.exp(-dt * 3));
      g.scale.setScalar(scale);
      const was = Math.floor(steps / Math.PI);
      steps += gone * 5.2;
      // by the way it really makes: pushing against the shore it stands, it does not march on the spot
      brisk += (Math.min(1, gone / Math.max(dt, 1e-3) / 1.5) - brisk) * (1 - Math.exp(-dt * 14));
      const pace = brisk * (air.y > 0 ? 0.25 : 1);
      const floor = r < o.lawn.r ? o.lawn.y : o.lawn.sand;
      y += (floor - y) * (1 - Math.exp(-dt * 14));
      g.position.set(s.x, y + (hop ? Math.sin(hop.t * Math.PI) * HOP.high * (o.calm ? 0.2 : 1) : air.y), s.z);
      g.rotation.y = s.heading;
      // leaning into the turn, as a runner does
      const spin = dt > 0 ? wrap(s.heading - facing) / dt : 0;
      facing = s.heading;
      bank += (Math.max(-0.22, Math.min(0.22, -spin * 0.07)) * pace - bank) * (1 - Math.exp(-dt * 9));
      if (!o.calm) o.friend.gait(steps, pace, bank);
      if (Math.floor(steps / Math.PI) !== was && air.y === 0) {
        const side = was % 2 ? 1 : -1;
        foot.set(s.x + Math.cos(s.heading) * 0.16 * side, y, s.z - Math.sin(s.heading) * 0.16 * side);
        o.onStep?.(foot, s.heading);
      }
      // it looks at what it stands beside, now and then at the child; out for a walk it looks ahead
      if (p) gaze.set(p.x, 1.1, p.z);
      else gaze.set(s.x + Math.sin(s.heading) * 3, 0.9, s.z + Math.cos(s.heading) * 3);
      if (s.still > 1.5 && Math.sin(t * 0.7) > -0.2)
        gaze.set(s.x + Math.cos(hero.view) * 6, 3, s.z + Math.sin(hero.view) * 6);
      o.friend.lookAt(gaze);
    },
    admire(x, z) {
      admiring = ADMIRE;
      wonder.set(x, 0, z);
      clearSide = openView(ground.obstacles, x, z);
      s.path = [];
      goal = null;
      sent = null;
      came = null;
      s.face = { x, z };
    },
    show(seconds) {
      showing = seconds;
    },
    cutOff() {
      return [...o.places].flatMap(([id, p]) => {
        const to = besideSpot(ground, p);
        const open = openSpot(ground, to.x, to.z);
        const bad =
          Math.hypot(to.x - p.x, to.z - p.z) >= p.reach ||
          !isFree(ground, to.x, to.z, 0) ||
          Math.hypot(open.x - to.x, open.z - to.z) > 0.5;
        return bad || !planPath(ground, s.x, s.z, to.x, to.z).length ? [id] : [];
      });
    },
    camera(aspect, pos, look) {
      const a = hero.view;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const narrow = aspect < 1;
      const fx = focusX.at;
      const fz = focusZ.at;
      const r = Math.hypot(fx, fz);
      // further in, a little higher: over what stands on the shore
      const far = (narrow ? 8.6 : 7.4) - close.at * 2.4;
      const high = (narrow ? 5.6 : 4.5) + Math.max(0, 5 - r) * 0.42 - close.at * 0.3;
      // beside a card (bottom right; on a phone the lower half) the picture moves over to the free part
      const over = narrow ? 0 : card.at * 1.25;
      const down = narrow ? card.at * 1.9 : card.at * 0.25;
      look.set(fx + sin * over, 0.85 - down, fz - cos * over);
      pos.set(fx + cos * far + sin * over, high, fz + sin * far - cos * over);
      if (up.at > 0.001) {
        const wide = narrow ? 19 : 13.5;
        pos.lerp(wideAt.set(cos * wide, 8.2, sin * wide), up.at);
        look.lerp(wideAt.set(0, 0.6, 0), up.at);
      }
    },
  };
  o.friend.group.scale.setScalar(scale);
  return hero;
}
