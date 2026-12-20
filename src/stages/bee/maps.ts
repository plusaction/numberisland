/**
 * The bee meadow's five places (D74). The hive and the flower arc stay put (the play area); each place
 * changes the ground, the sky and what grows around the edge, behind the hive or at the sides.
 *  ① 해바라기밭 — tall sunflowers at the back, butterflies
 *  ② 튤립 언덕 — tulip rows on the sides, a windmill-ish pinwheel
 *  ③ 클로버 들판 — clover patches, a snail, a ladybug-red mushroom
 *  ④ 벌집 숲 — round trees with little hives, more bees buzzing (fireflies-style dots)
 *  ⑤ 무지개 화원 — a rainbow arch behind, petals drifting
 */
import { CylinderGeometry, Group, Mesh, type Object3D, TorusGeometry } from 'three/webgpu';
import { bakeParts } from '../../engine/geo/merge';
import { ball } from '../../engine/geo/shapes';
import { snail, tree } from '../../engine/life/critters';
import { critters, fall, flutter, glow, type Life, spin, sway } from '../../engine/life/life';
import { toyMaterial } from '../../engine/tsl/materials';
import type { Mood } from '../../engine/world';
import type { GroundShape } from '../_shared/diorama';

export interface BeeLook {
  shape: GroundShape;
  ground: string;
}

export const BEE_LOOKS: readonly BeeLook[] = [
  { shape: 'round', ground: '#c8eaa0' },
  { shape: 'blob', ground: '#d6efb0' },
  { shape: 'flower', ground: '#b8e6a8' },
  { shape: 'hex', ground: '#a8dc98' },
  { shape: 'round', ground: '#d8f0c0' },
];

export const BEE_MOODS: readonly Mood[] = [
  { sky: { top: '#8fd0ff', bottom: '#fff4d6' }, sunI: 3.2 },
  { sky: { top: '#ffc4e1', bottom: '#fff1d6' } },
  { sky: { top: '#7fc8ff', bottom: '#e9ffe0' } },
  { sky: { top: '#9fd8c0', bottom: '#fff6e0' } },
  { sky: { top: '#b9a6f2', bottom: '#fff1d6' } },
];

const shadows = (o: Object3D) =>
  o.traverse((c) => {
    c.castShadow = true;
  });

function sunflower(): Group {
  const g = new Group();
  const stem = new Mesh(new CylinderGeometry(0.08, 0.1, 2.4, 8), toyMaterial('#5fbf5a'));
  stem.position.y = 1.2;
  g.add(stem);
  const head = new Group();
  head.position.y = 2.5;
  head.rotation.x = 0.35;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const p = new Mesh(ball(0.22, 8), toyMaterial('#ffd23f'));
    p.scale.set(1, 0.4, 0.6);
    p.position.set(Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0);
    p.rotation.z = a;
    head.add(p);
  }
  const mid = new Mesh(ball(0.32, 12), toyMaterial('#c98a3c', { finish: 'matte' }));
  mid.scale.z = 0.5;
  head.add(mid);
  g.add(bakeParts(head));
  return bakeParts(g);
}

function tulip(color: string): Group {
  const g = new Group();
  const stem = new Mesh(new CylinderGeometry(0.04, 0.05, 0.8, 6), toyMaterial('#5fcf6a'));
  stem.position.y = 0.4;
  const cup = new Mesh(ball(0.2, 10), toyMaterial(color));
  cup.scale.set(1, 1.3, 1);
  cup.position.y = 0.9;
  g.add(stem, cup);
  return bakeParts(g);
}

function pinwheel(): Group {
  const g = new Group();
  const pole = new Mesh(new CylinderGeometry(0.06, 0.06, 2.4, 8), toyMaterial('#fffaf0'));
  pole.position.y = 1.2;
  g.add(pole);
  const wheel = new Group();
  wheel.position.set(0, 2.45, 0.1);
  ['#ff9fc5', '#ffd23f', '#7fc8ff', '#7fe0c0'].forEach((c, i) => {
    const blade = new Mesh(ball(0.3, 8), toyMaterial(c));
    blade.scale.set(1.4, 0.5, 0.15);
    const a = (i / 4) * Math.PI * 2;
    blade.position.set(Math.cos(a) * 0.35, Math.sin(a) * 0.35, 0);
    blade.rotation.z = a;
    wheel.add(blade);
  });
  g.add(bakeParts(wheel));
  return Object.assign(bakeParts(g), { userData: { wheel } });
}

function clover(): Group {
  const g = new Group();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leaf = new Mesh(ball(0.16, 8), toyMaterial('#5fcf6a'));
    leaf.scale.set(1, 0.3, 1);
    leaf.position.set(Math.cos(a) * 0.14, 0.12, Math.sin(a) * 0.14);
    g.add(leaf);
  }
  return bakeParts(g);
}

