import { ConeGeometry, CylinderGeometry, Group, Mesh, SphereGeometry, TorusGeometry } from 'three/webgpu';
import { bakeParts, markStatic, mergeStatic } from '../geo/merge';
import { ball, cached, capsule, disc, roundedBox } from '../geo/shapes';
import { toyMaterial } from '../tsl/materials';
import { eyes } from './eyes';

/**
 * Sea friends (V3 5.1): the coral village and its four games share these toys. Every one faces +Z and stands on
 * (or floats round) its own origin. Only fetched with the island or one of its games.
 */
const satin = (hex: string) => toyMaterial(hex, { finish: 'satin' });

/** A plump reef fish about 0.6 long: two bands, a fan tail and side fins. `userData.tail` swings. */
export function reefFish(scale = 1, color = '#ff9d4d', band = '#fff6e6'): Group {
  const g = new Group();
  const body = new Mesh(ball(0.2, 18), satin(color));
  body.scale.set(0.66, 0.95, 1.25);
  const bands = [-0.07, 0.1].map((z, i) => {
    const m = new Mesh(new TorusGeometry(i ? 0.148 : 0.172, 0.026, 8, 24), satin(band));
    m.scale.set(0.69, 0.98, 1);
    m.position.z = z;
    return m;
  });
  const top = new Mesh(ball(0.1, 12), satin(color));
  top.scale.set(0.22, 0.9, 1.1);
  top.position.set(0, 0.19, -0.04);
  g.add(body, ...bands, top);
  for (const s of [-1, 1]) {
    const fin = new Mesh(ball(0.075, 10), satin(band));
    fin.scale.set(1.1, 0.25, 0.8);
    fin.position.set(s * 0.17, -0.04, 0.03);
    fin.rotation.z = -s * 0.5;
    g.add(fin);
  }
  eyes(g, 0.05, 0.19, 0.075, 0.04);
  const tail = new Group();
  tail.position.z = -0.23;
  for (const s of [-1, 1]) {
    const leaf = new Mesh(ball(0.1, 10), satin(color));
    leaf.scale.set(0.24, 0.62, 1);
    leaf.position.set(0, s * 0.065, -0.07);
    leaf.rotation.x = s * 0.6;
    tail.add(leaf);
  }
  bakeParts(tail);
  g.userData.tail = tail;
  const all = bakeParts(g);
  all.add(tail);
  all.scale.setScalar(scale);
  return all;
}

/** A round-headed octopus about 1 tall with eight curled legs. `userData.legs` = the eight leg groups. */
export function octopus(scale = 1, color = '#ff8f9f', cheek = '#ff6f86'): Group {
  const g = new Group();
  const still = new Group();
  const head = new Mesh(ball(0.36, 22), toyMaterial(color));
  head.scale.set(1, 1.08, 0.95);
  head.position.y = 0.64;
  still.add(head);
  for (const s of [-1, 1]) {
    const c = new Mesh(ball(0.06, 10), toyMaterial(cheek));
    c.scale.set(1, 0.7, 0.5);
    c.position.set(s * 0.26, 0.54, 0.24);
    still.add(c);
  }
  // a small round mouth
  const mouth = new Mesh(new TorusGeometry(0.032, 0.014, 8, 16), toyMaterial(cheek));
  mouth.position.set(0, 0.49, 0.335);
  still.add(mouth);
  eyes(still, 0.64, 0.3, 0.13, 0.075, 0.545);
  g.add(bakeParts(still));
  const legs: Group[] = [];
  for (let i = 0; i < 8; i++) {
    const leg = new Group();
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    leg.rotation.y = a;
    leg.position.y = 0.36;
    // four balls along a curl, each a little smaller
    for (const [x, y, r] of [
      [0.2, -0.05, 0.12],
      [0.33, -0.19, 0.105],
      [0.45, -0.26, 0.09],
      [0.56, -0.22, 0.07],
    ] as const) {
      const b = new Mesh(ball(r, 12), toyMaterial(color));
      b.position.set(0, y, x);
      leg.add(b);
    }
    g.add(bakeParts(leg));
    legs.push(leg);
  }
  g.userData.legs = legs;
  g.scale.setScalar(scale);
  return g;
}

