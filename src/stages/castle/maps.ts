/**
 * The block castle's five places (D75). The wall, the building pad and the crates stay put; each place changes
 * the castle's colours, the ground, the sky and what stands at the sides.
 *  ① 모래성 바닷가 — sand, buckets and spades, a crab, gulls
 *  ② 사탕 성 — candy colours, lollipops, sprinkles falling
 *  ③ 구름 성 — white castle on a pale-blue ground, bobbing cloud puffs, birds
 *  ④ 얼음 성 — ice-blue castle, snowy pines, snowflakes
 *  ⑤ 무지개 성 — rainbow roofs, balloons bobbing, stars twinkling
 */
import { CylinderGeometry, Group, Mesh, type Object3D } from 'three/webgpu';
import { ball, disc } from '../../engine/geo/shapes';
import { crab, tree } from '../../engine/life/critters';
import { bob, critters, fall, flock, type Life, sway } from '../../engine/life/life';
import { toyMaterial } from '../../engine/tsl/materials';
import type { Mood } from '../../engine/world';
import type { GroundShape } from '../_shared/diorama';

export interface CastleLook {
  shape: GroundShape;
  ground: string;
  wall: string;
  roof: string;
  banner: string;
  flag: string;
  pad: string;
  /** Ten-bars and single cubes (always two different colours: a bar never looks like a pile of singles). */
  ten: string;
  one: string;
}

export const CASTLE_LOOKS: readonly CastleLook[] = [
  {
    shape: 'round',
    ground: '#f6e0b0',
    wall: '#f2d29a',
    roof: '#ff8a7a',
    banner: '#fffaf0',
    flag: '#ff6f91',
    pad: '#e8c890',
    ten: '#4aa8ff',
    one: '#5fd38a',
  },
  {
    shape: 'flower',
    ground: '#ffd6ec',
    wall: '#ffc4e1',
    roof: '#b9a6f2',
    banner: '#fffaf0',
    flag: '#ffd23f',
    pad: '#ffb3d9',
    ten: '#4aa8ff',
    one: '#5fd38a',
  },
  {
    shape: 'blob',
    ground: '#d9ecff',
    wall: '#ffffff',
    roof: '#7fc8ff',
    banner: '#fff6e0',
    flag: '#ff9fc5',
    pad: '#cfe4ff',
    ten: '#4aa8ff',
    one: '#5fd38a',
  },
  {
    shape: 'hex',
    ground: '#e4f1ff',
    wall: '#cfeaff',
    roof: '#9fd8ff',
    banner: '#ffffff',
    flag: '#ff6f91',
    pad: '#bfe0ff',
    ten: '#4aa8ff',
    one: '#5fd38a',
  },
  {
    shape: 'round',
    ground: '#dcd2fa',
    wall: '#fff6e0',
    roof: '#ff9fc5',
    banner: '#fffaf0',
    flag: '#7fe0c0',
    pad: '#e6dcff',
    ten: '#4aa8ff',
    one: '#5fd38a',
  },
];

export const CASTLE_MOODS: readonly Mood[] = [
  { sky: { top: '#7fd0ff', bottom: '#fff4d6' }, sunI: 3.3 },
  { sky: { top: '#ffc4e1', bottom: '#fff1d6' } },
  { sky: { top: '#8fd0ff', bottom: '#ffffff' }, sunI: 3.1 },
  { sky: { top: '#a8d8ff', bottom: '#ffffff' }, sunI: 3.0 },
  { sky: { top: '#b9a6f2', bottom: '#ffe6f4' } },
];

const shadows = (o: Object3D) =>
  o.traverse((c) => {
    c.castShadow = true;
  });

function bucket(color: string): Group {
  const g = new Group();
  const pail = new Mesh(new CylinderGeometry(0.4, 0.3, 0.6, 16), toyMaterial(color));
  pail.position.y = 0.3;
  const sand = new Mesh(disc(0.36, 0.05, 16), toyMaterial('#f2d29a'));
  sand.position.y = 0.58;
  g.add(pail, sand);
  return g;
}

