/**
 * 🦘 캥거루 뛰어 세기 — five maps (V2 7.4). The number line runs across the middle; the dressing stays at the
 * back and the sides so every stone and number stays in sight.
 *  ① 풀밭 언덕 — grass tufts, round trees and a butterfly
 *  ② 모래 해변 — a beach ball, a sand castle and shells
 *  ③ 꽃길 마을 — flower beds and falling petals
 *  ④ 버섯 숲 — big toy mushrooms and pines
 *  ⑤ 눈 언덕 — a snowman, snowy pines and falling snow (a bright winter, never dark)
 */
import { ConeGeometry, CylinderGeometry, Group, Mesh, type Object3D } from 'three/webgpu';
import { ball } from '../../engine/geo/shapes';
import { snowman, tree } from '../../engine/life/critters';
import { bob, fall, type Life, spin } from '../../engine/life/life';
import { toyMaterial } from '../../engine/tsl/materials';
import type { Mood } from '../../engine/world';
import type { GroundShape } from '../_shared/diorama';

export interface KangarooLook {
  shape: GroundShape;
  ground: string;
  /** The number-line strip and its stones. */
  line: string;
  stone: string;
}

export const KANGAROO_LOOKS: readonly KangarooLook[] = [
  { shape: 'round', ground: '#cdeeb0', line: '#fffaf0', stone: '#e9edf5' },
  { shape: 'blob', ground: '#fbe8bf', line: '#ffffff', stone: '#f6d7b0' },
  { shape: 'hex', ground: '#ffe0ef', line: '#fffaf0', stone: '#e9edf5' },
  { shape: 'square', ground: '#d6efc4', line: '#fffaf0', stone: '#f0e4d0' },
  { shape: 'round', ground: '#eef4ff', line: '#ffffff', stone: '#dfe9ff' },
];

export const KANGAROO_MOODS: readonly Mood[] = [
  { sky: { top: '#8fd3ff', bottom: '#f4fbff' } },
  { sky: { top: '#7fd0f0', bottom: '#fff4d6' }, sun: '#fff0c8', sunI: 3 },
  { sky: { top: '#ffc8e0', bottom: '#fff6ee' } },
  { sky: { top: '#a8e0b8', bottom: '#f6ffe8' }, sunI: 2.6, hemi: 0.6 },
  { sky: { top: '#b8d4ff', bottom: '#ffffff' }, sun: '#f4f8ff', sunI: 2.6 },
];

function tuft(color: string): Group {
  const g = new Group();
  for (const [x, r] of [
    [-0.1, -0.3],
    [0, 0],
    [0.1, 0.3],
  ] as const) {
    const blade = new Mesh(new ConeGeometry(0.06, 0.4, 5), toyMaterial(color));
    blade.position.set(x, 0.2, 0);
    blade.rotation.z = r;
    g.add(blade);
  }
  return g;
}

function mushroom(cap: string, s = 1): Group {
  const g = new Group();
  const stem = new Mesh(new CylinderGeometry(0.16, 0.2, 0.6, 12), toyMaterial('#fff4e0'));
  stem.position.y = 0.3;
  const top = new Mesh(ball(0.45, 16), toyMaterial(cap));
  top.scale.set(1, 0.55, 1);
  top.position.y = 0.68;
  g.add(stem, top);
  for (let i = 0; i < 4; i++) {
    const dot = new Mesh(ball(0.07, 8), toyMaterial('#ffffff'));
    const a = i * 1.7;
    dot.position.set(Math.cos(a) * 0.25, 0.86, Math.sin(a) * 0.25);
    g.add(dot);
  }
  g.scale.setScalar(s);
  return g;
}