/** A yellow toy submarine about 1.5 long, nose along +Z. `userData.prop` = the propeller, `lamp` = its lamp. */
export function submarine(scale = 1, color = '#ffd23f', trim = '#ff7f6b'): Group {
  const g = new Group();
  const still = new Group();
  const add = (m: Mesh, x: number, y: number, z: number) => {
    m.position.set(x, y, z);
    still.add(m);
    return m;
  };
  add(new Mesh(capsule(0.38, 0.7), toyMaterial(color)), 0, 0, 0).rotation.x = Math.PI / 2;
  add(new Mesh(roundedBox(0.36, 0.34, 0.5, 0.12), toyMaterial(color)), 0, 0.44, 0.02);
  add(new Mesh(roundedBox(0.42, 0.07, 0.56, 0.03), toyMaterial(trim)), 0, 0.62, 0.02);
  // periscope
  add(new Mesh(new CylinderGeometry(0.035, 0.035, 0.34, 10), toyMaterial('#e9edf5')), 0, 0.8, -0.06);
  add(new Mesh(capsule(0.05, 0.1), toyMaterial(trim)), 0, 0.98, 0).rotation.x = Math.PI / 2;
  // three round windows each side and a big front one
  for (const s of [-1, 1])
    for (const z of [-0.32, 0, 0.32]) {
      add(
        new Mesh(new TorusGeometry(0.105, 0.03, 8, 22), toyMaterial('#ffffff')),
        s * 0.37,
        0.05,
        z,
      ).rotation.y = Math.PI / 2;
      add(new Mesh(disc(0.1, 0.03, 20), toyMaterial('#8fdcff')), s * 0.365, 0.05, z).rotation.z = Math.PI / 2;
    }
  add(new Mesh(new TorusGeometry(0.2, 0.04, 10, 28), toyMaterial('#ffffff')), 0, 0.06, 0.66);
  const glass = add(new Mesh(ball(0.2, 18), toyMaterial('#8fdcff')), 0, 0.06, 0.62);
  glass.scale.z = 0.55;
  for (const s of [-1, 1]) {
    const fin = add(new Mesh(roundedBox(0.34, 0.06, 0.2, 0.025), toyMaterial(trim)), s * 0.4, -0.08, -0.5);
    fin.rotation.y = s * 0.3;
  }
  add(new Mesh(roundedBox(0.06, 0.44, 0.2, 0.025), toyMaterial(trim)), 0, 0.1, -0.68);
  g.add(bakeParts(still));
  const prop = new Group();
  prop.position.set(0, 0, -0.82);
  prop.add(new Mesh(ball(0.07, 10), toyMaterial('#e9edf5')));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const blade = new Mesh(ball(0.12, 10), toyMaterial('#e9edf5'));
    blade.scale.set(0.45, 1, 0.18);
    blade.position.set(Math.sin(a) * 0.14, Math.cos(a) * 0.14, 0);
    blade.rotation.set(0, 0.5, -a);
    prop.add(blade);
  }
  g.add(bakeParts(prop));
  g.userData.prop = prop;
  g.scale.setScalar(scale);
  return g;
}

/** A round jellyfish about 0.6 tall, with a scalloped rim and wavy arms. */
export function jellyfish(scale = 1, color = '#e6b3ff'): Group {
  const g = new Group();
  const bell = new Mesh(
    cached('jelly-bell', () => new SphereGeometry(0.26, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.55)),
    toyMaterial(color, { rimStrength: 0.5 }),
  );
  bell.position.y = 0.32;
  g.add(bell);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const b = new Mesh(ball(0.055, 8), toyMaterial(color, { rimStrength: 0.5 }));
    b.position.set(Math.cos(a) * 0.24, 0.29, Math.sin(a) * 0.24);
    g.add(b);
    if (i % 2) continue;
    for (let k = 0; k < 4; k++) {
      const arm = new Mesh(ball(0.032 - k * 0.004, 8), toyMaterial('#ffffff', { rimStrength: 0.5 }));
      arm.position.set(Math.cos(a) * (0.13 + (k % 2) * 0.03), 0.22 - k * 0.075, Math.sin(a) * 0.13);
      g.add(arm);
    }
  }
  eyes(g, 0.4, 0.2, 0.085, 0.04);
  const all = bakeParts(g);
  all.scale.setScalar(scale);
  return all;
}

/** One scallop half, hinge at the origin, opening toward +Z: a fan of ribs. */
export function scallop(color = '#ffc4d6', rib = '#ff9fbb'): Group {
  const g = new Group();
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = ((i - (n - 1) / 2) / (n - 1)) * 2.1;
    const len = 0.92 - Math.abs(a) * 0.13;
    const m = new Mesh(new ConeGeometry(0.13, len, 10), toyMaterial(i % 2 ? rib : color));
    m.scale.set(1, 1, 0.42);
    // the cone's tip at the hinge, its round end out on the fan's edge
    m.rotation.set(-Math.PI / 2, 0, 0);
    const arm = new Group();
    m.position.z = len / 2;
    const knob = new Mesh(ball(0.13, 12), toyMaterial(i % 2 ? rib : color));
    knob.scale.set(1, 0.42, 0.7);
    knob.position.z = len;
    arm.add(m, knob);
    arm.rotation.y = a;
    g.add(arm);
  }
  const hinge = new Mesh(capsule(0.09, 0.3), toyMaterial(rib));
  hinge.rotation.z = Math.PI / 2;
  g.add(hinge);
  mergeStatic(markStatic(g), { colors: true });
  return g;
}

/** Branching coral: a trunk that forks twice, knobbly ends. About 1 tall. */
export function branchCoral(scale = 1, color = '#ff7f8f', seed = 0): Group {
  const g = new Group();
  const mat = toyMaterial(color, { finish: 'satin' });
  const limb = (
    x: number,
    y: number,
    z: number,
    tilt: number,
    yaw: number,
    len: number,
    r: number,
    d: number,
  ) => {
    const m = new Mesh(new CylinderGeometry(r * 0.72, r, len, 8), mat);
    const ux = Math.sin(tilt) * Math.cos(yaw);
    const uz = Math.sin(tilt) * Math.sin(yaw);
    const uy = Math.cos(tilt);
    m.position.set(x + (ux * len) / 2, y + (uy * len) / 2, z + (uz * len) / 2);
    m.rotation.set(Math.sin(yaw) * tilt, 0, -Math.cos(yaw) * tilt);
    g.add(m);
    const [ex, ey, ez] = [x + ux * len, y + uy * len, z + uz * len];
    const tip = new Mesh(ball(r * (d ? 0.78 : 1.05), 8), mat);
    tip.position.set(ex, ey, ez);
    g.add(tip);
    if (!d) return;
    for (let i = 0; i < 2 + (d > 1 ? 1 : 0); i++)
      limb(
        ex,
        ey,
        ez,
        tilt * 0.45 + 0.52,
        yaw + i * (d > 1 ? 2.1 : 2.7) + seed * 1.3 + d,
        len * 0.68,
        r * 0.72,
        d - 1,
      );
  };
  limb(0, 0, 0, 0.08, seed, 0.36, 0.085, 2);
  const all = bakeParts(g);
  all.scale.setScalar(scale);
  return all;
}
