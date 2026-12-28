/**
 * The submarine's five diving spots (V3 5.2). The depth pole, the boat and the keys stay where play needs them.
 *  ① 얕은 바다 — starfish and stones   ② 거북 바위 — a turtle-shaped rock
 *  ③ 보물 골짜기 — treasure chests      ④ 해파리 숲 — glowing jellyfish
 *  ⑤ 깊은 바다 — tall dark rocks with lights
 */
import { CylinderGeometry, Group, Mesh, TorusGeometry } from 'three/webgpu';
import { bakeParts, markStatic, mergeStatic } from '../../engine/geo/merge';
import { ball, capsule, roundedBox } from '../../engine/geo/shapes';
import { eyes } from '../../engine/life/eyes';
import { type Life, sway } from '../../engine/life/life';
import { toyMaterial } from '../../engine/tsl/materials';
import type { ReefLook } from '../_shared/reef';

export interface SubLook extends ReefLook {
  boat: string;
  trim: string;
  pole: string;
}

export const SUBMARINE_LOOKS: readonly SubLook[] = [
  {
    shape: 'round',
    ground: '#fbe7b8',
    corals: ['#ff8fa3', '#8fd8c8', '#ffb35c'],
    fish: ['#ff9d4d', '#ffd23f'],
    boat: '#ffd23f',
    trim: '#ff7f6b',
    pole: '#ff9fb0',
  },
  {
    shape: 'blob',
    ground: '#cfeac0',
    corals: ['#ffd34d', '#ff8fc4', '#7fd0ff'],
    fish: ['#ffb35c', '#b18cff'],
    boat: '#ff9d6b',
    trim: '#4fb8d8',
    pole: '#7fd8b0',
  },
  {
    shape: 'hex',
    ground: '#f3d3a4',
    corals: ['#8fd8c8', '#b18cff', '#ff8fa3'],
    fish: ['#ffd23f', '#ff7fa8'],
    boat: '#6fc4ff',
    trim: '#ffd23f',
    pole: '#d9a877',
  },
  {
    shape: 'flower',
    ground: '#dccdf7',
    corals: ['#ff9fd0', '#8fd0ff', '#ffd34d'],
    fish: ['#ffb35c', '#7fd8a0'],
    boat: '#ff9fc5',
    trim: '#8f7bff',
    pole: '#b99bff',
  },
  {
    shape: 'square',
    ground: '#b9cdf0',
    corals: ['#ffd34d', '#ff8fa3', '#8fe0d0'],
    fish: ['#ffd23f', '#ff9d4d'],
    boat: '#ffd23f',
    trim: '#5f7fe0',
    pole: '#7f9bea',
  },
];

const satin = (hex: string) => toyMaterial(hex, { finish: 'satin' });

/** Landmarks far left and right. */
export function dressSubmarine(map: number, root: Group, life: Life) {
  const still = new Group();
  root.add(still);
  const add = (o: Group | Mesh, x: number, y: number, z: number) => {
    o.position.set(x, y, z);
    o.traverse((c) => {
      c.castShadow = true;
    });
    still.add(o);
  };
  for (const s of [-1, 1]) {
    const g = new Group();
    if (map === 0) {
      const stone = new Mesh(ball(0.8, 18), satin('#a9c2cc'));
      stone.scale.set(1.15, 0.6, 0.9);
      stone.position.y = 0.2;
      g.add(stone);
      const star = new Group();
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        const arm = new Mesh(capsule(0.11, 0.3), satin(s < 0 ? '#ff9d4d' : '#ff7fa8'));
        arm.position.set(Math.sin(a) * 0.2, Math.cos(a) * 0.2, 0);
        arm.rotation.z = -a;
        star.add(arm);
      }
      // stands beside the batch, so pressing it makes it hop
      const toy = bakeParts(star);
      toy.position.set(s * 5.1, 0.62, -1.2);
      toy.rotation.x = -0.75;
      root.add(toy);
    } else if (map === 1) {
      const shell = new Mesh(ball(0.85, 22), satin('#7fbf8a'));
      shell.scale.set(1.15, 0.7, 1);
      shell.position.y = 0.3;
      const rim = new Mesh(new TorusGeometry(0.9, 0.12, 10, 30), satin('#e9d59a'));
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.28;
      rim.scale.x = 1.12;
      const head = new Group();
      const skull = new Mesh(ball(0.32, 16), satin('#b6dc8f'));
      head.add(skull);
      eyes(head, 0.1, 0.27, 0.13, 0.07);
      head.position.set(-s * 1.05, 0.5, 0.45);
      g.add(shell, rim, head);
    } else if (map === 2) {
      const box = new Mesh(roundedBox(1.25, 0.62, 0.8, 0.1), satin('#b9793f'));
      box.position.y = 0.32;
      const lid = new Mesh(roundedBox(1.25, 0.16, 0.8, 0.07), satin('#d1904f'));
      lid.position.set(0, 0.86, -0.36);
      lid.rotation.x = -0.9;
      g.add(box, lid);
      for (const x of [-0.42, 0.42]) {
        const band = new Mesh(roundedBox(0.12, 0.66, 0.84, 0.04), satin('#ffd34d'));
        band.position.set(x, 0.32, 0);
        g.add(band);
      }
      for (let k = 0; k < 7; k++) {
        const gold = new Mesh(ball(0.15, 12), satin(k % 3 ? '#ffd84d' : '#ff9fc5'));
        gold.position.set((k - 3) * 0.16, 0.66 + (k % 2) * 0.07, (k % 3) * 0.12 - 0.08);
        g.add(gold);
      }
      g.rotation.y = -s * 0.35;
    } else if (map === 3) {
      [0, 1].forEach((k) => {
        const j = new Group();
        const cap = new Mesh(
          ball(0.42 - k * 0.1, 20),
          toyMaterial(k ? '#a9e0ff' : '#ffb8e0', { rimStrength: 0.9 }),
        );
        cap.scale.y = 0.72;
        j.add(cap);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          const arm = new Mesh(capsule(0.04, 0.55), satin('#fff0fa'));
          arm.position.set(Math.cos(a) * 0.2, -0.42, Math.sin(a) * 0.2);
          j.add(arm);
        }
        const all = bakeParts(j);
        all.position.set(s * (4.9 + k * 0.9), 1.9 + k * 0.8, -1.9 - k * 0.5);
        root.add(all);
        sway(life, [all], 0.1, 0.8 + k * 0.2);
      });
    } else
      [
        [0, 2.3, 0.5],
        [s * 0.75, 1.5, 0.42],
      ].forEach(([x = 0, h = 1, r = 0.4]) => {
        const rock = new Mesh(
          new CylinderGeometry(r * 0.55, r, h, 9),
          toyMaterial('#6f86c4', { finish: 'matte' }),
        );
        rock.position.set(x, h / 2, 0);
        const lamp = new Mesh(ball(0.17, 14), toyMaterial('#fff2a8', { rimStrength: 0.9 }));
        lamp.position.set(x, h + 0.1, 0);
        g.add(rock, lamp);
      });
    if (g.children.length > 0) add(g, s * 5.1, 0, -1.7);
  }
  mergeStatic(markStatic(still), { colors: true });
}
