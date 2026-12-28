/**
 * The rainbow island's own landscape (V2 4.2) — what makes island 2 more than a flat lawn:
 *   • a pebble ring path in rainbow order linking all eight portals,
 *   • a little lilac cliff inside the ring with a waterfall curving down into a pond on the path,
 *     and a rainbow bridge carrying the path over the pond,
 *   • cotton-candy trees in the rim gaps, soft hills, and petal dots scattered over the lawn,
 *   • the shared rainbow dress outside: foam on the water, flower tufts, tiny islets.
 * Everything sits between portals (never on the camera's line to one — the camera looks at a portal from
 * outside it), static parts are marked for the hub's merge pass, the waterfall streaks move (still under
 * reduced motion). Fewer petals on low tiers.
 */
import {
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Mesh,
  Object3D,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three/webgpu';
import { createRng } from '../../../domain/rng/rng';
import { markStatic } from '../../../engine/geo/merge';
import { ball, blob, disc } from '../../../engine/geo/shapes';
import { rainbowDress } from '../../../engine/rainbow/dress';
import { toyMaterial, waterMaterial } from '../../../engine/tsl/materials';
import { WAVES_TOY } from '../../../engine/water/waves';
import type { Obstacle } from '../paths';

const PATH_R = 4.7;
/** The waterfall cliff, inside the portal ring (behind the pond as the camera sees it from outside). */
const CLIFF_R = 3.25;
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
  const pondWater = new Mesh(disc(0.56, 0.04, 32), waterMaterial('#3fb8e0', '#9be7ff', 0.6, WAVES_TOY));
  pondWater.position.set(pond.x, 0.29, pond.z);
  statics.add(pondRim);
  group.add(pondWater);
  obstacles.push({ x: pond.x, z: pond.z, r: 0.7 });

  // the cliff stands inside the portal ring, behind the pond (V3 1.3 art review): out on the rim it came into
  // the foreground whenever the camera looked at 🚂 or 🐝 from outside, a big blurred lilac cake
  const cliffAt = at(POND_DEG, CLIFF_R);
  const cliff = new Group();
  cliff.position.set(cliffAt.x, 0.2, cliffAt.z);
  cliff.lookAt(cliffAt.x * 2, 0.2, cliffAt.z * 2); // its face (local +z) looks out, at the pond and the camera
  const rock = toyMaterial('#c9b3f0', { finish: 'matte' });
  const rock2 = toyMaterial('#dccbff', { finish: 'matte' });
  const moss = toyMaterial('#9fe3a8', { finish: 'matte' });
  // a cluster of soft rocks of different heights, not a centred stack (that read as a cake), the tallest at
  // the back left with the water's lip in front of it (ART_BIBLE §3: round shapes, no hard rims)
  const rocks: [number, number, number, number, number][] = [
    // x, y, z, radius, squash
    [0.05, 0.3, 0, 0.82, 0.5],
    [-0.38, 0.78, -0.18, 0.52, 1.0],
    [0.45, 0.58, -0.08, 0.44, 0.8],
    [-0.12, 1.22, -0.28, 0.36, 0.95],
    [0.3, 0.95, -0.3, 0.3, 0.9],
  ];
  rocks.forEach(([x, y, z, r, sq], i) => {
    const t = new Mesh(blob(r, rng, 0.12, 3), i % 2 ? rock2 : rock);
    t.scale.set(1, sq, 0.95);
    t.position.set(x, y, z);
    cliff.add(t);
    if (i === 0) return;
    // a cushion of moss on top, and a flower on every other rock
    const m = new Mesh(ball(r * 0.5, 12), moss);
    m.scale.set(1.25, 0.38, 1.1);
    m.position.set(x - r * 0.1, y + r * sq * 0.82, z - r * 0.1);
    cliff.add(m);
    if (i % 2) {
      const fl = new Mesh(ball(0.07, 8), toyMaterial(CANDY[i % CANDY.length] as string));
      fl.position.set(x + r * 0.4, y + r * sq * 0.7, z + r * 0.4);
      cliff.add(fl);
    }
  });
  statics.add(cliff);
  obstacles.push({ x: cliffAt.x, z: cliffAt.z, r: 0.85 });

  // the waterfall: a rounded stream that curves off the top lip and drops into the pond, bubbles sliding down
  // it, foam where it lands and a ripple ring on the pond (was a flat sheet that read as a sign board)
  const fall = new Group();
  fall.position.copy(cliff.position);
  fall.quaternion.copy(cliff.quaternion);
  const lipZ = 0.32;
  const landZ = PATH_R - CLIFF_R - 0.2; // in the pond's inner half
  const path = new CatmullRomCurve3([
    new Vector3(-0.15, 1.42, lipZ - 0.3),
    new Vector3(-0.12, 1.4, lipZ - 0.05),
    new Vector3(-0.06, 1.0, lipZ + 0.35),
    new Vector3(-0.02, 0.5, landZ - 0.12),
    new Vector3(0, 0.22, landZ),
  ]);
  const stream = new Mesh(
    new TubeGeometry(path, 24, 0.08, 10, false),
    toyMaterial('#7fd8ff', { rimStrength: 0.6 }),
  );
  stream.scale.x = 2.8; // wide and shallow, a ribbon of water rather than a pipe
  fall.add(stream);
  // the bubbles sliding down the stream and the foam where it lands: one instanced mesh, one draw (V3 1.4)
  const STREAKS = 5;
  const FOAM = 6;
  const bubbles = new InstancedMesh(ball(1, 10), toyMaterial('#ffffff', { finish: 'satin' }), STREAKS + FOAM);
  const bub = new Object3D();
  const placeBubbles = (time: number) => {
    for (let i = 0; i < STREAKS; i++) {
      const k = (i / STREAKS + time * 0.7) % 1;
      path.getPoint(0.15 + k * 0.85, bub.position);
      bub.position.x = bub.position.x * stream.scale.x + ((i % 3) - 1) * 0.11;
      bub.position.y += 0.06;
      bub.scale.set(0.05, 0.09, 0.05);
      bub.updateMatrix();
      bubbles.setMatrixAt(i, bub.matrix);
    }
    for (let i = 0; i < FOAM; i++) {
      const fa = (i / FOAM) * Math.PI * 2;
      bub.position.set(Math.cos(fa) * 0.2, 0.26, landZ + Math.sin(fa) * 0.12);
      const r = 0.085 + (i % 2) * 0.03;
      bub.scale.setScalar(r * (0.8 + Math.abs(Math.sin(time * 5 + i * 1.7)) * 0.5));
      bub.updateMatrix();
      bubbles.setMatrixAt(STREAKS + i, bub.matrix);
    }
    bubbles.instanceMatrix.needsUpdate = true;
  };
  placeBubbles(0);
  fall.add(bubbles);
  const ripple = new Mesh(new TorusGeometry(0.26, 0.018, 6, 32), toyMaterial('#ffffff', { finish: 'satin' }));
  ripple.rotation.x = Math.PI / 2;
  ripple.position.set(0, 0.3, landZ);
  fall.add(ripple);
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
      new CylinderGeometry(0.06, 0.08, 1.2, 10),
      toyMaterial('#fff4f8', { finish: 'satin' }),
    );
    stick.position.y = 0.6;
    tree.add(stick);
    // a taller stick and a five-puff cloud on top, so it reads as a tree, not balloons lying in the bushes
    const color = CANDY[i % CANDY.length] as string;
    for (let k = 0; k < 5; k++) {
      const puff = new Mesh(ball(k === 2 ? 0.34 : 0.24, 16), toyMaterial(color, { finish: 'satin' }));
      const pa = (k / 5) * Math.PI * 2;
      puff.position.set(
        k === 2 ? 0 : Math.cos(pa) * 0.26,
        1.3 + (k === 2 ? 0.14 : (k % 2) * 0.08),
        k === 2 ? 0 : Math.sin(pa) * 0.18,
      );
      tree.add(puff);
    }
    statics.add(tree);
    obstacles.push({ x: p.x, z: p.z, r: 0.5 });
  });

  // ── soft hills on the rim
  for (const deg of HILL_DEG) {
    const p = at(deg, 6.15);
    // green only and low: a pink one in the foreground read as a shapeless blob (V3 1.3 art review)
    const hill = new Mesh(ball(0.8, 18), toyMaterial(rng.pick(['#9fe0b0', '#8fd8a4']), { finish: 'matte' }));
    hill.scale.set(1.1, 0.26, 0.75);
    hill.position.set(p.x, 0.12, p.z);
    hill.rotation.y = -p.a;
    statics.add(hill);
  }

  // ── petal dots over the lawn (one draw call), clear of the tree, portals, path and pond
  // a sprinkle, not confetti: with 110 they drowned the rainbow pebble path (V3 1.3 art review)
  const petalCount = o.low ? 24 : 45;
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
    if (Math.hypot(p.x - cliffAt.x, p.z - cliffAt.z) < 1.0) continue;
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
    foam: false, // the ring only broke the surface here and there, as loose white arcs beside the beach (D93)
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
      placeBubbles(t);
      // the ring spreads out from where the water lands and fades back in
      const rk = (t * 0.6) % 1;
      ripple.scale.setScalar(0.7 + rk * 0.9);
      ripple.visible = rk < 0.85;
    },
    dispose() {
      dress.dispose();
      petals.dispose();
    },
  };
}
