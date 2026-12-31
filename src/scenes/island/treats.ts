/**
 * Feeding the monster friend (D157): the snack flies to its mouth, it munches, and then it has changed — its body
 * takes the colour of the fruit and keeps it until the next one, it is a little bigger, and at set marks it gets
 * something to wear for good. All of it follows from how many snacks it ate, so nothing more is saved.
 */
import {
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  Shape,
  TorusGeometry,
  Vector3,
} from 'three/webgpu';
import { friendSize, friendWear, treatAt } from '../../domain/meta';
import { markStatic, mergeStatic } from '../../engine/geo/merge';
import { releaseTree } from '../../engine/geo/release';
import { ball } from '../../engine/geo/shapes';
import { PALETTE } from '../../engine/palette';
import { toyMaterial } from '../../engine/tsl/materials';
import type { Friend } from './friend';

/** Body and feet after each fruit: strawberry, tangerine, banana, apple, blueberry, grape (its own purple). */
const COATS = [
  ['#ff6f91', '#d9476c'],
  ['#ff9d3f', '#db7420'],
  ['#ffd43f', '#dda41c'],
  ['#74cf5a', '#4da53a'],
  ['#5a9cf5', '#3a75cf'],
  ['#9b7cf0', '#7d5fd6'],
] as const;
/** Before the first snack. */
const PLAIN = 5;
/** The body's radius before it is squashed. */
const R = 0.62;
const FRONT = new Vector3(0, 0, 1);

const part = (g: ConstructorParameters<typeof Mesh>[0], hex: string, x = 0, y = 0, z = 0) => {
  const m = new Mesh(g, toyMaterial(hex));
  m.position.set(x, y, z);
  return m;
};

/** Lying on the skin at this direction, facing out. */
function onSkin(o: Group | Mesh, x: number, y: number, z: number, out = 0) {
  const n = new Vector3(x, y, z).normalize();
  o.position.copy(n).multiplyScalar(R + out);
  o.quaternion.setFromUnitVectors(FRONT, n);
  return o;
}

function flat(shape: Shape, depth: number) {
  return new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSize: depth * 0.5,
    bevelThickness: depth * 0.5,
    bevelSegments: 2,
    curveSegments: 10,
  });
}

function starShape(r: number) {
  const s = new Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const k = i % 2 ? r * 0.5 : r;
    if (i) s.lineTo(Math.cos(a) * k, Math.sin(a) * k);
    else s.moveTo(Math.cos(a) * k, Math.sin(a) * k);
  }
  s.closePath();
  return s;
}

function heartShape(r: number) {
  const s = new Shape();
  s.moveTo(0, -r);
  s.bezierCurveTo(-r * 1.5, -r * 0.1, -r * 0.9, r * 1.1, 0, r * 0.45);
  s.bezierCurveTo(r * 0.9, r * 1.1, r * 1.5, -r * 0.1, 0, -r);
  return s;
}

/** What it wears, in the order of `BALANCE.friendWear`. Built round the body's middle. */
const WEAR: readonly (() => Group)[] = [
  // a heart on the forehead (under the smile it looked like a second mouth)
  () => {
    const g = new Group();
    g.add(onSkin(part(flat(heartShape(0.12), 0.03), '#ff5d86'), 0, 0.62, 0.78, -0.015));
    return g;
  },
  // a tail with a tuft
  () => {
    const g = new Group();
    const at = [
      [0, -0.3, -0.62, 0.13],
      [0, -0.26, -0.78, 0.11],
      [0, -0.15, -0.9, 0.095],
      [0, 0.0, -0.97, 0.085],
      [0, 0.17, -0.98, 0.15],
    ] as const;
    at.forEach(([x, y, z, r], i) => {
      g.add(part(ball(r, 14), i === 4 ? '#ffd65c' : '#fff1d6', x, y, z));
    });
    return g;
  },
  // stars over the back and sides
  () => {
    const g = new Group();
    for (const [x, y, z] of [
      [-1, 0.25, 0.25],
      [1, 0.05, 0.3],
      [-0.75, 0.55, -0.4],
      [0.75, 0.6, -0.3],
      [-0.95, -0.25, -0.1],
      [1, -0.3, -0.15],
    ] as const)
      g.add(onSkin(part(flat(starShape(0.095), 0.02), '#ffe58a'), x, y, z, -0.012));
    return g;
  },
  // a little cape: its ribbon runs from high on the back to under the chin, with a gold bell
  () => {
    const g = new Group();
    const cloth = part(
      new CylinderGeometry(0.53, 0.8, 0.6, 24, 1, true, Math.PI * 0.62, Math.PI * 0.76),
      '#ef4f5f',
      0,
      0.04,
      0,
    );
    cloth.material.side = 2;
    const ribbon = part(new TorusGeometry(0.615, 0.035, 10, 40), '#d93a4c');
    ribbon.rotation.x = Math.PI / 2 + 0.62;
    const bell = part(ball(0.075, 14), '#ffc93f');
    onSkin(bell, 0, -0.58, 0.81, 0.02);
    g.add(cloth, ribbon, bell);
    return g;
  },
  // a flower by the horn
  () => {
    const g = new Group();
    const f = new Group();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const petal = part(ball(0.07, 12), '#ffffff', Math.cos(a) * 0.085, Math.sin(a) * 0.085, 0);
      petal.scale.z = 0.5;
      f.add(petal);
    }
    f.add(part(ball(0.055, 12), '#ffc93f', 0, 0, 0.03));
    g.add(onSkin(f, 0.62, 0.62, 0.62, 0.02));
    return g;
  },
  // a crown between the horns
  () => {
    const g = new Group();
    g.add(part(new CylinderGeometry(0.19, 0.17, 0.12, 20), '#ffc93f', 0, 0.68, 0));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
      g.add(
        part(new ConeGeometry(0.065, 0.16, 10), '#ffc93f', Math.cos(a) * 0.14, 0.8, Math.sin(a) * 0.14),
        part(ball(0.032, 10), '#ff5d86', Math.cos(a) * 0.14, 0.89, Math.sin(a) * 0.14),
      );
    }
    return g;
  },
];

