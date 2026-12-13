/**
 * The bubble workshop's five places (D72). The bubble stand stays put; each place changes the ground, the
 * sky and what is around (all outside the play area, so nothing hides the bubbles or their numbers).
 *  ① 비누 공방 — soap bars stacked on shelves, a bubble wand, little bubbles drifting up
 *  ② 무지개 욕조 — a big tub rim, rubber ducks bobbing, foam puffs
 *  ③ 바닷가 거품 — sand, sea foam, a crab, shells, gulls
 *  ④ 구름 위 — cloud puffs bobbing, birds gliding high
 *  ⑤ 달빛 정원 — a soft moon, flowers, fireflies
 */
import { CylinderGeometry, Group, Mesh, MeshBasicNodeMaterial, type Object3D } from 'three/webgpu';
import { ball, disc, ring, roundedBox } from '../../engine/geo/shapes';
import { crab, duck } from '../../engine/life/critters';
import { bob, critters, fall, flock, glow, type Life, sway } from '../../engine/life/life';
import { toyMaterial } from '../../engine/tsl/materials';
import type { Mood } from '../../engine/world';
import type { GroundShape } from '../_shared/diorama';

export interface BubbleLook {
  shape: GroundShape;
  ground: string;
  /** The stand the bubbles float from. */
  stand: string;
  /** Soap colours of the two bubbles (left, right). */
  soap: [string, string];
}

export const BUBBLE_LOOKS: readonly BubbleLook[] = [
  { shape: 'round', ground: '#cfe9ff', stand: '#ff9fc5', soap: ['#9fd8ff', '#ffb3d9'] },
  { shape: 'blob', ground: '#ffe0ef', stand: '#7fd0ff', soap: ['#b9a6f2', '#7fe0c0'] },
  { shape: 'round', ground: '#f6e0b0', stand: '#7fd4ea', soap: ['#9fe8ff', '#ffd0a0'] },
  { shape: 'flower', ground: '#e4f1ff', stand: '#ffd23f', soap: ['#ffc4e1', '#a8e6ff'] },
  { shape: 'hex', ground: '#d8cff7', stand: '#ffd23f', soap: ['#ffe08a', '#b9a6f2'] },
];

export const BUBBLE_MOODS: readonly Mood[] = [
  { sky: { top: '#9fd8ff', bottom: '#fff6e0' } },
  { sky: { top: '#ffc4e1', bottom: '#fff1d6' } },
  { sky: { top: '#7fd0ff', bottom: '#fff4d6' }, sunI: 3.3 },
  { sky: { top: '#8fd0ff', bottom: '#ffffff' }, sunI: 3.1 },
  { sky: { top: '#7f78d8', bottom: '#ffd9ef' }, sun: '#ffe2bd', sunI: 2.5, hemi: 0.6 },
];

const shadows = (o: Object3D) =>
  o.traverse((c) => {
    c.castShadow = true;
  });

function shelf(colors: readonly string[]): Group {
  const g = new Group();
  const board = new Mesh(roundedBox(2.4, 0.16, 0.8, 0.05), toyMaterial('#f2c28a'));
  board.position.y = 1.1;
  g.add(board);
  for (const x of [-1.05, 1.05]) {
    const leg = new Mesh(new CylinderGeometry(0.07, 0.07, 1.1, 8), toyMaterial('#e0a86a'));
    leg.position.set(x, 0.55, 0);
    g.add(leg);
  }
  colors.forEach((c, i) => {
    const soap = new Mesh(roundedBox(0.55, 0.3, 0.4, 0.12), toyMaterial(c));
    soap.position.set(-0.75 + i * 0.75, 1.33, 0);
    g.add(soap);
  });
  return g;
}

function wand(color: string): Group {
  const g = new Group();
  const stick = new Mesh(new CylinderGeometry(0.05, 0.05, 1.8, 6), toyMaterial('#fffaf0'));
  stick.position.y = 0.9;
  const loop = new Mesh(ring(0.42, 0.06), toyMaterial(color, { rimStrength: 0.5 }));
  loop.position.y = 2.0;
  const film = new Mesh(
    disc(0.38, 0.01, 24),
    new MeshBasicNodeMaterial({ color: '#ffffff', transparent: true, opacity: 0.35 }),
  );
  film.rotation.x = Math.PI / 2;
  film.position.y = 2.0;
  g.add(stick, loop, film);
  return g;
}

function puff(color = '#ffffff'): Group {
  const c = new Group();
  for (let k = 0; k < 3; k++) {
    const p = new Mesh(ball(0.55 - k * 0.1, 12), toyMaterial(color, { finish: 'matte' }));
    p.position.set(k * 0.65 - 0.65, k === 1 ? 0.22 : 0, 0);
    c.add(p);
  }
  return c;
}