function mushroom(): Group {
  const g = new Group();
  const stalk = new Mesh(new CylinderGeometry(0.12, 0.15, 0.4, 10), toyMaterial('#fff6e0'));
  stalk.position.y = 0.2;
  const cap = new Mesh(ball(0.35, 14), toyMaterial('#ff6b6b'));
  cap.scale.set(1, 0.6, 1);
  cap.position.y = 0.45;
  g.add(stalk, cap);
  for (const [x, z] of [
    [0.15, 0.2],
    [-0.18, 0.1],
    [0, -0.22],
  ] as const) {
    const dot = new Mesh(ball(0.06, 6), toyMaterial('#ffffff'));
    dot.position.set(x, 0.6, z);
    g.add(dot);
  }
  return bakeParts(g);
}

function rainbow(): Group {
  const g = new Group();
  ['#ff6f6f', '#ffa94d', '#ffd23f', '#7fd07a', '#7fc8ff', '#b9a6f2'].forEach((c, i) => {
    const arc = new Mesh(new TorusGeometry(6.2 - i * 0.32, 0.16, 8, 40, Math.PI), toyMaterial(c));
    g.add(arc);
  });
  return g;
}

export function dressBee(map: number, root: Group, life: Life) {
  const add = (o: Object3D, x: number, y: number, z: number, s = 1) => {
    o.position.set(x, y, z);
    o.scale.setScalar(s);
    shadows(o);
    root.add(o);
    return o;
  };
  switch (map) {
    case 0: {
      const flowers = [-5.6, -4.0, 4.0, 5.6].map((x, i) => add(sunflower(), x, 0, -4.6 + (i % 2) * 0.8));
      sway(life, flowers, 0.04, 0.7);
      flutter(life, {
        count: 5,
        // behind the honeycomb: a butterfly in front of it covered a number (scene audit)
        center: [0, 0, -5.5],
        radius: 4,
        height: [1.4, 3.4],
        colors: ['#ffb3d9', '#ffffff', '#b9a6f2'],
      });
      break;
    }
    case 1: {
      const tulips: Object3D[] = [];
      for (let i = 0; i < 5; i++)
        for (const side of [-1, 1])
          tulips.push(
            add(
              tulip(['#ff6f91', '#ffd23f', '#ff9a6b', '#b9a6f2', '#ff9fc5'][i] as string),
              side * (5.4 + (i % 2) * 0.6),
              0,
              -3.4 + i * 1.1,
            ),
          );
      sway(life, tulips, 0.06, 1.1);
      const pw = add(pinwheel(), -4.4, 0, -5.0);
      const wheel = pw.userData.wheel as Object3D;
      spin(life, wheel, 1.2, 'z');
      break;
    }
    case 2: {
      for (const [x, z] of [
        [-5.6, -1.6],
        [-6.0, 1.4],
        [5.8, -1.0],
        [6.1, 1.9],
        [-3.6, -4.6],
        [3.8, -4.4],
      ] as const)
        add(clover(), x, 0, z, 1.6);
      add(mushroom(), 5.4, 0, -3.4);
      critters(life, {
        make: () => snail(0.8),
        count: 1,
        path: { kind: 'line', from: [-6.2, 0, 2.6], to: [-4.6, 0, 3.4] },
        speed: 0.12,
        gait: 'idle',
      });
      flutter(life, {
        count: 4,
        // behind the honeycomb: a butterfly in front of it covered a number (scene audit)
        center: [0, 0, -5.5],
        radius: 4,
        height: [1.2, 3],
        colors: ['#ffffff', '#ffe08a'],
      });
      break;
    }
    case 3: {
      for (const [x, z, s] of [
        [-6.0, -3.0, 1.4],
        [6.0, -3.2, 1.3],
        [-4.2, -5.4, 1.1],
        [4.4, -5.6, 1.2],
      ] as const) {
        add(tree('round', '#6cc85a', s), x, 0, z);
        const little = new Mesh(ball(0.32, 12), toyMaterial('#ffc83d'));
        little.scale.set(1, 1.2, 1);
        add(little, x + 0.4, 1.3 * s, z + 0.4);
      }
      glow(life, {
        count: 14,
        center: [0, 0, -4],
        radius: 7,
        height: [1, 3.2],
        color: '#ffd23f',
        size: 0.09,
      });
      break;
    }
    default: {
      add(rainbow(), 0, 0, -6.4);
      fall(life, {
        count: 26,
        min: [-8, 0, -8],
        max: [8, 7, -2],
        kind: 'petal',
        colors: ['#ffb3d9', '#ffe08a', '#b9a6f2'],
        speed: 0.4,
      });
      flutter(life, {
        count: 4,
        // behind the honeycomb: a butterfly in front of it covered a number (scene audit)
        center: [0, 0, -5.5],
        radius: 4,
        height: [1.4, 3.4],
        colors: ['#7fc8ff', '#ff9fc5'],
      });
      break;
    }
  }
}
