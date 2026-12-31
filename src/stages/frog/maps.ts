/**
 * The frog's five ponds (D64). The pond, the lily-pad number line and the jump cards stay where play needs
 * them; each place changes the bank, the water, the sky and everything living round it.
 *  ① 연꽃 연못 — lotus flowers, dragonflies, butterflies over the bank
 *  ② 비 오는 늪 — soft rain, reeds swaying, ducks paddling along the far bank
 *  ③ 가을 개울 — red and yellow trees, falling leaves, a snail on the stones
 *  ④ 달빛 연못 — a big moon, fireflies, glowing mushrooms (a lilac evening, never dark)
 *  ⑤ 무지개 폭포 — a waterfall with a rainbow over it, bubbles and petals in the air
 */
import {
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicNodeMaterial,
  type Object3D,
  TorusGeometry,
} from 'three/webgpu';
import { bakeParts } from '../../engine/geo/merge';
import { ball, disc } from '../../engine/geo/shapes';
import { duck, glowShroom, snail, tree } from '../../engine/life/critters';
import { critters, fall, flock, flutter, glow, type Life, sway } from '../../engine/life/life';
import { toyMaterial } from '../../engine/tsl/materials';
import type { Mood } from '../../engine/world';
import type { GroundShape } from '../_shared/diorama';

export interface FrogLook {
  shape: GroundShape;
  ground: string;
  bank: string;
  water: [string, string];
  pad: string;
}

export const FROG_LOOKS: readonly FrogLook[] = [
  { shape: 'round', ground: '#9fdc8a', bank: '#f3e2b8', water: ['#2fa6c9', '#7fe0ea'], pad: '#5fcf6a' },
  { shape: 'blob', ground: '#8cc9a0', bank: '#d9d2b0', water: ['#3b98a8', '#86d1c8'], pad: '#6fd67a' },
  { shape: 'flower', ground: '#e8c47a', bank: '#f2dcb0', water: ['#0f86cf', '#4cc4f2'], pad: '#8bd45f' },
  { shape: 'round', ground: '#a9b8e8', bank: '#d8d2f0', water: ['#5a78c8', '#9fb8f0'], pad: '#7fe08a' },
  { shape: 'hex', ground: '#b8e6a8', bank: '#fff0d0', water: ['#3fb0e0', '#9ff0ff'], pad: '#6fdc7a' },
];

export const FROG_MOODS: readonly Mood[] = [
  { sky: { top: '#9fd8ff', bottom: '#fff1d6' } },
  { sky: { top: '#a9bccf', bottom: '#e6eef2' }, sun: '#eef4ff', sunI: 2.2, hemi: 0.6 },
  { sky: { top: '#ffc49a', bottom: '#fff0d0' }, sun: '#ffd9a8', sunI: 2.8 },
  { sky: { top: '#7f86d8', bottom: '#d6c8f6' }, sun: '#dfe6ff', sunI: 1.8, hemi: 0.5 },
  { sky: { top: '#8fd8ff', bottom: '#fff6e0' }, sunI: 3.2 },
];

export type PondWeather = 'calm' | 'rain' | 'falls';
/** What stirs the water at each place: koi, rain, or the waterfall. */
export const FROG_WEATHER: readonly PondWeather[] = ['calm', 'rain', 'calm', 'calm', 'falls'];

const shadows = (o: Object3D) =>
  o.traverse((c) => {
    c.castShadow = true;
  });

/** A lotus flower floating on the water: pink petals round a yellow middle. */
function lotus(color = '#ff9fc5'): Group {
  const g = new Group();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const petal = new Mesh(ball(0.14, 10), toyMaterial(color, { finish: 'satin' }));
    petal.scale.set(0.6, 0.5, 1.2);
    petal.position.set(Math.cos(a) * 0.13, 0.08, Math.sin(a) * 0.13);
    petal.rotation.y = -a;
    g.add(petal);
  }
  const mid = new Mesh(ball(0.08, 10), toyMaterial('#ffd23f'));
  mid.position.y = 0.12;
  g.add(mid);
  return bakeParts(g); // one draw, not seven (and seven more for the shadow)
}

/** A clump of reeds (thin stalks with brown tops) that sway. */
function reeds(): Group {
  const g = new Group();
  for (let i = 0; i < 4; i++) {
    const h = 1 + (i % 2) * 0.4;
    const stalk = new Mesh(
      new CylinderGeometry(0.03, 0.04, h, 5),
      toyMaterial('#7fc46a', { finish: 'matte' }),
    );
    stalk.position.set((i - 1.5) * 0.14, h / 2, (i % 2) * 0.1);
    const top = new Mesh(
      new CylinderGeometry(0.07, 0.07, 0.3, 8),
      toyMaterial('#c98a5c', { finish: 'matte' }),
    );
    top.position.set(stalk.position.x, h + 0.1, stalk.position.z);
    g.add(stalk, top);
  }
  return bakeParts(g);
}

