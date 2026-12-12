/**
 * The seesaw scale's five places (D64). The scale and the weight shelf stay put; each place changes the
 * ground, the sky and what is around.
 *  ① 사탕 시장 — candy stalls with striped awnings, lollipops, sprinkles drifting down
 *  ② 구름 놀이터 — cloud puffs bobbing, balloons, birds gliding high
 *  ③ 장난감 성 — toy towers with flags that sway, butterflies
 *  ④ 모래밭 시소 — sand, a little sea, a crab walking, gulls
 *  ⑤ 서커스 천막 — a striped tent, bunting, stars twinkling, confetti in the air
 */
import { ConeGeometry, CylinderGeometry, Group, Mesh, type Object3D } from 'three/webgpu';
import { ball, disc, roundedBox } from '../../engine/geo/shapes';
import { crab } from '../../engine/life/critters';
import { bob, critters, fall, flock, flutter, type Life, spin, sway } from '../../engine/life/life';
import { toyMaterial } from '../../engine/tsl/materials';
import type { Mood } from '../../engine/world';
import type { GroundShape } from '../_shared/diorama';

export interface ScaleLook {
  shape: GroundShape;
  ground: string;
  beam: string;
  post: string;
}

export const SCALE_LOOKS: readonly ScaleLook[] = [
  { shape: 'round', ground: '#ffd6e8', beam: '#ff8fb8', post: '#ffe9a8' },
  { shape: 'blob', ground: '#d9ecff', beam: '#7fc8ff', post: '#ffffff' },
  { shape: 'square', ground: '#c9e8b0', beam: '#b9a6f2', post: '#ffd23f' },
  { shape: 'round', ground: '#f6e0b0', beam: '#ff9a52', post: '#7fd4ea' },
  { shape: 'hex', ground: '#ffe0c0', beam: '#ff6f91', post: '#ffd23f' },
];

export const SCALE_MOODS: readonly Mood[] = [
  { sky: { top: '#ffc4e1', bottom: '#fff6e0' } },
  { sky: { top: '#8fd0ff', bottom: '#ffffff' }, sunI: 3.2 },
  { sky: { top: '#9fd8ff', bottom: '#fff1d6' } },
  { sky: { top: '#7fd0ff', bottom: '#fff4d6' }, sunI: 3.4 },
  { sky: { top: '#c9a6ff', bottom: '#ffe0f0' }, sun: '#ffe2bd', sunI: 2.6 },
];

const shadows = (o: Object3D) =>
  o.traverse((c) => {
    c.castShadow = true;
  });

function lollipop(color: string): Group {
  const g = new Group();
  const stick = new Mesh(new CylinderGeometry(0.05, 0.05, 1.6, 6), toyMaterial('#fffaf0'));
  stick.position.y = 0.8;
  const candy = new Mesh(disc(0.5, 0.16, 24), toyMaterial(color, { rimStrength: 0.4 }));
  candy.rotation.x = Math.PI / 2;
  candy.position.y = 1.8;
  g.add(stick, candy);
  return g;
}

function stall(color: string): Group {
  const g = new Group();
  const table = new Mesh(roundedBox(1.8, 0.8, 0.9, 0.1), toyMaterial('#fff2d6'));
  table.position.y = 0.4;
  g.add(table);
  for (let i = 0; i < 4; i++) {
    const stripe = new Mesh(roundedBox(0.45, 0.08, 1.1, 0.03), toyMaterial(i % 2 ? '#ffffff' : color));
    stripe.position.set(-0.68 + i * 0.45, 1.75, 0);
    stripe.rotation.x = 0.2;
    g.add(stripe);
  }
  for (const x of [-0.85, 0.85]) {
    const post = new Mesh(new CylinderGeometry(0.04, 0.04, 1.4, 6), toyMaterial('#fffaf0'));
    post.position.set(x, 1.1, 0.3);
    g.add(post);
  }
  for (let i = 0; i < 3; i++) {
    const sweet = new Mesh(ball(0.14, 10), toyMaterial(['#ff8fb8', '#ffd23f', '#7fe0c0'][i] as string));
    sweet.position.set(-0.5 + i * 0.5, 0.9, 0);
    g.add(sweet);
  }
  return g;
}

function tower(color: string): { g: Group; flag: Mesh } {
  const g = new Group();
  const body = new Mesh(new CylinderGeometry(0.7, 0.8, 2.6, 16), toyMaterial('#fff2d6'));
  body.position.y = 1.3;
  const roof = new Mesh(new ConeGeometry(0.95, 1.2, 16), toyMaterial(color));
  roof.position.y = 3.2;
  const pole = new Mesh(new CylinderGeometry(0.03, 0.03, 0.8, 6), toyMaterial('#fffaf0'));
  pole.position.y = 4.1;
  const flag = new Mesh(roundedBox(0.5, 0.3, 0.04, 0.02), toyMaterial('#ffd23f'));
  flag.position.set(0.25, 4.3, 0);
  g.add(body, roof, pole, flag);
  return { g, flag };
}

function puff(): Group {
  const c = new Group();
  for (let k = 0; k < 3; k++) {
    const p = new Mesh(ball(0.6 - k * 0.1, 12), toyMaterial('#ffffff', { finish: 'matte' }));
    p.position.set(k * 0.7 - 0.7, k === 1 ? 0.25 : 0, 0);
    c.add(p);
  }
  return c;
}