function sandCastle(): Group {
  const g = new Group();
  const sand = toyMaterial('#f2cf8a', { finish: 'matte' });
  const base = new Mesh(new CylinderGeometry(0.5, 0.55, 0.4, 14), sand);
  base.position.y = 0.2;
  g.add(base);
  for (const [x, z] of [
    [-0.3, 0],
    [0.3, 0],
    [0, -0.3],
  ] as const) {
    const t = new Mesh(new CylinderGeometry(0.16, 0.18, 0.4, 10), sand);
    t.position.set(x, 0.6, z);
    const c = new Mesh(new ConeGeometry(0.18, 0.22, 10), sand);
    c.position.set(x, 0.9, z);
    g.add(t, c);
  }
  const flag = new Mesh(new ConeGeometry(0.08, 0.2, 3), toyMaterial('#ff8fa3'));
  flag.position.set(0, 1.15, -0.3);
  flag.rotation.z = -Math.PI / 2;
  g.add(flag);
  return g;
}

export function dressKangaroo(map: number, root: Group, life: Life) {
  const add = (o: Object3D, x: number, y: number, z: number, s = 1) => {
    o.position.set(x, y, z);
    o.scale.multiplyScalar(s);
    o.traverse((c) => {
      c.castShadow = true;
    });
    root.add(o);
    return o;
  };
  switch (map) {
    case 0: {
      add(tree('round', '#7edc8f', 1.3), -5.2, 0.05, -2.8);
      add(tree('round', '#a8e66b', 1.0), 5.0, 0.05, -3.2);
      for (const [x, z] of [
        [-4.6, 1.8],
        [4.4, 2.2],
        [-2.4, -3.6],
        [2.6, -3.4],
      ] as const)
        add(tuft('#6fcf6a'), x, 0.05, z);
      break;
    }
    case 1: {
      const b = add(new Mesh(ball(0.4, 16), toyMaterial('#ff8fa3')), 5.2, 0.45, -2.2);
      bob(life, [b], 0.2, 2);
      add(sandCastle(), -5.0, 0.05, -2.4, 1.1);
      for (const [x, z, c] of [
        [-4.2, 2.0, '#ffc4dd'],
        [4.6, 1.8, '#fff1c2'],
      ] as const)
        add(new Mesh(new ConeGeometry(0.18, 0.3, 8), toyMaterial(c)), x, 0.2, z);
      break;
    }
    case 2: {
      for (const [x, z, c] of [
        [-5, -2.4, '#ff8fbf'],
        [-4.2, -3.2, '#ffd84d'],
        [4.6, -2.6, '#c49bff'],
        [5.2, -1.6, '#ff9f7a'],
      ] as const) {
        const f = new Group();
        const stem = new Mesh(new CylinderGeometry(0.03, 0.03, 0.6, 6), toyMaterial('#6fcf6a'));
        stem.position.y = 0.3;
        const head = new Mesh(ball(0.2, 12), toyMaterial(c));
        head.scale.set(1, 0.5, 1);
        head.position.y = 0.62;
        f.add(stem, head);
        add(f, x, 0.05, z, 1.4);
      }
      fall(life, {
        count: 18,
        min: [-6, 0.2, -4],
        max: [6, 5, -1.6], // behind the number line: a petal turned its 8 into a 9
        kind: 'petal',
        colors: ['#ffc4dd', '#ffe1ef', '#fff1c2'],
      });
      break;
    }
    case 3: {
      const m = add(mushroom('#ff8fa3', 1.5), -5.0, 0.05, -2.6);
      add(mushroom('#ffb36b', 1.0), -4.0, 0.05, -3.4);
      add(mushroom('#c49bff', 1.2), 5.0, 0.05, -2.8);
      add(tree('pine', '#6fcf8a', 1.1), 3.8, 0.05, -3.8);
      spin(life, m, 0.15);
      break;
    }
    default: {
      add(snowman(1.4), -5.0, 0.05, -2.4);
      add(tree('pine', '#7ecfa0', 1.2, true), 5.0, 0.05, -2.8);
      add(tree('pine', '#8fdcb0', 0.9, true), -3.6, 0.05, -3.8);
      fall(life, { count: 30, min: [-6, 0.5, -4], max: [6, 6, 2], kind: 'snow', colors: ['#ffffff'] });
      break;
    }
  }
}
