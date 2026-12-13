/**
 * The rainbow train's five places (D73). The track and the siding stay put (the play area, z −1.6 … 3.4);
 * each place changes the ground, the sky and what stands around, all behind the track or at the sides.
 *  ① 꽃길 역 — a little station roof, flower boxes, butterflies
 *  ② 터널 언덕 — a hill with a tunnel mouth behind the track, pine trees, birds
 *  ③ 바닷가 철길 — sand, a lighthouse, a crab, gulls
 *  ④ 눈꽃 다리 — snow, snowy pines, a snowman, snowflakes
 *  ⑤ 별빛 역 — an evening sky, lamp posts, a moon, twinkling stars
 */
import { CylinderGeometry, Group, Mesh, MeshBasicNodeMaterial, type Object3D } from 'three/webgpu';
import { ball, disc, roundedBox } from '../../engine/geo/shapes';
import { crab, snowman, tree } from '../../engine/life/critters';
import { critters, fall, flock, flutter, glow, type Life, sway } from '../../engine/life/life';
import { toyMaterial } from '../../engine/tsl/materials';
import type { Mood } from '../../engine/world';
import type { GroundShape } from '../_shared/diorama';

export interface TrainLook {
  shape: GroundShape;
  ground: string;
  /** Rails and sleepers. */
  rail: string;
  sleeper: string;
  /** The engine's body colour. */
  engine: string;
}

export const TRAIN_LOOKS: readonly TrainLook[] = [
  { shape: 'round', ground: '#bfe8a6', rail: '#c9d2e8', sleeper: '#e0b48a', engine: '#ff6f91' },
  { shape: 'blob', ground: '#a8dca0', rail: '#c9d2e8', sleeper: '#d9a77a', engine: '#4aa8ff' },
  { shape: 'round', ground: '#f6e0b0', rail: '#cfd8ec', sleeper: '#e6c08e', engine: '#ff9a3c' },
  { shape: 'hex', ground: '#e4f1ff', rail: '#b9c4e0', sleeper: '#d6b08a', engine: '#ff5f6d' },
  { shape: 'flower', ground: '#cfc6f2', rail: '#d6dcf2', sleeper: '#e0b48a', engine: '#ffc83d' },
];

export const TRAIN_MOODS: readonly Mood[] = [
  { sky: { top: '#8fd0ff', bottom: '#fff4d6' } },
  { sky: { top: '#7fc8ff', bottom: '#e9ffe0' } },
  { sky: { top: '#7fd0ff', bottom: '#fff4d6' }, sunI: 3.3 },
  { sky: { top: '#a8d8ff', bottom: '#ffffff' }, sunI: 3.0 },
  { sky: { top: '#7f78d8', bottom: '#ffd9ef' }, sun: '#ffe2bd', sunI: 2.5, hemi: 0.6 },
];

const shadows = (o: Object3D) =>
  o.traverse((c) => {
    c.castShadow = true;
  });

function station(roof: string): Group {
  const g = new Group();
  const deck = new Mesh(roundedBox(3.6, 0.3, 1.4, 0.08), toyMaterial('#f2d6b0'));
  deck.position.y = 0.15;
  g.add(deck);
  for (const x of [-1.5, 1.5]) {
    const pole = new Mesh(new CylinderGeometry(0.08, 0.08, 1.8, 8), toyMaterial('#fffaf0'));
    pole.position.set(x, 1.2, 0);
    g.add(pole);
  }
  const top = new Mesh(roundedBox(4.0, 0.3, 1.8, 0.12), toyMaterial(roof));
  top.position.y = 2.2;
  g.add(top);
  return g;
}

function flowerBox(colors: readonly string[]): Group {
  const g = new Group();
  const box = new Mesh(roundedBox(1.4, 0.4, 0.5, 0.1), toyMaterial('#e8a878'));
  box.position.y = 0.2;
  g.add(box);
  colors.forEach((c, i) => {
    const f = new Mesh(ball(0.17, 10), toyMaterial(c));
    f.position.set(-0.45 + i * 0.45, 0.55, 0);
    g.add(f);
  });
  return g;
}

function tunnelHill(color: string): Group {
  const g = new Group();
  const hill = new Mesh(ball(3.2, 28), toyMaterial(color, { finish: 'matte' }));
  hill.scale.set(1.4, 0.7, 0.8);
  g.add(hill);
  const mouth = new Mesh(disc(1.0, 0.2, 24), toyMaterial('#8a7fb0', { finish: 'matte' }));
  mouth.rotation.x = Math.PI / 2;
  mouth.position.set(0, 0.6, 2.45);
  const arch = new Mesh(
    new CylinderGeometry(1.15, 1.15, 0.3, 24, 1, true, -Math.PI / 2, Math.PI),
    toyMaterial('#e8d6c0'),
  );
  arch.rotation.x = Math.PI / 2;
  arch.rotation.z = Math.PI / 2;
  arch.position.set(0, 0.6, 2.5);
  g.add(mouth, arch);
  return g;
}