/** Returns what floats on the pond: the water carries it from then on. */
export function dressFrog(map: number, root: Group, life: Life): Object3D[] {
  const afloat: Object3D[] = [];
  const add = (o: Object3D, x: number, y: number, z: number, s = 1) => {
    o.position.set(x, y, z);
    o.scale.setScalar(s);
    shadows(o);
    root.add(o);
    return o;
  };
  switch (map) {
    case 0: {
      for (const [x, z, c] of [
        [-5.2, -1.9, '#ff9fc5'],
        [4.7, -2.4, '#ffffff'],
        [-3, -3, '#ffc4e1'],
        [3.3, -3.1, '#ff9fc5'],
      ] as const)
        afloat.push(add(lotus(c), x, 0.2, z, 1.25));
      flutter(life, {
        count: 4,
        // over the far bank, never across the numbered pads (D67)
        center: [0, 1.4, -5.6],
        radius: 4,
        height: [0.8, 2.6],
        colors: ['#7fe8ff'],
        darting: true,
      });
      flutter(life, {
        count: 4,
        center: [0, 1.4, -6],
        radius: 4,
        height: [0.5, 2.2],
        colors: ['#ffd23f', '#ff9fc5'],
      });
      add(tree('round', '#7ed08a', 1.2), -6.4, 0, -5.4);
      add(tree('round', '#9fe08a', 1), 6.6, 0, -5);
      break;
    }
    case 1: {
      const clumps: Object3D[] = [];
      for (const [x, z] of [
        [-6.2, -3.2],
        [-5, -4.6],
        [5.8, -3.6],
        [6.4, -1.4],
        [-6.6, 0.6],
      ] as const)
        clumps.push(add(reeds(), x, 0, z));
      sway(life, clumps, 0.1, 1.2);
      fall(life, {
        count: 60,
        min: [-8, 0, -7],
        max: [8, 9, 4],
        kind: 'sprinkle',
        colors: ['#cfe8ff'],
        speed: 3,
      });
      critters(life, {
        make: (i) => duck(1.2, i === 0 ? '#ffd84a' : '#fff2a8'),
        count: 3,
        path: { kind: 'line', from: [-3, 0.17, -3.2], to: [3, 0.17, -3.2] },
        speed: 0.4,
        gait: 'swim',
        spacing: 0.12,
      });
      break;
    }
    case 2: {
      add(tree('round', '#ff9a52', 1.3), -6.2, 0, -5);
      add(tree('round', '#ffd23f', 1.1), 6.4, 0, -5.2);
      add(tree('round', '#ff7f6a', 0.9), -7.6, 0, -4.4);
      fall(life, {
        count: 30,
        min: [-8, 0, -7],
        max: [8, 7, 2],
        kind: 'leaf',
        colors: ['#ff9a52', '#ffd23f', '#ff7f6a'],
        speed: 0.6,
      });
      critters(life, {
        make: () => snail(1.4),
        count: 1,
        path: { kind: 'line', from: [5, 0.15, 3.2], to: [6.4, 0.15, 1] },
        speed: 0.05,
        gait: 'waddle',
      });
      break;
    }
    case 3: {
      const moon = new Mesh(ball(1.4, 24), new MeshBasicNodeMaterial({ color: '#fff6c8' }));
      add(moon, 5.5, 8, -14);
      glow(life, { count: 24, center: [0, 0.6, -6], radius: 4, height: [0.4, 2.4], color: '#fff27a' });
      for (const [x, z, c] of [
        [-6, -3, '#7fe8ff'],
        [-5.2, -4.4, '#c49bff'],
        [6, -3.4, '#8dffb0'],
        [6.6, -1.2, '#7fe8ff'],
      ] as const)
        add(glowShroom(1.3, c), x, 0, z);
      flock(life, { count: 3, center: [0, 7, -8], radius: 6, height: 7, color: '#b9b4e9', style: 'glide' });
      break;
    }
    case 4: {
      // a waterfall pouring into the back of the pond, a rainbow over it
      const cliff = new Mesh(disc(2.6, 3.2, 10), toyMaterial('#c9d6e8', { finish: 'matte' }));
      add(cliff, 0, 1.6, -7.4);
      const fallSheet = new Mesh(
        new CylinderGeometry(1.1, 1.3, 3, 14, 1, true, -Math.PI / 2, Math.PI),
        toyMaterial('#7fdcf7', { roughness: 0.1 }),
      );
      // in front of the cliff (its face is at z -4.8): inside it, the water could not be seen at all
      add(fallSheet, 0, 1.72, -5.3);
      const river = new Mesh(disc(1.1, 0.06, 24), toyMaterial('#7fdcf7', { roughness: 0.1 }));
      river.scale.set(1, 1, 2);
      add(river, 0, 3.22, -6.3);
      for (const [x, r] of [
        [-1.1, 0.34],
        [-0.45, 0.42],
        [0.35, 0.4],
        [1.05, 0.36],
      ] as const)
        add(new Mesh(ball(r, 12), toyMaterial('#ffffff', { finish: 'matte' })), x, 0.18, -4.05);
      const bands = ['#ff7f9a', '#ffb066', '#ffe066', '#8be07a', '#6fc8ff', '#b39bff'];
      bands.forEach((c, i) => {
        const arc = new Mesh(new TorusGeometry(4.6 - i * 0.26, 0.13, 8, 40, Math.PI), toyMaterial(c));
        add(arc, 0, 1.2, -8.6);
      });
      fall(life, {
        count: 30,
        min: [-1.2, 0.2, -4.4],
        max: [1.2, 3, -3.8],
        kind: 'bubble',
        colors: ['#e6fbff'],
        speed: 1,
      });
      fall(life, {
        count: 20,
        min: [-8, 1, -6],
        max: [8, 7, -2.5],
        kind: 'petal',
        colors: ['#ffc4e1', '#fff2a8'],
        speed: 0.4,
      });
      flutter(life, {
        count: 4,
        center: [0, 1.4, -5.8],
        radius: 4,
        height: [0.6, 2.4],
        colors: ['#ffd23f', '#c49bff'],
      });
      break;
    }
  }
  return afloat;
}
