/**
 * The fruit shop's five places (D64). The counter, crates, tray and tags stay put; each place sells its own
 * fruit (counting works the same) and changes the ground, the sky and what is around.
 *  ① 사과 과수원 — apple trees, butterflies, petals
 *  ② 귤 가게 — tangerine baskets, a striped awning row, birds
 *  ③ 포도 언덕 — vine poles, autumn leaves drifting
 *  ④ 딸기 장터 — strawberry rows, bunting flags that sway, a snail
 *  ⑤ 수박 축제 — giant watermelons, lanterns, confetti
 */
import { CylinderGeometry, Group, Mesh, type Object3D, TorusGeometry } from 'three/webgpu';
import { ball, roundedBox } from '../../engine/geo/shapes';
import { snail, tree } from '../../engine/life/critters';
import { bob, critters, fall, flock, flutter, type Life, sway } from '../../engine/life/life';
import { toyMaterial } from '../../engine/tsl/materials';
import type { Mood } from '../../engine/world';
import type { GroundShape } from '../_shared/diorama';

export interface FruitLook {
  shape: GroundShape;
  ground: string;
  counter: string;
  /** The fruit this shop sells (colour) and its leaf. */
  fruit: string;
  leaf: string;
  crate: string;
}

export const FRUIT_LOOKS: readonly FruitLook[] = [
  {
    shape: 'round',
    ground: '#b8e6a0',
    counter: '#f2d2a8',
    fruit: '#ff5a6a',
    leaf: '#5fcf6a',
    crate: '#e8b884',
  },
  {
    shape: 'square',
    ground: '#ffe6b8',
    counter: '#fff2d6',
    fruit: '#ffa53a',
    leaf: '#5fcf6a',
    crate: '#d9a877',
  },
  {
    shape: 'blob',
    ground: '#d8c8f0',
    counter: '#f2dcc0',
    fruit: '#a77bff',
    leaf: '#7fc46a',
    crate: '#e0b48a',
  },
  {
    shape: 'flower',
    ground: '#ffd6e0',
    counter: '#fff6e8',
    fruit: '#ff4f7a',
    leaf: '#4fbf5a',
    crate: '#e8c09a',
  },
  {
    shape: 'hex',
    ground: '#c8f0c0',
    counter: '#ffefd0',
    fruit: '#5fcf6a',
    leaf: '#3fa84a',
    crate: '#d8a070',
  },
];

export const FRUIT_MOODS: readonly Mood[] = [
  { sky: { top: '#9fd8ff', bottom: '#fff1d6' } },
  { sky: { top: '#ffd09a', bottom: '#fff6e0' }, sun: '#ffe2bd', sunI: 3 },
  { sky: { top: '#c9b0f0', bottom: '#fff0e0' }, sunI: 2.6 },
  { sky: { top: '#ffc4dc', bottom: '#fff6f0' } },
  { sky: { top: '#8fd8ff', bottom: '#fffbe0' }, sunI: 3.4 },
];

const shadows = (o: Object3D) =>
  o.traverse((c) => {
    c.castShadow = true;
  });

function basket(fruit: string): Group {
  const g = new Group();
  const body = new Mesh(
    new CylinderGeometry(0.55, 0.42, 0.45, 14),
    toyMaterial('#e0b48a', { finish: 'matte' }),
  );
  body.position.y = 0.22;
  g.add(body);
  for (let i = 0; i < 5; i++) {
    const f = new Mesh(ball(0.17, 10), toyMaterial(fruit));
    f.position.set(Math.cos(i * 1.3) * 0.25, 0.5 + (i % 2) * 0.08, Math.sin(i * 1.3) * 0.25);
    g.add(f);
  }
  return g;
}

function vine(color: string): Group {
  const g = new Group();
  const pole = new Mesh(new CylinderGeometry(0.06, 0.06, 2, 6), toyMaterial('#c98a5c', { finish: 'matte' }));
  pole.position.y = 1;
  g.add(pole);
  for (let i = 0; i < 6; i++) {
    const grape = new Mesh(ball(0.12, 8), toyMaterial(color));
    grape.position.set(0.2 + (i % 2) * 0.12, 1.5 - Math.floor(i / 2) * 0.16, 0.1);
    g.add(grape);
  }
  const leaf = new Mesh(ball(0.3, 10), toyMaterial('#7fc46a', { finish: 'matte' }));
  leaf.scale.set(1, 0.4, 1);
  leaf.position.set(0, 2.05, 0);
  g.add(leaf);
  return g;
}

