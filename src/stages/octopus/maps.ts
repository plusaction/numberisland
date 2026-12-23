/**
 * The octopus till's five places (V3 5.2). The counter, baskets and plates stay where play needs them; each place
 * changes the sand, the water, the counter's colours and the goods round it.
 *  ① 문어 가게 — a bell and stacked bowls   ② 간식 골목 — shrimp skewers and buns   ③ 선물 가게 — wrapped boxes
 *  ④ 등불 시장 — paper lanterns             ⑤ 용궁 매점 — pearl pillars and a golden crown
 */
import { ConeGeometry, CylinderGeometry, Group, Mesh, TorusGeometry } from 'three/webgpu';
import { bakeParts, markStatic, mergeStatic } from '../../engine/geo/merge';
import { ball, capsule, roundedBox } from '../../engine/geo/shapes';
import { bob, type Life } from '../../engine/life/life';
import { toyMaterial } from '../../engine/tsl/materials';
import type { ReefLook } from '../_shared/reef';

export interface OctopusLook extends ReefLook {
  counter: string;
  stripe: string;
  skin: string;
}

export const OCTOPUS_LOOKS: readonly OctopusLook[] = [
  {
    shape: 'round',
    ground: '#f7e2b0',
    corals: ['#ff7f8f', '#ffa04d', '#c79bff'],
    fish: ['#ff9d4d', '#ff7fa8'],
    counter: '#6fd3cf',
    stripe: '#ff8f9f',
    skin: '#ff8f9f',
  },
  {
    shape: 'blob',
    ground: '#ffdcc0',
    corals: ['#ffb347', '#ff8fa3', '#ffd34d'],
    fish: ['#ffd23f', '#ff9d4d'],
    counter: '#ffb36b',
    stripe: '#ffffff',
    skin: '#ff9d7a',
  },
  {
    shape: 'hex',
    ground: '#d8f0dc',
    corals: ['#ff8fc4', '#8fd0ff', '#b7e36b'],
    fish: ['#ff7fa8', '#ffd23f'],
    counter: '#b79bff',
    stripe: '#ffd34d',
    skin: '#ff8fc4',
  },
  {
    shape: 'flower',
    ground: '#e3d6f7',
    corals: ['#ff9fb8', '#c79bff', '#ffcf6b'],
    fish: ['#ffd23f', '#ff9d4d'],
    counter: '#ff9fb8',
    stripe: '#ffe27a',
    skin: '#c79bff',
  },
  {
    shape: 'square',
    ground: '#cfe6f5',
    corals: ['#ffd34d', '#7fd8ff', '#ff8fa3'],
    fish: ['#ffd23f', '#ff7fa8'],
    counter: '#ffd34d',
    stripe: '#ffffff',
    skin: '#ff8f9f',
  },
];

const satin = (hex: string) => toyMaterial(hex, { finish: 'satin' });

/** Goods beside the counter, left and right; nothing in front of the plates. */
export function dressOctopus(map: number, root: Group, life: Life) {
  const add = (o: Group | Mesh, x: number, y: number, z: number) => {
    o.position.set(x, y, z);
    o.traverse((c) => {
      c.castShadow = true;
    });
    still.add(o);
    return o;
  };
  const still = new Group();
  root.add(still);
  const side = [-1, 1] as const;
  if (map === 0) {
    for (const s of side)
      for (let k = 0; k < 3; k++) {
        const bowl = new Mesh(
          new CylinderGeometry(0.42 - k * 0.05, 0.28, 0.2, 22),
          satin(k % 2 ? '#ffffff' : '#8fd0ff'),
        );
        add(bowl, s * 4.3, 0.12 + k * 0.2, -1.4);
      }
  } else if (map === 1) {
    for (const s of side)
      for (let k = 0; k < 2; k++) {
        const g = new Group();
        const stick = new Mesh(new CylinderGeometry(0.035, 0.035, 1.5, 8), satin('#f3dcb0'));
        stick.position.y = 0.75;
        g.add(stick);
        for (let j = 0; j < 3; j++) {
          const bun = new Mesh(ball(0.22, 14), satin(['#ffb3c7', '#fff2d6', '#a8e0a0'][j] as string));
          bun.position.y = 0.62 + j * 0.4;
          g.add(bun);
        }
        g.rotation.z = (k ? 0.16 : -0.16) * s;
        add(g, s * (4.1 + k * 0.6), 0, -1.5 + k * 0.3);
      }
  } else if (map === 2) {
    const wrap = ['#ff9fc5', '#8fd0ff', '#ffe08a', '#b5e8b0'];
    side.forEach((s, n) => {
      for (let k = 0; k < 2; k++) {
        const g = new Group();
        const h = 0.8 - k * 0.22;
        const box = new Mesh(roundedBox(h, h, h, 0.08), satin(wrap[n * 2 + k] as string));
        box.position.y = h / 2;
        const band = new Mesh(roundedBox(h * 1.02, h * 1.02, 0.14, 0.03), satin('#ffffff'));
        band.position.y = h / 2;
        const knot = new Mesh(new TorusGeometry(0.12, 0.05, 8, 18), satin('#ffffff'));
        knot.position.y = h + 0.12;
        g.add(box, band, knot);
        add(g, s * (4.2 + k * 0.75), 0, -1.5 + k * 0.55);
      }
    });
  } else if (map === 3) {
    side.forEach((s, n) => {
      const pole = new Mesh(new CylinderGeometry(0.06, 0.08, 3, 12), satin('#fff2e0'));
      add(pole, s * 4.4, 1.5, -1.8);
      const g = new Group();
      const lamp = new Mesh(ball(0.42, 20), toyMaterial(n ? '#ffd166' : '#ff9f8a', { rimStrength: 0.9 }));
      lamp.scale.y = 1.15;
      for (const y of [-0.46, 0.46]) {
        const cap = new Mesh(new CylinderGeometry(0.16, 0.16, 0.08, 16), satin('#fff2e0'));
        cap.position.y = y;
        g.add(cap);
      }
      const tassel = new Mesh(capsule(0.05, 0.22), satin('#ffffff'));
      tassel.position.y = -0.68;
      g.add(lamp, tassel);
      g.position.set(s * 3.95, 2.55, -1.7);
      root.add(bakeParts(g));
      bob(life, [g], 0.07, 1.1);
    });
  } else {
    for (const s of side) {
      const pillar = new Mesh(new CylinderGeometry(0.24, 0.3, 2.3, 18), satin('#ffffff'));
      add(pillar, s * 4.4, 1.15, -1.8);
      const ring = new Mesh(new TorusGeometry(0.28, 0.07, 10, 24), satin('#ffd34d'));
      ring.rotation.x = Math.PI / 2;
      add(ring, s * 4.4, 2.28, -1.8);
      const pearl = new Mesh(ball(0.36, 20), toyMaterial('#fff0f6', { rimStrength: 0.6 }));
      add(pearl, s * 4.4, 2.66, -1.8);
    }
  }
  mergeStatic(markStatic(still), { colors: true });
}

/** The octopus king's crown (⑤), worn on the round head. */
export function crown(): Group {
  const g = new Group();
  const band = new Mesh(new CylinderGeometry(0.17, 0.15, 0.1, 20), satin('#ffd34d'));
  g.add(band);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const tip = new Mesh(new ConeGeometry(0.05, 0.13, 10), satin('#ffd34d'));
    tip.position.set(Math.cos(a) * 0.13, 0.1, Math.sin(a) * 0.13);
    g.add(tip);
  }
  return bakeParts(g);
}