/** The snack itself, a fruit about a hand wide. */
function fruit(kind: number) {
  const g = new Group();
  const leaf = (y: number) => {
    const l = part(ball(0.06, 10), '#4fae4a', 0.05, y, 0);
    l.scale.set(1.3, 0.35, 0.7);
    return l;
  };
  if (kind === 0) {
    const berry = part(ball(0.17, 18), '#ff4d6d');
    berry.scale.set(1, 1.2, 1);
    g.add(berry);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const l = part(ball(0.055, 8), '#4fae4a', Math.cos(a) * 0.07, 0.19, Math.sin(a) * 0.07);
      l.scale.set(1, 0.4, 1);
      g.add(l, part(ball(0.014, 6), '#ffe9a8', Math.cos(a) * 0.165, 0.03, Math.sin(a) * 0.165));
    }
  } else if (kind === 2) {
    const b = part(new TorusGeometry(0.2, 0.07, 12, 20, Math.PI * 0.85), '#ffd43f', 0, 0.12, 0);
    b.rotation.z = Math.PI * 1.08;
    g.add(b);
  } else if (kind === 5) {
    for (const [x, y] of [
      [-0.11, 0.08],
      [0, 0.1],
      [0.11, 0.08],
      [-0.06, -0.02],
      [0.06, -0.02],
      [0, -0.12],
    ] as const)
      g.add(part(ball(0.075, 12), '#8a5fe0', x, y, 0));
    g.add(leaf(0.19));
  } else {
    g.add(part(ball(0.17, 18), (['', '#ff9130', '', '#7ed957', '#4f86e8'] as const)[kind] ?? '#4f86e8'));
    g.add(leaf(0.18));
  }
  bake(g);
  return g;
}

function bake(g: Group) {
  g.traverse((o) => {
    if (o instanceof Mesh) o.castShadow = true;
  });
  markStatic(g);
  mergeStatic(g, { colors: true });
  // like the rest of the friend: over its see-through shape
  g.traverse((o) => {
    o.renderOrder = 2;
  });
}

/** Seconds: the fruit is at the mouth, each bite, swallowed, something new to wear pops out, all over. */
const REACH = 0.5;
const BITES = [0.62, 0.86, 1.1];
const DOWN = 1.2;
const POP = 1.55;
const OVER = 2.6;

export interface Treats {
  /** Show it as it is after this many snacks (a feed already on its way to it goes on). */
  set(fed: number): void;
  /** It eats the snack that makes it this many. */
  feed(fed: number): void;
  /** How big it should be now. */
  size(): number;
  /** 0–1: how far it turns to the child while it eats. */
  readonly facing: number;
  update(dt: number): void;
}