function lighthouse(): Group {
  const g = new Group();
  for (let i = 0; i < 4; i++) {
    const band = new Mesh(
      new CylinderGeometry(0.5 - i * 0.06, 0.56 - i * 0.06, 0.8, 16),
      toyMaterial(i % 2 ? '#ffffff' : '#ff6f6f'),
    );
    band.position.y = 0.4 + i * 0.8;
    g.add(band);
  }
  const lamp = new Mesh(ball(0.36, 16), new MeshBasicNodeMaterial({ color: '#fff2a8' }));
  lamp.position.y = 3.5;
  g.add(lamp);
  return g;
}

function lamp(): Group {
  const g = new Group();
  const pole = new Mesh(new CylinderGeometry(0.06, 0.08, 2.4, 8), toyMaterial('#d6dcf2'));
  pole.position.y = 1.2;
  const light = new Mesh(ball(0.26, 14), new MeshBasicNodeMaterial({ color: '#fff2a8' }));
  light.position.y = 2.5;
  g.add(pole, light);
  return g;
}

export function dressTrain(map: number, root: Group, life: Life) {
  const add = (o: Object3D, x: number, y: number, z: number, s = 1) => {
    o.position.set(x, y, z);
    o.scale.setScalar(s);
    shadows(o);
    root.add(o);
    return o;
  };
  switch (map) {
    case 0: {
      add(station('#ff9fc5'), 0, 0, -4.6);
      add(flowerBox(['#ff6f91', '#ffd23f', '#b9a6f2']), -5.8, 0, 2.4);
      add(flowerBox(['#7fe0c0', '#ff9fc5', '#ffd23f']), 5.8, 0, 2.6);
      const trees = [
        add(tree('round', '#7fd07a', 1.2), -6.4, 0, -3.2),
        add(tree('round', '#ffb3d9', 1.1), 6.4, 0, -3.0),
      ];
      sway(life, trees, 0.03, 0.8);
      flutter(life, {
        count: 5,
        center: [0, 0, -3.5],
        radius: 6,
        height: [1.2, 3.2],
        colors: ['#ffb3d9', '#ffe08a', '#b9a6f2'],
      });
      break;
    }
    case 1: {
      add(tunnelHill('#8fd07a'), -6.6, 0, -2.6);
      add(tunnelHill('#9fdc8a'), 6.4, 0, -3.4, 0.8);
      for (const [x, z, s] of [
        [-3.2, -5.2, 1.2],
        [2.6, -5.6, 1.1],
        [5.4, 1.8, 0.9],
      ] as const)
        add(tree('pine', '#5fbf73', s), x, 0, z);
      flock(life, { count: 4, center: [0, 0, -9], radius: 9, height: 7, color: '#ffffff', size: 0.45 });
      break;
    }
    case 2: {
      add(lighthouse(), -6.2, 0, -3.4);
      critters(life, {
        make: () => crab(0.8),
        count: 1,
        path: { kind: 'line', from: [5.0, 0, 3.0], to: [6.4, 0, 1.4] },
        speed: 0.35,
        gait: 'scuttle',
      });
      for (const [x, z, c] of [
        [5.6, -2.4, '#ffc4d6'],
        [-5.4, 2.6, '#ffe0b0'],
      ] as const) {
        const shell = new Mesh(ball(0.3, 10), toyMaterial(c));
        shell.scale.set(1, 0.5, 1.2);
        add(shell, x, 0.12, z);
      }
      flock(life, { count: 4, center: [0, 0, -10], radius: 9, height: 7, color: '#ffffff', size: 0.5 });
      break;
    }
    case 3: {
      for (const [x, z, s] of [
        [-6.2, -2.8, 1.2],
        [-4.0, -5.0, 1.0],
        [6.0, -3.0, 1.1],
        [3.8, -5.4, 0.9],
      ] as const)
        add(tree('pine', '#5fbf9a', s, true), x, 0, z);
      add(snowman(0.9), 6.0, 0, 2.2);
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
      const moon = new Mesh(ball(1.6, 24), new MeshBasicNodeMaterial({ color: '#fff6c8' }));
      moon.position.set(7.5, 7.5, -14);
      root.add(moon);
      for (const x of [-5.8, 5.8]) add(lamp(), x, 0, -2.6);
      add(station('#b9a6f2'), 0, 0, -4.6);
      glow(life, { count: 16, center: [0, 0, -4.5], radius: 7, height: [0.6, 3], color: '#fff27a' });
      fall(life, {
        count: 18,
        min: [-9, 4, -10],
        max: [9, 9, -5],
        kind: 'star',
        colors: ['#fff2a8', '#ffffff'],
        speed: 0.1,
      });
      break;
    }
  }
}
