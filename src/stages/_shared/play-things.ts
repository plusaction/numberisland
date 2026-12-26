/**
 * Toys to touch (v3.2): a press that is not an answer still does something — the friend, tree or balloon under the
 * finger hops, twirls or wiggles with a pop. One kit for every game, hung on the end of the runtime's press (and on
 * the B key, which goes round the toys). It only looks: no action, no counter, no reward (P5), and the pose is put on
 * after the scene has posed its toys and taken off before it poses them again, so nothing adds up.
 */
import {
  Box3,
  type Camera,
  Group,
  InstancedMesh,
  Mesh,
  type Object3D,
  Quaternion,
  Raycaster,
  Sphere,
  Vector2,
  Vector3,
} from 'three/webgpu';
import { squashScale } from '../../engine/fx/juice';

/** World radius a toy may have: smaller is a crumb, bigger is a building (its parts would jump off it). */
export const TOY_R = { min: 0.2, max: 2.6 } as const;
/** Seconds one reaction lasts. */
export const POKE_S = 0.75;

const box = new Box3();
const v = new Vector3();
const turn = new Quaternion();
const UP = new Vector3(0, 1, 0);
const FRONT = new Vector3(0, 0, 1);

interface Toy {
  o: Object3D;
  at: Sphere;
}

/** Groups that are one toy: the outermost of the right size, no number on them, not a swarm. */
export function toysIn(root: Object3D): Toy[] {
  const out: Toy[] = [];
  const visit = (o: Object3D) => {
    if (!o.visible) return;
    if (o instanceof Group && o.parent && o.matrixAutoUpdate) {
      let ok = false;
      let bad = false;
      o.traverse((c) => {
        if (c.name === 'number-label' || c instanceof InstancedMesh || c.userData.quiet === true) bad = true;
        else if (c instanceof Mesh && c.visible && c.userData.hit === undefined) ok = true;
      });
      if (ok && !bad) {
        const at = box.setFromObject(o).getBoundingSphere(new Sphere());
        if (at.radius >= TOY_R.min && at.radius <= TOY_R.max) {
          out.push({ o, at });
          return;
        }
        if (at.radius < TOY_R.min) return;
      }
    }
    for (const c of o.children) visit(c);
  };
  visit(root);
  return out;
}

type Kind = 'hop' | 'twirl' | 'wiggle';

interface Poke {
  o: Object3D;
  kind: Kind;
  t: number;
  /** Hop height and turning, in the toy's own parent space. */
  high: number;
  pos: Vector3;
  quat: Quaternion;
  scale: Vector3;
  on: boolean;
}

export interface PlayThingsOptions {
  root: Object3D;
  camera: Camera;
  calm: boolean;
  /** Something was touched: the owner plays the pop, the sparkles and the laugh. */
  onPoke(o: Object3D, at: Vector3, radius: number): void;
  /** Nothing there: a small answer all the same, on the ground under the finger. */
  onEmpty(at: Vector3): void;
}

export interface PlayThings {
  /** A press at (x, y) in NDC that no answer wanted. True when a toy answered. */
  poke(x: number, y: number): boolean;
  /** The keyboard's way: the next toy on the screen, left to right and round again. */
  next(): boolean;
  /** Take the pose off (before the scene moves its toys). */
  before(): void;
  /** Put the pose on (after the scene has). */
  after(dt: number): void;
  /** How many toys are reacting (tests, debug). */
  readonly busy: number;
  /** How many times a toy has answered so far (tests: a slow machine can miss a short hop). */
  readonly touched: number;
}