export function dressScale(map: number, root: Group, life: Life) {
  const add = (o: Object3D, x: number, y: number, z: number, s = 1) => {
    o.position.set(x, y, z);
    o.scale.setScalar(s);
    shadows(o);
    root.add(o);
    return o;
  };
  switch (map) {
    case 0: {
      add(stall('#ff8fb8'), -5.4, 0, -3.2).rotation.y = 0.5;
      add(stall('#7fc8ff'), 5.4, 0, -3.2).rotation.y = -0.5;
      const pops = [
        add(lollipop('#ff6f91'), -6.2, 0, 0.6),
        add(lollipop('#ffd23f'), 6.2, 0, 0.4),
        add(lollipop('#a77bff'), -3.6, 0, -5.4),
        add(lollipop('#7fe0c0'), 3.8, 0, -5.6),
      ];
      sway(life, pops, 0.06, 1);
      fall(life, {
        count: 40,
        min: [-8, 0, -7],
        max: [8, 8, 3],
        kind: 'sprinkle',
        colors: ['#ff8fb8', '#ffd23f', '#7fc8ff', '#7fe0c0'],
        speed: 0.6,
      });
      break;
    }
    case 1: {
      const puffs = [
        add(puff(), -5.8, 0.6, -2.4),
        add(puff(), 5.8, 0.8, -2.8),
        add(puff(), -3.4, 0.5, -5.6, 0.8),
        add(puff(), 3.6, 0.7, -5.8, 0.9),
      ];
      bob(life, puffs, 0.15, 0.8);
      const balloons: Object3D[] = [];
      for (const [x, z, c] of [
        [-6.4, 1.6, '#ff8fb8'],
        [6.4, 1.2, '#ffd23f'],
        [-4.6, -4.4, '#a77bff'],
        [4.8, -4.6, '#7fe0c0'],
      ] as const) {
        const b = new Group();
        const orb = new Mesh(ball(0.38, 14), toyMaterial(c, { rimStrength: 0.4 }));
        orb.position.y = 2.6;
        const str = new Mesh(new CylinderGeometry(0.01, 0.01, 2.2, 4), toyMaterial('#ffffff'));
        str.position.y = 1.2;
        b.add(orb, str);
        balloons.push(add(b, x, 0, z));
      }
      bob(life, balloons, 0.12, 1.1);
      life.keepClear(...puffs, ...balloons);
      flock(life, { count: 4, center: [0, 7, -6], radius: 7, height: 7, color: '#ffffff', style: 'glide' });
      break;
    }
    case 2: {
      const flags: Object3D[] = [];
      for (const [x, z, c] of [
        [-5.8, -3.6, '#ff8fb8'],
        [5.8, -3.6, '#7fc8ff'],
        [-3.2, -5.8, '#a77bff'],
        [3.2, -5.8, '#ffb27a'],
      ] as const) {
        const t = tower(c);
        add(t.g, x, 0, z, 0.9);
        flags.push(t.flag);
      }
      sway(life, flags, 0.25, 2.2);
      flutter(life, {
        count: 5,
        center: [0, 1.2, -1],
        radius: 6,
        height: [0.6, 2.4],
        colors: ['#ffd23f', '#ff9fc5'],
      });
      break;
    }
    case 3: {
      const sea = new Mesh(disc(6, 0.05, 40), toyMaterial('#7fd4ea', { roughness: 0.1 }));
      sea.scale.set(1.6, 1, 0.5);
      add(sea, 0, 0.04, -8.4);
      const umbrella = new Group();
      const pole = new Mesh(new CylinderGeometry(0.05, 0.05, 2.4, 6), toyMaterial('#fffaf0'));
      pole.position.y = 1.2;
      const top = new Mesh(new ConeGeometry(1.3, 0.6, 12), toyMaterial('#ff8fb8'));
      top.position.y = 2.5;
      umbrella.add(pole, top);
      add(umbrella, -5.6, 0, -2.6);
      const ball1 = new Mesh(ball(0.4, 16), toyMaterial('#ffd23f'));
      add(ball1, 5.4, 0.4, -1.8);
      spin(life, ball1, 0.6, 'y');
      critters(life, {
        make: () => crab(1.6),
        count: 2,
        path: { kind: 'line', from: [-6, 0, 1.6], to: [-3.6, 0, 3.4] },
        speed: 0.25,
        gait: 'scuttle',
        spacing: 0.4,
      });
      flock(life, { count: 4, center: [0, 7, -6], radius: 7, height: 7, color: '#ffffff', style: 'glide' });
      break;
    }
    case 4: {
      // the big top behind: striped walls and a cone roof with a flag
      const tent = new Group();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const panel = new Mesh(roundedBox(1.7, 2.6, 0.1, 0.03), toyMaterial(i % 2 ? '#ffffff' : '#ff6f91'));
        panel.position.set(Math.sin(a) * 3.2, 1.3, Math.cos(a) * 3.2);
        panel.rotation.y = a;
        tent.add(panel);
      }
      const roof = new Mesh(new ConeGeometry(3.6, 2.4, 12), toyMaterial('#ffd23f'));
      roof.position.y = 3.8;
      tent.add(roof);
      add(tent, 0, 0, -11, 1);
      fall(life, {
        count: 40,
        min: [-8, 0, -7],
        max: [8, 8, 3],
        kind: 'petal',
        colors: ['#ff8fb8', '#ffd23f', '#7fc8ff'],
        speed: 0.5,
      });
      fall(life, {
        count: 25,
        min: [-9, 4, -12],
        max: [9, 9, -6],
        kind: 'star',
        colors: ['#fff27a'],
        speed: 0,
      });
      break;
    }
  }
}