export function createTreats(o: {
  friend: Friend;
  calm: boolean;
  /** New things on it: shaders made ready before they are seen. */
  prepare(g: Group): void;
  /** A bite (`last` = swallowed). */
  bite(last: boolean): void;
  sparkle(high: number, n: number): void;
}): Treats {
  const { friend } = o;
  const { look } = friend;
  let fed = -1;
  let shown = 0;
  let t = OVER;
  let kind = PLAIN;
  let facing = 0;
  let worn: Group | null = null;
  let fresh: Group | null = null;
  let snack: Group | null = null;
  const skinWas = look.skin.clone();
  const skinTo = look.skin.clone();
  // the open mouth, over the smile
  const maw = new Mesh(ball(0.15, 18), toyMaterial('#8f2745', { finish: 'satin' }));
  const tongue = new Mesh(ball(0.085, 12), toyMaterial('#ff9db0', { finish: 'satin' }));
  const mouth = new Group();
  tongue.position.set(0, -0.055, 0.035);
  mouth.add(maw, tongue);
  mouth.scale.set(1, 1, 0.35);
  onSkin(mouth, 0, -0.12, 1, 0);
  mouth.visible = false;
  mouth.traverse((m) => {
    m.renderOrder = 2;
  });
  look.body.add(mouth);

  const paint = (k: number) => {
    const [, feet] = COATS[k] ?? COATS[PLAIN];
    for (const f of look.feet) f.material = toyMaterial(feet);
  };
  const clear = (g: Group | null) => {
    if (g) releaseTree(g);
  };
  /** Everything it has, in one piece; the one it just got stays apart so it can pop out. */
  const wear = (n: number, pop: boolean) => {
    clear(worn);
    clear(fresh);
    worn = new Group();
    fresh = null;
    for (const make of WEAR.slice(0, pop ? n - 1 : n)) worn.add(make());
    bake(worn);
    look.body.add(worn);
    if (pop) {
      fresh = WEAR[n - 1]?.() ?? null;
      if (fresh) {
        bake(fresh);
        fresh.scale.setScalar(0.001);
        look.body.add(fresh);
        o.prepare(fresh);
      }
    }
  };
  const settle = () => {
    t = OVER;
    look.skin.copy(skinTo);
    paint(kind);
    mouth.visible = false;
    look.full = 0;
    clear(snack);
    snack = null;
    fresh?.scale.setScalar(1);
    shown = fed;
  };
  const colour = (n: number) => (n > 0 ? treatAt(n - 1) : PLAIN);

  return {
    set(n) {
      if (n === fed) return;
      fed = n;
      kind = colour(n);
      skinTo.set((COATS[kind] ?? COATS[PLAIN])[0]);
      wear(friendWear(n), false);
      settle();
    },
    feed(n) {
      if (t < OVER) settle();
      const more = friendWear(n) > friendWear(fed);
      if (more || !worn) wear(friendWear(n), more);
      skinWas.copy(look.skin);
      fed = n;
      kind = colour(n);
      skinTo.set((COATS[kind] ?? COATS[PLAIN])[0]);
      snack = fruit(kind);
      friend.group.add(snack);
      snack.visible = false;
      o.prepare(snack);
      t = 0;
      friend.surprise();
    },
    size: () => friendSize(shown),
    get facing() {
      return facing;
    },
    update(dt) {
      const want = t < OVER - 0.4 ? 1 : 0;
      facing += (want - facing) * (1 - Math.exp(-dt * 7));
      if (t >= OVER) return;
      const was = t;
      t += dt;
      const passed = (at: number) => was < at && t >= at;
      const go = Math.min(1, t / REACH);
      if (snack) {
        snack.visible = true;
        // an arc from in front, over its head, down to the mouth; calm: it is simply held there
        const k = o.calm ? 1 : 1 - (1 - go) ** 2;
        snack.position.set((1 - k) * 0.7, 2.1 + (0.62 - 2.1) * k * k, 1.9 + (0.78 - 1.9) * k);
        if (!o.calm) snack.rotation.set(0, (1 - k) * 5, (1 - k) * 2);
        const left = 1 - BITES.filter((b) => t >= b).length / BITES.length;
        snack.scale.setScalar(Math.max(0.001, 1.15 * (0.35 + 0.65 * left) * (left ? 1 : 0)));
      }
      BITES.forEach((b, i) => {
        if (!passed(b)) return;
        friend.chew();
        o.bite(i === BITES.length - 1);
      });
      // wide open for the fruit, then munching, then the smile is back
      const open =
        t < REACH
          ? Math.max(0, (go - 0.35) / 0.65)
          : t < DOWN
            ? 0.35 + 0.65 * Math.abs(Math.cos((t - 0.5) * 13))
            : 0;
      mouth.visible = open > 0.03;
      mouth.scale.set(0.75 + open * 0.25, Math.max(0.05, open), 0.35);
      // the colour comes up as it swallows, and it is round and full for a moment
      const change = Math.min(1, Math.max(0, (t - DOWN) / 0.45));
      look.skin.lerpColors(skinWas, skinTo, change);
      look.full = t < DOWN ? 0 : Math.sin(Math.min(1, (t - DOWN) / (OVER - DOWN)) * Math.PI) ** 0.7;
      if (passed(DOWN)) {
        clear(snack);
        snack = null;
        paint(kind);
        shown = fed;
        friend.cheer(true);
        o.sparkle(0.9, 26);
      }
      if (fresh) {
        const p = Math.min(1, Math.max(0, (t - POP) / 0.45));
        fresh.scale.setScalar(
          o.calm ? (p > 0 ? 1 : 0.001) : Math.max(0.001, p + Math.sin(p * Math.PI) * 0.45),
        );
        if (passed(POP)) o.sparkle(1.2, 30);
      }
      if (t >= OVER) settle();
    },
  };
}