export function playThings(opts: PlayThingsOptions): PlayThings {
  const ray = new Raycaster();
  const ndc = new Vector2();
  const pokes: Poke[] = [];
  const turns = new WeakMap<Object3D, number>();
  let last: Object3D | null = null;
  let touched = 0;

  const start = (toy: Toy) => {
    if (pokes.some((p) => p.o === toy.o)) return; // still hopping: let it land first
    const size = box.setFromObject(toy.o).getSize(v);
    const tall = size.y > Math.max(size.x, size.z) * 1.7;
    const n = turns.get(toy.o) ?? 0;
    turns.set(toy.o, n + 1);
    const kind: Kind = tall ? 'wiggle' : n % 2 ? 'twirl' : 'hop';
    const parent = toy.o.parent?.getWorldScale(new Vector3()).y || 1;
    pokes.push({
      o: toy.o,
      kind,
      t: 0,
      high: Math.min(0.7, 0.25 + toy.at.radius * 0.35) / parent,
      pos: new Vector3(),
      quat: new Quaternion(),
      scale: new Vector3(),
      on: false,
    });
    last = toy.o;
    touched++;
    opts.onPoke(toy.o, toy.at.center, toy.at.radius);
  };

  return {
    get busy() {
      return pokes.length;
    },
    get touched() {
      return touched;
    },
    poke(x, y) {
      ray.setFromCamera(ndc.set(x, y), opts.camera);
      let best: Toy | null = null;
      let bestD = Infinity;
      for (const toy of toysIn(opts.root)) {
        if (ray.ray.distanceToPoint(toy.at.center) > toy.at.radius * 0.92) continue;
        const d = ray.ray.origin.distanceTo(toy.at.center) - toy.at.radius;
        if (d < bestD) {
          bestD = d;
          best = toy;
        }
      }
      if (best) start(best);
      else {
        const { origin, direction } = ray.ray;
        const d = direction.y < -0.05 ? Math.min(30, -origin.y / direction.y) : 14;
        opts.onEmpty(v.copy(origin).addScaledVector(direction, d));
      }
      return best !== null;
    },
    next() {
      const seen = toysIn(opts.root)
        .map((toy) => ({ toy, p: v.copy(toy.at.center).project(opts.camera).clone() }))
        .filter(({ p }) => p.z < 1 && Math.abs(p.x) < 0.98 && Math.abs(p.y) < 0.95)
        .sort((a, b) => a.p.x - b.p.x);
      if (!seen.length) return false;
      const i = seen.findIndex(({ toy }) => toy.o === last);
      start((seen[(i + 1) % seen.length] as (typeof seen)[number]).toy);
      return true;
    },
    before() {
      for (const p of pokes) {
        if (!p.on) continue;
        p.o.position.copy(p.pos);
        p.o.quaternion.copy(p.quat);
        p.o.scale.copy(p.scale);
        p.on = false;
      }
    },
    after(dt) {
      for (let i = pokes.length - 1; i >= 0; i--) {
        const p = pokes[i] as Poke;
        p.t += dt;
        const u = p.t / POKE_S;
        if (u >= 1) {
          pokes.splice(i, 1);
          continue;
        }
        p.pos.copy(p.o.position);
        p.quat.copy(p.o.quaternion);
        p.scale.copy(p.o.scale);
        p.on = true;
        // crouch, up, land, settle — or only the crouch when motion is to stay calm
        const air = u < 0.18 || u > 0.72 ? 0 : Math.sin(((u - 0.18) / 0.54) * Math.PI);
        const press = u < 0.18 ? Math.sin((u / 0.18) * Math.PI) : 0;
        const land = u > 0.72 ? Math.sin(((u - 0.72) / 0.28) * Math.PI * 2) * (1 - u) * 2.2 : 0;
        const s = squashScale(opts.calm ? -0.07 * press : -0.16 * press + 0.1 * air - 0.16 * land);
        p.o.scale.set(p.scale.x * s.x, p.scale.y * s.y, p.scale.z * s.z);
        if (opts.calm) continue;
        if (p.kind === 'wiggle') {
          p.o.quaternion.multiply(turn.setFromAxisAngle(FRONT, Math.sin(u * Math.PI * 5) * (1 - u) * 0.2));
          continue;
        }
        p.o.position.y += p.high * air;
        if (p.kind === 'twirl') {
          const k = Math.min(1, Math.max(0, (u - 0.12) / 0.62));
          p.o.quaternion.multiply(turn.setFromAxisAngle(UP, k * k * (3 - 2 * k) * Math.PI * 2));
        }
      }
    },
  };
}
