/**
 * The sky the cloud city's games float in (v3.2): a drifting cloud floor, heaps of puffy cloud round the play top
 * and, far out, a hot-air balloon or two and small floating gardens. The old ring of single flattened balls read
 * as plates. Decoration only (P5): it stays behind and beside the play top, never between camera and numbers.
 */
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three/webgpu';
import { createRng } from '../../domain/rng/rng';
import { markStatic, mergeStatic } from '../../engine/geo/merge';
import { ball, cached, disc, roundedBox } from '../../engine/geo/shapes';
import type { Tier } from '../../engine/quality/quality';
import { cloudFloorMaterial, cloudMaterial, sandMaterial, toyMaterial } from '../../engine/tsl/materials';

/** One heap: a wide low belly with rounder heads on it (x, y, z, radius). */
const HEAP: readonly (readonly [number, number, number, number])[] = [
  [0, 0.1, 0, 0.95],
  [-0.95, -0.08, 0.1, 0.68],
  [1, -0.05, -0.05, 0.74],
  [-0.42, 0.52, -0.12, 0.62],
  [0.5, 0.42, 0.12, 0.56],
  [-1.6, -0.26, 0, 0.42],
  [1.68, -0.24, 0.1, 0.44],
  [0.1, -0.2, 0.62, 0.55],
  [-0.62, -0.24, 0.6, 0.42],
  [0.85, -0.22, 0.56, 0.4],
];

const heapGeometry = (detail: number): BufferGeometry =>
  cached(`cloud-heap|${detail}`, () => {
    const parts = HEAP.map(([x, y, z, r]) =>
      new SphereGeometry(r, detail, Math.round(detail * 0.7)).translate(x, y, z),
    );
    const g = mergeGeometries(parts, false) ?? new SphereGeometry(1, detail, detail);
    for (const p of parts) p.dispose();
    return g;
  });

const TINTS = ['#ffffff', '#fff0f6', '#eef6ff', '#fff8ea'] as const;
const HEAPS: Record<Tier, number> = { low: 20, balanced: 30, high: 38, ultra: 42 };

const m4 = new Matrix4();
const q = new Quaternion();
const pos = new Vector3();
const scl = new Vector3();
const UP = new Vector3(0, 1, 0);
const tint = new Color();

/** The cloud floor and the heaps on it: two draws. */
export function cloudSea(tier: Tier): Group {
  const g = new Group();
  g.name = 'cloud-sea';
  const floor = new Mesh(disc(70, 0.3, 64), cloudFloorMaterial());
  floor.position.y = -1.75;
  floor.receiveShadow = true;
  const n = HEAPS[tier];
  const near = Math.round(n * 0.55);
  const heaps = new InstancedMesh(heapGeometry(tier === 'low' ? 14 : 18), cloudMaterial(), n);
  const rng = createRng('cloud-sea');
  for (let i = 0; i < n; i++) {
    const close = i < near;
    const k = close ? i / near : (i - near) / (n - near);
    // close: hugging the play top all the way round; far: banks behind and beside it, bigger with distance
    const a = close ? k * Math.PI * 2 + rng.float() * 0.14 : Math.PI * (0.9 + k * 1.2) + rng.float() * 0.2;
    const r = close ? 9.3 + (i % 3) * 1.25 : 15.5 + (i % 4) * 4.2 + rng.float() * 1.5;
    const s = close ? 0.95 + rng.float() * 0.4 : 1.7 + rng.float() * 1.1 + (i % 4) * 0.35;
    pos.set(Math.cos(a) * r, close ? -1.62 : -1.55, Math.sin(a) * r);
    // long side along the rim, so the bank closes
    q.setFromAxisAngle(UP, Math.PI / 2 - a + (rng.float() - 0.5) * 0.5);
    heaps.setMatrixAt(i, m4.compose(pos, q, scl.set(s * 1.1, s * 0.82, s)));
    heaps.setColorAt(i, tint.set(TINTS[i % TINTS.length] as string));
  }
  heaps.receiveShadow = tier !== 'low';
  heaps.name = 'cloud-heaps';
  g.add(floor, heaps);
  return g;
}

