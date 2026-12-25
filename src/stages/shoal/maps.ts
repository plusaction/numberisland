/**
 * The shoal's five roads (V3 5.2). The three gates and the fish stay where play needs them.
 *  ① 산호 큰길 — signposts with arrows    ② 물결 언덕 — round green hills
 *  ③ 가라앉은 배 — a mast and an anchor   ④ 따뜻한 샘 — chimneys that glow
 *  ⑤ 무지개 산호 — rainbow arches
 */
import { ConeGeometry, CylinderGeometry, Group, Mesh, TorusGeometry } from 'three/webgpu';
import { markStatic, mergeStatic } from '../../engine/geo/merge';
import { ball, capsule, roundedBox } from '../../engine/geo/shapes';
import { toyMaterial } from '../../engine/tsl/materials';
import type { ReefLook } from '../_shared/reef';

export interface ShoalLook extends ReefLook {
  gate: string;
  knob: string;
}

export const SHOAL_LOOKS: readonly ShoalLook[] = [
  {
    shape: 'round',
    ground: '#fbe3ae',
    corals: ['#ffb35c', '#8fd8c8', '#ff8fc4'],
    fish: ['#ffd23f', '#b18cff'],
    gate: '#ff9fb0',
    knob: '#ffd34d',
  },
  {
    shape: 'blob',
    ground: '#c5ecc4',
    corals: ['#ffd34d', '#ff8fa3', '#7fd0ff'],
    fish: ['#ffb35c', '#b18cff'],
    gate: '#8fd8e8',
    knob: '#ffffff',
  },
  {
    shape: 'square',
    ground: '#f3dcb8',
    corals: ['#8fd8c8', '#ffb35c', '#b18cff'],
    fish: ['#ffd23f', '#7fd8a0'],
    gate: '#d9a877',
    knob: '#ffd34d',
  },
  {
    shape: 'hex',
    ground: '#f6cdb6',
    corals: ['#ffd34d', '#ff9fd0', '#8fd0ff'],
    fish: ['#ffd23f', '#b18cff'],
    gate: '#c7a6ff',
    knob: '#ffb765',
  },
  {
    shape: 'flower',
    ground: '#e3d3fa',
    corals: ['#ff8fa3', '#ffd34d', '#7fd8a0'],
    fish: ['#ffb35c', '#7fd8a0'],
    gate: '#ffc4e2',
    knob: '#8fd0ff',
  },
];

const satin = (hex: string) => toyMaterial(hex, { finish: 'satin' });

/** Landmarks at both ends of the row of gates, nothing between the child and the fish. */
export function dressShoal(map: number, root: Group) {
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
      const post = new Mesh(capsule(0.09, 1.5), satin('#c98f5a'));
      post.position.y = 0.8;
      g.add(post);
      [1.35, 0.9].forEach((y, i) => {
        const dir = i ? s : -s;
        const plank = new Mesh(roundedBox(0.95, 0.32, 0.12, 0.06), satin(i ? '#7fd0ff' : '#ffd34d'));
        plank.position.set(dir * 0.12, y, 0.1);
        const tip = new Mesh(new ConeGeometry(0.22, 0.3, 4), satin(i ? '#7fd0ff' : '#ffd34d'));
        tip.scale.z = 0.35;
        tip.rotation.z = (-dir * Math.PI) / 2;
        tip.position.set(dir * 0.7, y, 0.1);
        g.add(plank, tip);
      });
    } else if (map === 1) {
      [
        [0, 0.95],
        [s * 0.9, 0.65],
      ].forEach(([x = 0, r = 1]) => {
        const hill = new Mesh(ball(r, 22), toyMaterial(r > 0.8 ? '#8fdc9a' : '#a9e8a6', { finish: 'matte' }));
        hill.scale.y = 0.75;
        hill.position.x = x;
        g.add(hill);
      });
    } else if (map === 2) {
      if (s < 0) {
        const mast = new Mesh(new CylinderGeometry(0.09, 0.13, 2.7, 12), satin('#b98352'));
        mast.position.y = 1.25;
        const yard = new Mesh(capsule(0.07, 1.3), satin('#b98352'));
        yard.rotation.z = Math.PI / 2;
        yard.position.y = 2;
        const sail = new Mesh(roundedBox(1.15, 0.8, 0.06, 0.03), toyMaterial('#fff6e6', { finish: 'matte' }));
        sail.position.set(0, 1.55, 0.06);
        g.add(mast, yard, sail);
        g.rotation.z = 0.16;
      } else {
        const iron = '#7f93ad';
        const stem = new Mesh(capsule(0.1, 1.2), satin(iron));
        stem.position.y = 0.95;
        const hook = new Mesh(new TorusGeometry(0.55, 0.1, 10, 24, Math.PI), satin(iron));
        hook.rotation.z = Math.PI;
        hook.position.y = 0.75;
        const ring = new Mesh(new TorusGeometry(0.18, 0.06, 8, 20), satin('#ffd34d'));
        ring.position.y = 1.75;
        const bar = new Mesh(capsule(0.07, 0.6), satin(iron));
        bar.rotation.z = Math.PI / 2;
        bar.position.y = 1.4;
        g.add(stem, hook, ring, bar);
        g.rotation.z = -0.14;
      }
    } else if (map === 3) {
      [
        [0, 1.15],
        [s * 0.6, 0.75],
        [s * -0.45, 0.55],
      ].forEach(([x = 0, h = 1]) => {
        const pipe = new Mesh(new CylinderGeometry(0.2, 0.34, h, 14), satin('#b98aa8'));
        pipe.position.set(x, h / 2, 0);
        const glow = new Mesh(new TorusGeometry(0.17, 0.07, 8, 18), satin('#ffb347'));
        glow.rotation.x = Math.PI / 2;
        glow.position.set(x, h, 0);
        g.add(pipe, glow);
      });
    } else {
      ['#ff8fa3', '#ffd34d', '#7fd8a0', '#8fb8ff'].forEach((hex, i) => {
        const arc = new Mesh(new TorusGeometry(1.05 - i * 0.18, 0.1, 10, 30, Math.PI), satin(hex));
        g.add(arc);
      });
    }
    add(g, s * 5.3, 0, -1.6);
  }
  mergeStatic(markStatic(still), { colors: true });
}
