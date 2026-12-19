/**
 * The rainbow island's own landscape (V2 4.2) — what makes island 2 more than a flat lawn:
 *   • a pebble ring path in rainbow order linking all eight portals,
 *   • a little lilac cliff at the back with a waterfall splashing into a pond on the path,
 *     and a rainbow bridge carrying the path over the pond,
 *   • cotton-candy trees in the rim gaps, soft hills, and petal dots scattered over the lawn,
 *   • the shared rainbow dress outside: foam on the water, flower tufts, tiny islets.
 * Everything sits between portals (never on the camera's line to one — the camera looks at a portal from
 * outside it), static parts are marked for the hub's merge pass, the waterfall streaks move (still under
 * reduced motion). Fewer petals on low tiers.
 */
import { Color, CylinderGeometry, Group, InstancedMesh, Mesh, Object3D, TorusGeometry } from 'three/webgpu';
import { createRng } from '../../domain/rng/rng';
import { markStatic } from '../../engine/geo/merge';
import { ball, disc, roundedBox } from '../../engine/geo/shapes';
import { rainbowDress } from '../../engine/rainbow/dress';
import { toyMaterial, waterMaterial } from '../../engine/tsl/materials';
import type { Obstacle } from './wander';

const PATH_R = 4.7;
const RAINBOW = ['#ff6f91', '#ffa94d', '#ffd84d', '#7ee08a', '#4fc3ff', '#9f8cff', '#e08cf0'] as const;
const CANDY = ['#ff8fbf', '#8fd8ff', '#c9a8ff', '#ffd75e'] as const;
/** Where the pond (with the bridge) and the waterfall cliff sit: the gap between 🚂 (90°) and 🐝 (135°). */
export const POND_DEG = 112.5;
/** Cotton-candy trees: rim gaps not taken by decorations (22.5 ferris, 67.5 carousel, 160 balloon, 247.5 boat). */
export const CANDY_TREE_DEG: readonly number[] = [202.5, 292.5, 337.5];
/** Soft hills on the rim, also clear of portals and decorations. */
const HILL_DEG: readonly number[] = [185, 355];

export interface RainbowIsland {
  group: Group;
  obstacles: Obstacle[];
  update(dt: number): void;
  dispose(): void;
}

const at = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r, a };
};