/** A striped hot-air balloon with a basket, about 3.4 tall. */
export function airBalloon(a: string, b: string): Group {
  const g = new Group();
  const gores = 10;
  for (let i = 0; i < gores; i++) {
    const w = (Math.PI * 2) / gores;
    const gore = new Mesh(
      cached(`gore|${gores}|${i}`, () => {
        const s = new SphereGeometry(1.1, 3, 18, i * w, w);
        const p = s.getAttribute('position');
        // an upside-down pear: full on top, drawn in towards the basket
        for (let k = 0; k < p.count; k++) {
          const y = p.getY(k);
          const pull = y < 0 ? 1 + y * 0.42 : 1;
          p.setXYZ(k, p.getX(k) * pull, y < 0 ? y * 1.28 : y, p.getZ(k) * pull);
        }
        s.computeVertexNormals();
        return s;
      }),
      toyMaterial(i % 2 ? a : b, { finish: 'satin' }),
    );
    gore.position.y = 2.3;
    g.add(gore);
  }
  const skirt = new Mesh(new CylinderGeometry(0.36, 0.27, 0.26, 14), toyMaterial(a, { finish: 'satin' }));
  skirt.position.y = 0.92;
  const basket = new Mesh(roundedBox(0.52, 0.4, 0.52, 0.1), toyMaterial('#c98a52', { finish: 'matte' }));
  basket.position.y = 0.2;
  const lip = new Mesh(roundedBox(0.6, 0.1, 0.6, 0.05), toyMaterial('#f0c890', { finish: 'matte' }));
  lip.position.y = 0.4;
  g.add(skirt, basket, lip);
  for (const [x, z] of [
    [-0.22, -0.22],
    [0.22, -0.22],
    [-0.22, 0.22],
    [0.22, 0.22],
  ] as const) {
    const rope = new Mesh(new CylinderGeometry(0.018, 0.018, 0.5, 5), toyMaterial('#fff6e6'));
    rope.position.set(x, 0.66, z);
    g.add(rope);
  }
  mergeStatic(markStatic(g), { colors: true });
  return g;
}

/** A small floating garden: a green top on a round rock, a tree or two and a tiny house. */
export function skyGarden(seed: string, crown: string): Group {
  const rng = createRng(`sky-garden:${seed}`);
  const g = new Group();
  const top = new Mesh(disc(1.5, 0.34, 28), sandMaterial('#a5e39a'));
  g.add(top);
  const soil = new Mesh(disc(1.44, 0.3, 28), toyMaterial('#e8b98a', { finish: 'matte' }));
  soil.position.y = -0.28;
  // a round belly, no spike (nothing in a toy box is sharp)
  const rock = new Mesh(ball(1.3, 22), toyMaterial('#c9a6d8', { finish: 'matte' }));
  rock.scale.y = 0.78;
  rock.position.y = -0.5;
  g.add(soil, rock);
  for (let i = 0; i < 2; i++) {
    const s = 0.8 + rng.float() * 0.5;
    const x = -0.7 + i * 0.55;
    const trunk = new Mesh(new CylinderGeometry(0.07, 0.1, 0.7 * s, 8), toyMaterial('#b98a5e'));
    trunk.position.set(x, 0.17 + 0.35 * s, -0.2 + i * 0.5);
    const leaf = new Mesh(ball(0.42, 16), toyMaterial(crown, { finish: 'satin' }));
    leaf.scale.setScalar(s);
    leaf.position.set(x, 0.17 + 0.95 * s, -0.2 + i * 0.5);
    g.add(trunk, leaf);
  }
  const house = new Mesh(roundedBox(0.6, 0.5, 0.5, 0.07), toyMaterial('#fff3dc', { finish: 'satin' }));
  house.position.set(0.62, 0.42, 0.1);
  const roof = new Mesh(new ConeGeometry(0.52, 0.42, 4), toyMaterial('#ff8fa3', { finish: 'satin' }));
  roof.position.set(0.62, 0.86, 0.1);
  roof.rotation.y = Math.PI / 4;
  g.add(house, roof);
  mergeStatic(markStatic(g), { colors: true });
  return g;
}