export function dressFruit(map: number, root: Group, life: Life) {
  const look = FRUIT_LOOKS[map] as FruitLook;
  const add = (o: Object3D, x: number, y: number, z: number, s = 1) => {
    o.position.set(x, y, z);
    o.scale.setScalar(s);
    shadows(o);
    root.add(o);
    return o;
  };
  switch (map) {
    case 0: {
      for (const [x, z, s] of [
        [-6, -4, 1.4],
        [6.2, -4.2, 1.3],
        [-6.8, 0, 1.1],
      ] as const) {
        const t = tree('round', '#7ed08a', s);
        for (let i = 0; i < 5; i++) {
          const apple = new Mesh(ball(0.1, 10), toyMaterial(look.fruit));
          // on the surface of the round crown (its middle is 1.05 up, radius 0.55), most on the side we see
          const a = -0.5 + i * 1.05;
          const up = i % 2 ? 0.32 : -0.12;
          const r = Math.sqrt(0.55 ** 2 - up ** 2);
          apple.position.set(Math.cos(a) * r, 1.05 + up, Math.sin(a) * r);
          t.add(apple);
        }
        add(t, x, 0, z);
      }
      flutter(life, {
        count: 5,
        center: [0, 1.3, -2],
        radius: 6,
        height: [0.6, 2.4],
        colors: ['#ffd23f', '#ff9fc5'],
      });
      fall(life, {
        count: 20,
        min: [-8, 1, -7],
        max: [8, 7, -2.5],
        kind: 'petal',
        colors: ['#ffc4e1', '#ffffff'],
        speed: 0.4,
      });
      break;
    }
    case 1: {
      for (const [x, z] of [
        [-5.8, -2.8],
        [-5.2, -4.2],
        [5.6, -3],
        [6.2, -1.4],
      ] as const)
        add(basket(look.fruit), x, 0, z, 1.2);
      flock(life, { count: 4, center: [0, 7, -6], radius: 7, height: 7, color: '#ffffff', style: 'glide' });
      break;
    }
    case 2: {
      const vines = [
        add(vine(look.fruit), -6, 0, -3.4),
        add(vine(look.fruit), -4.6, 0, -4.8),
        add(vine(look.fruit), 5, 0, -4.6),
        add(vine(look.fruit), 6.3, 0, -3),
      ];
      sway(life, vines, 0.04, 1);
      fall(life, {
        count: 26,
        min: [-8, 0, -7],
        max: [8, 7, 2],
        kind: 'leaf',
        colors: ['#ffb066', '#ffd23f'],
        speed: 0.5,
      });
      break;
    }
    case 3: {
      // baskets of berries on the two back petals (loose ones used to hang over the sea)
      for (const [x, z] of [
        [-4.9, -3.3],
        [-3.9, -4.6],
        [4.9, -3.3],
        [3.9, -4.6],
      ] as const)
        add(basket(look.fruit), x, 0, z, 1.1);
      const flags: Object3D[] = [];
      for (let i = 0; i < 7; i++) {
        const f = new Mesh(
          roundedBox(0.4, 0.4, 0.03, 0.02),
          toyMaterial(['#ff8fb8', '#ffd23f', '#7fc8ff'][i % 3] as string),
        );
        flags.push(add(f, -4.5 + i * 1.5, 4.6 - Math.abs(i - 3) * 0.12, -4.5));
      }
      sway(life, flags, 0.2, 2);
      critters(life, {
        make: () => snail(1.4),
        count: 1,
        path: { kind: 'line', from: [5.4, 0.15, 3], to: [6.4, 0.15, 1] },
        speed: 0.05,
        gait: 'waddle',
      });
      break;
    }
    case 4: {
      for (const [x, z, s] of [
        [-5.8, -3.6, 1.2],
        [6, -3.4, 1],
        [-6.6, 0.8, 0.8],
      ] as const) {
        const melon = new Group();
        melon.add(new Mesh(ball(0.9, 24), toyMaterial('#6fce6a')));
        for (let k = 0; k < 6; k++) {
          const stripe = new Mesh(new TorusGeometry(0.87, 0.06, 6, 36), toyMaterial('#2f8f45'));
          stripe.rotation.y = (k / 6) * Math.PI;
          melon.add(stripe);
        }
        const stem = new Mesh(new CylinderGeometry(0.04, 0.06, 0.22, 6), toyMaterial('#7a9a3c'));
        stem.position.y = 0.95;
        melon.add(stem);
        add(melon, x, 0.85 * s, z, s);
      }
      const lanterns: Object3D[] = [];
      for (let i = 0; i < 5; i++) {
        const l = new Mesh(
          ball(0.28, 12),
          toyMaterial(['#ff8fb8', '#ffd23f', '#ffb27a'][i % 3] as string, { rimStrength: 0.5 }),
        );
        l.scale.set(1, 1.25, 1);
        lanterns.push(add(l, -4 + i * 2, 4.4, -4.8));
      }
      bob(life, lanterns, 0.08, 1.3);
      fall(life, {
        count: 36,
        min: [-8, 0, -7],
        max: [8, 8, 3],
        kind: 'sprinkle',
        colors: ['#ff8fb8', '#ffd23f', '#7fc8ff', '#7fe0c0'],
        speed: 0.6,
      });
      break;
    }
  }
}
