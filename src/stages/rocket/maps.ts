/**
 * The rocket landing's five places (D76). The tower, the scale and the cards stay put; each place changes
 * the ground, the sky and what floats around, behind the tower or at the sides.
 *  ① 무지개 발사대 — a striped launch pad, a windsock, balloons
 *  ② 달 착륙 — a grey-lilac moon ground with craters, a big planet in the sky
 *  ③ 별사탕 행성 — candy-star bumps, sprinkles falling
 *  ④ 구름 정거장 — cloud puffs bobbing, birds
 *  ⑤ 오로라 하늘 — an evening sky, glowing sky-sparks drifting, twinkling stars
 */
import { CylinderGeometry, Group, Mesh, type Object3D } from 'three/webgpu';
import { ball, disc } from '../../engine/geo/shapes';
import { bob, fall, flock, glow, type Life } from '../../engine/life/life';
import { toyMaterial } from '../../engine/tsl/materials';
import type { Mood } from '../../engine/world';
import type { GroundShape } from '../_shared/diorama';

export interface RocketLook {
  shape: GroundShape;
  ground: string;
  tower: string;
  pad: string;
  body: string;
  fin: string;
}

export const ROCKET_LOOKS: readonly RocketLook[] = [
  { shape: 'round', ground: '#c8eaa0', tower: '#a9d8f5', pad: '#ff6f91', body: '#ffffff', fin: '#ff6f91' },
  { shape: 'blob', ground: '#d8d2ec', tower: '#c9b8f5', pad: '#ffd23f', body: '#ffffff', fin: '#7fc8ff' },
  { shape: 'flower', ground: '#ffd6ec', tower: '#fff6e0', pad: '#7fe0c0', body: '#fff6e0', fin: '#ff9fc5' },
  { shape: 'round', ground: '#e4f1ff', tower: '#ffffff', pad: '#ff9a6b', body: '#ffffff', fin: '#b9a6f2' },
  { shape: 'hex', ground: '#cfc6f2', tower: '#e6e9f5', pad: '#7fe0c0', body: '#fff6e0', fin: '#ffd23f' },
];

export const ROCKET_MOODS: readonly Mood[] = [
  { sky: { top: '#8fd0ff', bottom: '#fff4d6' } },
  { sky: { top: '#7f78d8', bottom: '#e9e2ff' }, sunI: 2.8, hemi: 0.7 },
  { sky: { top: '#ffc4e1', bottom: '#fff1d6' } },
  { sky: { top: '#8fd0ff', bottom: '#ffffff' }, sunI: 3.1 },
  { sky: { top: '#6f6ac8', bottom: '#ffd9ef' }, sun: '#ffe2bd', sunI: 2.5, hemi: 0.6 },
];

const shadows = (o: Object3D) =>
  o.traverse((c) => {
    c.castShadow = true;
  });

function windsock(): Group {
  const g = new Group();
  const pole = new Mesh(new CylinderGeometry(0.05, 0.05, 2.2, 8), toyMaterial('#fffaf0'));
  pole.position.y = 1.1;
  const sock = new Mesh(new CylinderGeometry(0.22, 0.12, 0.9, 12), toyMaterial('#ff9a6b'));
  sock.rotation.z = Math.PI / 2;
  sock.position.set(0.45, 2.1, 0);
  g.add(pole, sock);
  return g;
}

function balloon(color: string): Group {
  const g = new Group();
  const b = new Mesh(ball(0.4, 14), toyMaterial(color));
  b.scale.set(1, 1.15, 1);
  b.position.y = 2.4;
  const str = new Mesh(new CylinderGeometry(0.01, 0.01, 2.0, 4), toyMaterial('#fffaf0'));
  str.position.y = 1.2;
  g.add(b, str);
  return g;
}

function crater(): Mesh {
  const c = new Mesh(disc(0.7, 0.1, 24), toyMaterial('#c4bce0', { finish: 'matte' }));
  return c;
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

export function dressRocket(map: number, root: Group, life: Life) {
  const add = (o: Object3D, x: number, y: number, z: number, s = 1) => {
    o.position.set(x, y, z);
    o.scale.setScalar(s);
    shadows(o);
    root.add(o);
    return o;
  };
  switch (map) {
    case 0: {
      add(windsock(), 3.4, 0, -4.4);
      const bs = [
        add(balloon('#ff6f91'), -5.6, 0, 0.6),
        add(balloon('#ffd23f'), 6.3, 0, -1.4),
        add(balloon('#7fc8ff'), -6.2, 0, -2.0),
      ];
      bob(life, bs, 0.15, 0.9);
      break;
    }
    case 1: {
      for (const [x, z, s] of [
        [4.6, -2.2, 1.2],
        [-5.2, 1.6, 0.9],
        [5.4, 1.4, 0.7],
        [-4.6, -3.6, 1.1],
      ] as const)
        add(crater(), x, 0.02, z, s);
      const planet = new Mesh(ball(2.2, 28), toyMaterial('#ffb3d9'));
      planet.position.set(8, 8, -16);
      root.add(planet);
      const belt = new Mesh(disc(3.4, 0.05, 40), toyMaterial('#ffe08a'));
      belt.position.copy(planet.position);
      belt.rotation.set(0.4, 0, 0.3);
      root.add(belt);
      break;
    }
    case 2: {
      for (const [x, z, c] of [
        [-5.4, 0.4, '#ff9fc5'],
        [5.6, 0.8, '#7fe0c0'],
        [4.6, -3.4, '#ffd23f'],
        [-4.8, -3.2, '#b9a6f2'],
      ] as const) {
        const bump = new Mesh(ball(0.5, 10), toyMaterial(c));
        bump.scale.set(1, 0.6, 1);
        add(bump, x, 0.15, z);
      }
      fall(life, {
        count: 26,
        min: [-8, 0, -8],
        max: [8, 8, -3],
        kind: 'sprinkle',
        colors: ['#ff6f91', '#ffd23f', '#7fc8ff', '#7fe0c0'],
        speed: 0.4,
      });
      break;
    }
    case 3: {
      const puffs = [
        add(puff(), -5.8, 0.4, 0.2, 1.1),
        add(puff(), 6.0, 0.5, -0.6, 1.2),
        add(puff(), 4.2, 2.4, -4.6, 1.0),
      ];
      bob(life, puffs, 0.12, 0.7);
      flock(life, { count: 4, center: [0, 0, -10], radius: 9, height: 8, color: '#ffffff', size: 0.45 });
      break;
    }
    default: {
      glow(life, { count: 16, center: [0, 0, -4.5], radius: 7, height: [0.8, 3.2], color: '#b8fff0' });
      fall(life, {
        count: 18,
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
