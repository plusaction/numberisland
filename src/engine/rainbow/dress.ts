/**
 * The rainbow island's stage dress (V2 Phase 4.1/4.3): what every rainbow-island stage shares around its
 * little island in the sea, so the eight stages read as one place —
 *   • a foam band where the beach meets the water (breathes slowly),
 *   • tufts of candy-coloured flowers along the island's edge (instanced, sway in the wind),
 *   • a few tiny islets far out at sea with cotton-candy trees,
 *   • a rainbow arc far behind the play area (never in front of it),
 *   • now and then a drift of sparkly pollen.
 * Tier-aware (fewer flowers / no islets on low), still under reduced motion. Never inside the play area:
 * flowers keep to the outer rim, everything else is far out.
 */
import {
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  LatheGeometry,
  Mesh,
  Object3D,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three/webgpu';
import type { Rng } from '../../domain/rng/rng';
import { createRng } from '../../domain/rng/rng';
import { createMeadow, type Meadow } from '../geo/meadow';
import { bakeParts } from '../geo/merge';
import { releaseTree } from '../geo/release';
import { ball, disc } from '../geo/shapes';
import type { Tier } from '../quality/quality';
import { toyMaterial } from '../tsl/materials';

const CANDY = ['#ff8fb8', '#ffd166', '#8ee6a8', '#7fd3f0', '#c7b3ff', '#ffffff'] as const;
const RAINBOW = ['#ff6f91', '#ffc93c', '#7ee08a', '#2fb4cc', '#b9a6f2'] as const;

export interface RainbowDressOptions {
  /** The island top's radius (the play area is inside it). */
  radius: number;
  low: boolean;
  calm: boolean;
  /** Seed so each stage/map gets its own flower layout (still the same every visit). */
  seed: string;
  /** Particles for the pollen drift (skipped when absent). */
  emit?: (at: { x: number; y: number; z: number }, n: number) => void;
  /** The rainbow far behind (off where the scene has its own rainbow, e.g. the hub). Default on. */
  arc?: boolean;
  /** Flower tufts on the rim (off where the scene grows its own). Default on. */
  flowers?: boolean;
  /**
   * A swaying lawn on the rim (V3 1.2), same blades as the hub islands, sized for a stage's thin outer ring.
   * Needs the quality tier for its count; off when absent.
   */
  meadowTier?: Tier;
  /** The round foam band (off for the stages: their play tops bring one in their own shape). Default on. */
  foam?: boolean;
  /** Height of the foam band (the water level). Default -0.9 (stage maps). */
  foamY?: number;
}

export interface RainbowDress {
  group: Group;
  update(dt: number): void;
  dispose(): void;
}

function islet(rng: Rng): Group {
  const g = new Group();
  // a heap of sand with a green cap, foam where it meets the sea (v4.1, D156: it was a flat plate)
  const r = 1.1 + rng.float() * 0.6;
  const heap = (points: [number, number][], hex: string, y = 0) => {
    const m = new Mesh(
      new LatheGeometry(
        points.map(([x, h]) => new Vector2(x * r, h)),
        28,
      ),
      toyMaterial(hex, { finish: 'matte' }),
    );
    m.position.y = y;
    g.add(m);
  };
  heap(
    [
      [1.3, -0.5],
      [1.16, -0.3],
      [1.02, -0.12],
      [0.8, 0.02],
      [0, 0.04],
    ],
    '#ffe0ef',
  );
  heap(
    [
      [0.82, -0.04],
      [0.8, 0.07],
      [0.7, 0.14],
      [0.4, 0.22],
      [0, 0.25],
    ],
    '#a6dfae',
  );
  heap(
    [
      [1.36, -0.34],
      [1.33, -0.3],
      [1.12, -0.3],
      [1.1, -0.36],
    ],
    '#ffffff',
  );
  const trees = 1 + rng.int(0, 2);
  for (let i = 0; i < trees; i++) {
    const trunk = new Mesh(
      new CylinderGeometry(0.06, 0.09, 0.8, 6),
      toyMaterial('#f3d2a8', { finish: 'matte' }),
    );
    const x = (rng.float() - 0.5) * 0.8;
    const z = (rng.float() - 0.5) * 0.8;
    trunk.position.set(x, 0.52, z);
    const puff = new Mesh(
      new SphereGeometry(0.42, 12, 10),
      toyMaterial(rng.pick(CANDY.slice(0, 5)), { finish: 'satin' }),
    );
    puff.position.set(x, 1.07, z);
    g.add(trunk, puff);
  }
  return bakeParts(g);
}

export function rainbowDress(o: RainbowDressOptions): RainbowDress {
  const rng = createRng(`rainbow-dress:${o.seed}`);
  const group = new Group();
  group.name = 'rainbow-dress';

  // foam band on the water around the beach (the beach rim ends at radius + 0.25)
  const foam = new Mesh(
    new TorusGeometry(o.radius + 0.5, 0.14, 6, 72),
    toyMaterial('#ffffff', { finish: 'matte' }),
  );
  foam.rotation.x = Math.PI / 2;
  foam.scale.z = 0.3; // a flat band on the water, not a pipe
  foam.position.y = o.foamY ?? -0.9;
  if (o.foam !== false) group.add(foam);

  // flower tufts on the outer rim of the island top
  const count = o.flowers === false ? 0 : o.low ? 28 : 64;
  const stemGeo = new CylinderGeometry(0.025, 0.03, 0.32, 4);
  stemGeo.translate(0, 0.16, 0);
  const headGeo = new ConeGeometry(0.15, 0.14, 6);
  headGeo.rotateX(Math.PI);
  headGeo.translate(0, 0.38, 0);
  const stems = new InstancedMesh(stemGeo, toyMaterial('#7cc96f', { finish: 'matte' }), count);
  const heads = new InstancedMesh(headGeo, toyMaterial('#ffffff', { finish: 'satin' }), count);
  const base: { pos: Vector3; yaw: number; s: number; phase: number }[] = [];
  const tmp = new Object3D();
  for (let i = 0; i < count; i++) {
    // tufts: groups of 3–5 around a few spots on the rim
    const a = rng.float() * Math.PI * 2;
    const r = o.radius * (0.86 + rng.float() * 0.1);
    const pos = new Vector3(Math.cos(a) * r, 0.0, Math.sin(a) * r);
    const s = 0.8 + rng.float() * 0.6;
    base.push({ pos, yaw: rng.float() * Math.PI * 2, s, phase: rng.float() * Math.PI * 2 });
    heads.setColorAt(i, new Color(rng.pick(CANDY)));
  }
  const place = (t: number) => {
    base.forEach((b, i) => {
      tmp.position.copy(b.pos);
      const sway = o.calm ? 0 : Math.sin(t * 1.6 + b.phase) * 0.12;
      tmp.rotation.set(sway, b.yaw, sway * 0.6);
      tmp.scale.setScalar(b.s);
      tmp.updateMatrix();
      stems.setMatrixAt(i, tmp.matrix);
      heads.setMatrixAt(i, tmp.matrix);
    });
    stems.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
  };
  place(0);
  if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
  stems.castShadow = false;
  heads.castShadow = false;
  group.add(stems, heads);

  // a lawn on the same rim the flowers grow on: the play area further in stays bare
  if (o.meadowTier) {
    const meadow: Meadow = createMeadow({
      inner: o.radius * 0.84,
      outer: o.radius * 0.98,
      y: 0,
      tier: o.meadowTier,
      grass: ['#a8e6a0', '#94dc8a', '#bdeeb0'],
      flowers: CANDY,
      avoid: [],
      rand: () => rng.float(),
      still: o.calm,
      counts: RIM_MEADOW,
    });
    group.add(meadow.tufts, meadow.flowers);
  }

  // tiny islets far out at sea (behind and to the sides of the play area, never in front of it)
  if (!o.low) {
    for (const deg of [-150, -110, -60, -25, 30, 150]) {
      const a = (deg * Math.PI) / 180;
      const r = 17 + rng.float() * 7;
      const g = islet(rng);
      g.position.set(Math.cos(a) * r, (o.foamY ?? -0.9) + 0.4, Math.sin(a) * r - 4);
      g.rotation.y = rng.float() * Math.PI;
      group.add(g);
    }
  }

  // blue hills of other islands on the horizon (v4.1): the sea has an end, and the picture a depth
  if (!o.low) {
    const spots = [-172, -148, -131, -112, -97, -74, -52, -38, -12, 8];
    const far = new InstancedMesh(ball(1, 18), toyMaterial('#ffffff', { finish: 'matte' }), spots.length * 2);
    spots.forEach((deg, i) => {
      const a = (deg * Math.PI) / 180;
      for (let j = 0; j < 2; j++) {
        tmp.position.set(Math.cos(a + j * 0.09) * (74 + j * 6), -2.2, Math.sin(a + j * 0.09) * (74 + j * 6));
        tmp.rotation.set(0, -a, 0);
        tmp.scale.set(5, 3.4 + ((i * 3 + j * 2) % 4) * 0.9, 9 + ((i * 5) % 3) * 3);
        tmp.updateMatrix();
        far.setMatrixAt(i * 2 + j, tmp.matrix);
        far.setColorAt(i * 2 + j, new Color(j ? '#b4d4f4' : '#a5dbe6'));
      }
    });
    far.name = 'far-islands';
    group.add(far);
  }

  // the rainbow, far behind the play area
  const bow = new Group();
  RAINBOW.forEach((c, i) => {
    const arc = new Mesh(
      new TorusGeometry(9 - i * 0.42, 0.2, 6, 48, Math.PI),
      toyMaterial(c, { rimStrength: 0.7 }),
    );
    bow.add(arc);
  });
  bow.position.set(0, -2.2, -36);
  if (o.arc !== false) group.add(bow);

  let t = 0;
  let pollen = 1.5;
  let wind = 0;
  return {
    group,
    update(dt) {
      t += dt;
      if (!o.calm) {
        const k = 1 + Math.sin(t * 0.9) * 0.012;
        foam.scale.set(k, k, 0.3);
        wind += dt;
        // the flowers sway at 20 Hz — plenty for a breeze, cheap on phones
        if (wind > 0.05) {
          wind = 0;
          place(t);
        }
        pollen -= dt;
        if (pollen <= 0 && o.emit) {
          pollen = 2.5 + Math.sin(t) * 0.8;
          const a = t * 1.7;
          o.emit({ x: Math.cos(a) * o.radius * 0.9, y: 0.6, z: Math.sin(a) * o.radius * 0.9 }, o.low ? 3 : 6);
        }
      }
    },
    dispose() {
      // everything the dress built (foam band, islets, rainbow arcs, flower instances): leaving a rainbow
      // stage used to keep ~7 geometries alive each visit (V3 6.1 leak test)
      // the lawn's instances are in the group: releaseTree lets them go (after any running shader compile)
      releaseTree(group);
    },
  };
}

/** Tufts on a stage's rim ring (a thin band, so far fewer than a hub island's lawn). */
const RIM_MEADOW: Record<Tier, number> = { low: 50, balanced: 110, high: 170, ultra: 230 };