function lollipop(color: string): Group {
  const g = new Group();
  const stick = new Mesh(new CylinderGeometry(0.05, 0.05, 1.8, 6), toyMaterial('#fffaf0'));
  stick.position.y = 0.9;
  const candy = new Mesh(disc(0.55, 0.16, 24), toyMaterial(color));
  candy.rotation.x = Math.PI / 2;
  candy.position.y = 2.0;
  g.add(stick, candy);
  return g;
}

function puff(): Group {
  const c = new Group();
  for (let k = 0; k < 3; k++) {
    const p = new Mesh(ball(0.55 - k * 0.1, 12), toyMaterial('#ffffff', { finish: 'matte' }));
    p.position.set(k * 0.65 - 0.65, k === 1 ? 0.22 : 0, 0);
    c.add(p);
  }
  return c;
}

function balloon(color: string): Group {
  const g = new Group();
  const b = new Mesh(ball(0.4, 14), toyMaterial(color));
  b.scale.set(1, 1.15, 1);
  b.position.y = 2.6;
  const str = new Mesh(new CylinderGeometry(0.01, 0.01, 2.2, 4), toyMaterial('#fffaf0'));
  str.position.y = 1.3;
  g.add(b, str);
  return g;
}

export function dressCastle(map: number, root: Group, life: Life) {
  const add = (o: Object3D, x: number, y: number, z: number, s = 1) => {
    o.position.set(x, y, z);
    o.scale.setScalar(s);
    shadows(o);
    root.add(o);
    return o;
  };
  switch (map) {
    case 0: {
      add(bucket('#ff6f91'), -5.6, 0, 1.2);
      add(bucket('#7fc8ff'), 5.8, 0, 0.6);
      critters(life, {
        make: () => crab(0.8),
        count: 1,
        path: { kind: 'line', from: [5.0, 0, 3.0], to: [6.2, 0, 1.8] },
        speed: 0.35,
        gait: 'scuttle',
      });
      flock(life, { count: 4, center: [0, 0, -10], radius: 9, height: 8, color: '#ffffff', size: 0.5 });
      break;
    }
    case 1: {
      const pops = [
        add(lollipop('#ff6f91'), -6.0, 0, 0.4),
        add(lollipop('#7fe0c0'), 6.0, 0, 0.2),
        add(lollipop('#ffd23f'), -5.4, 0, -4.8),
      ];
      sway(life, pops, 0.04, 0.9);
      fall(life, {
        count: 26,
        min: [-8, 0, -8],
        max: [8, 7, -4],
        kind: 'sprinkle',
        colors: ['#ff6f91', '#ffd23f', '#7fc8ff', '#7fe0c0'],
        speed: 0.5,
      });
      break;
    }
    case 2: {
      const puffs = [
        add(puff(), -6.0, 0.3, -1.0, 1.1),
        add(puff(), 6.2, 0.4, -1.4, 1.2),
        add(puff(), 0, 5.6, -5.6, 1.3),
      ];
      bob(life, puffs, 0.12, 0.7);
      flock(life, { count: 5, center: [0, 0, -9], radius: 10, height: 8, color: '#ffffff', size: 0.45 });
      break;
    }
    case 3: {
      for (const [x, z, s] of [
        [-6.0, -1.0, 1.2],
        [6.0, -1.4, 1.1],
        [-5.6, 1.8, 0.9],
      ] as const)
        add(tree('pine', '#5fbf9a', s, true), x, 0, z);
      fall(life, {
        count: 40,
        min: [-9, 0, -9],
        max: [9, 9, 4],
        kind: 'snow',
        colors: ['#ffffff'],
        speed: 0.6,
      });
      break;
    }
    default: {
      const bs = ['#ff6f91', '#ffd23f', '#7fc8ff', '#7fe0c0'].map((c, i) =>
        add(balloon(c), (i < 2 ? -1 : 1) * (5.6 + (i % 2) * 0.7), 0, -0.6 + (i % 2) * 1.4),
      );
      bob(life, bs, 0.15, 0.9);
      fall(life, {
        count: 16,
        min: [-9, 5, -10],
        max: [9, 9, -5],
        kind: 'star',
        colors: ['#fff2a8', '#ffffff'],
        speed: 0.1,
      });
      break;
    }
  }
}