function flower(color: string): Group {
  const g = new Group();
  const stem = new Mesh(new CylinderGeometry(0.04, 0.04, 0.8, 6), toyMaterial('#5fcf6a'));
  stem.position.y = 0.4;
  g.add(stem);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const petal = new Mesh(ball(0.16, 8), toyMaterial(color));
    petal.position.set(Math.cos(a) * 0.18, 0.85, Math.sin(a) * 0.18);
    g.add(petal);
  }
  const mid = new Mesh(ball(0.12, 8), toyMaterial('#ffd23f'));
  mid.position.y = 0.88;
  g.add(mid);
  return g;
}

export function dressBubble(map: number, root: Group, life: Life) {
  const add = (o: Object3D, x: number, y: number, z: number, s = 1) => {
    o.position.set(x, y, z);
    o.scale.setScalar(s);
    shadows(o);
    root.add(o);
    return o;
  };
  // soap bubbles drift up behind the stand in every place (the workshop's own breath)
  const drifting = (colors: string[]) =>
    fall(life, { count: 22, min: [-8, 0, -8], max: [8, 7, -3.5], kind: 'bubble', colors, speed: 0.5 });
  switch (map) {
    case 0: {
      add(shelf(['#ff9fc5', '#9fd8ff', '#ffe08a']), -5.6, 0, -3.4).rotation.y = 0.45;
      add(shelf(['#7fe0c0', '#ffb3d9', '#b9a6f2']), 5.6, 0, -3.4).rotation.y = -0.45;
      const wands = [add(wand('#ff6f91'), -6.2, 0, 1.2), add(wand('#7fc8ff'), 6.2, 0, 1.0)];
      sway(life, wands, 0.08, 1.1);
      drifting(['#ffffff', '#cfe9ff', '#ffd6ec']);
      break;
    }
    case 1: {
      // the tub's rim: a long rounded bar behind the stand, ducks bobbing on the foam
      add(new Mesh(roundedBox(14, 0.7, 0.9, 0.35), toyMaterial('#ffffff')), 0, 0.35, -5.6);
      const ducks = [add(duck(0.9), -5.8, 0.05, -1.0), add(duck(0.75, '#ffb34a'), 5.9, 0.05, -0.6)];
      bob(life, ducks, 0.06, 1.5);
      const puffs = [add(puff(), -4.6, 0.3, -4.4, 0.8), add(puff(), 4.4, 0.3, -4.6, 0.9)];
      bob(life, puffs, 0.08, 0.8);
      drifting(['#ffffff', '#ffd6ec', '#d9ecff']);
      break;
    }
    case 2: {
      critters(life, {
        make: () => crab(0.8),
        count: 1,
        path: { kind: 'line', from: [-6.2, 0, 2.2], to: [-4.2, 0, 3.4] },
        speed: 0.35,
        gait: 'scuttle',
      });
      for (const [x, z, c] of [
        [5.6, 1.6, '#ffc4d6'],
        [6.2, -1.2, '#ffe0b0'],
        [-6.4, -2.2, '#ffd0e8'],
      ] as const) {
        const shell = new Mesh(ball(0.3, 10), toyMaterial(c));
        shell.scale.set(1, 0.5, 1.2);
        add(shell, x, 0.12, z);
      }
      flock(life, { count: 4, center: [0, 0, -10], radius: 9, height: 7, color: '#ffffff', size: 0.5 });
      drifting(['#ffffff', '#e8fbff']);
      break;
    }
    case 3: {
      const puffs = [
        add(puff(), -6.0, 0.4, -2.6, 1.1),
        add(puff(), 6.2, 0.6, -2.2, 1.2),
        add(puff(), -4.0, 0.2, -5.6, 0.9),
        add(puff(), 4.2, 0.3, -5.8, 1.0),
      ];
      bob(life, puffs, 0.12, 0.7);
      flock(life, { count: 5, center: [0, 0, -9], radius: 10, height: 8, color: '#ffffff', size: 0.45 });
      drifting(['#ffffff', '#d9ecff', '#ffe6f4']);
      break;
    }
    default: {
      const moon = new Mesh(ball(1.6, 24), new MeshBasicNodeMaterial({ color: '#fff6c8' }));
      moon.position.set(9, 8.5, -15);
      root.add(moon);
      const flowers = [
        add(flower('#ffb3d9'), -5.8, 0, 0.8),
        add(flower('#b9a6f2'), -6.4, 0, -1.6),
        add(flower('#7fe0c0'), 5.8, 0, 0.6),
        add(flower('#ffe08a'), 6.3, 0, -1.8),
      ];
      sway(life, flowers, 0.08, 1);
      glow(life, { count: 18, center: [0, 0, -4.5], radius: 7, height: [0.6, 3], color: '#fff27a' });
      drifting(['#fff6c8', '#e4d9ff']);
      break;
    }
  }
}