export function rainbowIsland(o: {
  portalDegs: readonly number[];
  low: boolean;
  calm: boolean;
  emit?: (p: { x: number; y: number; z: number }, n: number) => void;
}): RainbowIsland {
  const rng = createRng('rainbow-island-land');
  const group = new Group();
  group.name = 'rainbow-land';
  const statics = new Group();
  group.add(statics);
  const obstacles: Obstacle[] = [];
  const nearPortal = (deg: number, gapDeg: number) =>
    o.portalDegs.some(
      (p) =>
        Math.abs(Math.atan2(Math.sin(((deg - p) * Math.PI) / 180), Math.cos(((deg - p) * Math.PI) / 180))) <
        (gapDeg * Math.PI) / 180,
    );

  // ── pebble ring path: rainbow-ordered pebbles between portals (skips the pedestals and the bridge)
  for (let deg = 0; deg < 360; deg += 4.2) {
    if (nearPortal(deg, 12.5) || Math.abs(deg - POND_DEG) < 9) continue;
    const p = at(deg + (rng.float() - 0.5) * 1.2, PATH_R + (rng.float() - 0.5) * 0.18);
    const col = RAINBOW[Math.floor(((deg + 22.5) % 360) / (360 / RAINBOW.length))] as string;
    const pebble = new Mesh(disc(0.13 + rng.float() * 0.05, 0.06, 12), toyMaterial(col, { finish: 'satin' }));
    pebble.position.set(p.x, 0.27, p.z);
    pebble.scale.set(1, 1, 0.75);
    pebble.rotation.y = rng.float() * Math.PI;
    statics.add(pebble);
  }

  // ── the pond on the path, the cliff behind it, the waterfall between them
  const pond = at(POND_DEG, PATH_R);
  const pondRim = new Mesh(disc(0.66, 0.16, 32), toyMaterial('#f6e7ff', { finish: 'satin' }));
  pondRim.position.set(pond.x, 0.2, pond.z);
  const pondWater = new Mesh(disc(0.56, 0.04, 32), waterMaterial('#3fb8e0', '#9be7ff', 0.6));
  pondWater.position.set(pond.x, 0.29, pond.z);
  statics.add(pondRim);
  group.add(pondWater);
  obstacles.push({ x: pond.x, z: pond.z, r: 0.7, interesting: true });

  const cliffAt = at(POND_DEG, 6.05);
  const cliff = new Group();
  cliff.position.set(cliffAt.x, 0.2, cliffAt.z);
  cliff.lookAt(0, 0.2, 0);
  const rock = toyMaterial('#c9b3f0', { finish: 'matte' });
  const rock2 = toyMaterial('#dccbff', { finish: 'matte' });
  const tiers: [number, number, number, number][] = [
    // x, y, radius, height
    [0, 0.32, 0.9, 0.64],
    [-0.15, 0.85, 0.66, 0.5],
    [0.12, 1.25, 0.46, 0.4],
  ];
  tiers.forEach(([x, y, r, h], i) => {
    const t = new Mesh(new CylinderGeometry(r * 0.9, r, h, 10), i % 2 ? rock2 : rock);
    t.position.set(x, y, -0.15);
    t.rotation.y = i * 0.7;
    cliff.add(t);
  });
  const moss = new Mesh(ball(0.36, 14), toyMaterial('#9fe3a8', { finish: 'matte' }));
  moss.scale.set(1.2, 0.45, 1);
  moss.position.set(0.1, 1.48, -0.15);
  cliff.add(moss);
  statics.add(cliff);
  obstacles.push({ x: cliffAt.x, z: cliffAt.z, r: 0.95 });

  // the waterfall: a pale sheet from the cliff top down to the pond, light streaks sliding down it
  const fall = new Group();
  fall.position.copy(cliff.position);
  fall.quaternion.copy(cliff.quaternion);
  const sheet = new Mesh(roundedBox(0.46, 1.3, 0.06, 0.03), toyMaterial('#8fe0ff', { rimStrength: 0.5 }));
  sheet.position.set(0, 0.75, 0.62);
  sheet.rotation.x = -0.18;
  fall.add(sheet);
  const streakMat = toyMaterial('#ffffff', { finish: 'satin' });
  const streaks: Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const s = new Mesh(roundedBox(0.06, 0.24, 0.02, 0.01), streakMat);
    s.position.set(-0.1 + (i % 3) * 0.1, 0, 0.66);
    s.userData.k = i / 4;
    fall.add(s);
    streaks.push(s);
  }
  const splash: Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const f = new Mesh(ball(0.1, 10), toyMaterial('#ffffff', { finish: 'matte' }));
    f.position.set(-0.12 + i * 0.12, 0.12, 0.85);
    fall.add(f);
    splash.push(f);
  }
  group.add(fall);

  // the rainbow bridge carries the path over the pond (along the ring, so the path reads unbroken)
  const bridge = new Group();
  bridge.position.set(pond.x, 0.22, pond.z);
  bridge.rotation.y = -pond.a; // its arch runs along the ring's tangent
  RAINBOW.slice(0, 5).forEach((c, i) => {
    const arc = new Mesh(
      new TorusGeometry(0.78, 0.035, 6, 24, Math.PI),
      toyMaterial(c, { rimStrength: 0.5 }),
    );
    arc.position.x = -0.16 + i * 0.08;
    arc.rotation.y = Math.PI / 2;
    arc.scale.set(1, 0.5, 1);
    bridge.add(arc);
  });
  statics.add(bridge);

  // ── cotton-candy trees (striped stick + three puffs)
  CANDY_TREE_DEG.forEach((deg, i) => {
    const p = at(deg, 6.0);
    const tree = new Group();
    tree.position.set(p.x, 0.25, p.z);
    const stick = new Mesh(
      new CylinderGeometry(0.06, 0.08, 0.85, 8),
      toyMaterial('#fff4f8', { finish: 'satin' }),
    );
    stick.position.y = 0.42;
    tree.add(stick);
    for (let k = 0; k < 3; k++) {
      const puff = new Mesh(
        ball(0.32 - k * 0.05, 16),
        toyMaterial(CANDY[(i + k) % CANDY.length] as string, { finish: 'satin' }),
      );
      puff.position.set((k - 1) * 0.22, 0.9 + (k === 1 ? 0.22 : 0), (k % 2) * 0.1);
      tree.add(puff);
    }
    statics.add(tree);
    obstacles.push({ x: p.x, z: p.z, r: 0.5 });
  });

  // ── soft hills on the rim
  for (const deg of HILL_DEG) {
    const p = at(deg, 6.15);
    const hill = new Mesh(ball(0.8, 18), toyMaterial(rng.pick(['#9fe0b0', '#ffc2dc']), { finish: 'matte' }));
    hill.scale.set(1.1, 0.34, 0.75);
    hill.position.set(p.x, 0.12, p.z);
    hill.rotation.y = -p.a;
    statics.add(hill);
  }

  // ── petal dots over the lawn (one draw call), clear of the tree, portals, path and pond
  const petalCount = o.low ? 40 : 110;
  const petals = new InstancedMesh(
    disc(0.07, 0.02, 8),
    toyMaterial('#ffffff', { finish: 'satin' }),
    petalCount,
  );
  const tmp = new Object3D();
  let n = 0;
  for (let tries = 0; tries < petalCount * 6 && n < petalCount; tries++) {
    const deg = rng.float() * 360;
    const r = 1.4 + rng.float() * 4.9;
    if (Math.abs(r - PATH_R) < 1.05 && nearPortal(deg, 16)) continue;
    if (Math.abs(r - PATH_R) < 0.25) continue;
    const p = at(deg, r);
    if (Math.hypot(p.x - pond.x, p.z - pond.z) < 0.9) continue;
    tmp.position.set(p.x, 0.255, p.z);
    tmp.rotation.set(0, rng.float() * Math.PI, 0);
    tmp.scale.setScalar(0.8 + rng.float() * 0.7);
    tmp.updateMatrix();
    petals.setMatrixAt(n, tmp.matrix);
    petals.setColorAt(n, new Color(rng.pick(['#ffffff', '#ffc4dd', '#fff1a8', '#d9ccff'])));
    n++;
  }
  petals.count = n;
  if (petals.instanceColor) petals.instanceColor.needsUpdate = true;
  group.add(petals);

  // ── the shared rainbow dress around the island (foam at the hub's sea level, no extra rainbow: the hub has one)
  const dress = rainbowDress({
    radius: 7.0,
    low: o.low,
    calm: o.calm,
    seed: 'hub-2',
    arc: false,
    foamY: -0.58,
    flowers: false,
    ...(o.emit ? { emit: o.emit } : {}),
  });
  group.add(dress.group);

  for (const g of [cliff, bridge, ...statics.children.filter((c) => c instanceof Group)])
    g.traverse((m) => {
      if (m instanceof Mesh) m.castShadow = true;
    });
  statics.traverse((m) => {
    if (m instanceof Mesh) m.receiveShadow = true;
  });
  markStatic(statics);
  let t = 0;
  return {
    group,
    obstacles,
    update(dt) {
      dress.update(dt);
      if (o.calm) return;
      t += dt;
      for (const s of streaks) {
        const k = ((s.userData.k as number) + t * 0.9) % 1;
        s.position.y = 1.3 - k * 1.15;
      }
      splash.forEach((f, i) => {
        f.scale.setScalar(0.8 + Math.abs(Math.sin(t * 5 + i * 1.7)) * 0.5);
      });
    },
    dispose() {
      dress.dispose();
      petals.dispose();
    },
  };
}
