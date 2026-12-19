/**
 * The lift's five buildings (V2 7.4). The tower, its floor display and the key panel stay where play needs
 * them; each place changes the ground, the sky and the toys around it.
 *  ① 장난감 백화점 — stacked toy blocks, a teddy bear and balloons by the door
 *  ② 구름 호텔 — fat clouds drifting round the tower, a little flag on the roof
 *  ③ 로봇 공장 — turning gears and a helper robot waving
 *  ④ 도서관 탑 — stacks of colourful books, paper stars drifting down
 *  ⑤ 달빛 전망대 — a big moon, twinkling stars (a lilac evening, never dark)
 */
import { CylinderGeometry, Group, Mesh, type Object3D } from 'three/webgpu';
import { ball, roundedBox } from '../../engine/geo/shapes';
import { bob, fall, glow, type Life, spin } from '../../engine/life/life';
import { toyMaterial } from '../../engine/tsl/materials';
import type { Mood } from '../../engine/world';
import type { GroundShape } from '../_shared/diorama';

export interface ElevatorLook {
  shape: GroundShape;
  ground: string;
  /** The tower's walls and its trim. */
  wall: string;
  trim: string;
}

export const ELEVATOR_LOOKS: readonly ElevatorLook[] = [
  { shape: 'square', ground: '#ffe2b8', wall: '#7fd3f0', trim: '#ffd84d' },
  { shape: 'round', ground: '#e6f2ff', wall: '#ffffff', trim: '#9fc8ff' },
  { shape: 'hex', ground: '#d8dee8', wall: '#b8c6dc', trim: '#ffa94d' },
  { shape: 'square', ground: '#f3e2c4', wall: '#e8b07a', trim: '#8ee6a8' },
  { shape: 'round', ground: '#c9c0ef', wall: '#a99ce8', trim: '#ffe08a' },
];

export const ELEVATOR_MOODS: readonly Mood[] = [
  { sky: { top: '#9fd8ff', bottom: '#fff1d6' } },
  { sky: { top: '#b8e2ff', bottom: '#ffffff' }, sunI: 3 },
  { sky: { top: '#a9c0dc', bottom: '#f0f4f8' }, sun: '#fff2dc', sunI: 2.6 },
  { sky: { top: '#ffd2a0', bottom: '#fff4dc' }, sun: '#ffe2b8', sunI: 2.8 },
  { sky: { top: '#7f86d8', bottom: '#d6c8f6' }, sun: '#dfe6ff', sunI: 1.8, hemi: 0.55 },
];

const shadows = (o: Object3D) =>
  o.traverse((c) => {
    c.castShadow = true;
  });

function blocks(): Group {
  const g = new Group();
  const cols = ['#ff8fa3', '#ffd166', '#7fd3f0', '#8ee6a8'];
  for (let i = 0; i < 4; i++) {
    const b = new Mesh(roundedBox(0.5, 0.5, 0.5, 0.08), toyMaterial(cols[i] as string));
    b.position.set((i % 2) * 0.55 - 0.27, 0.25 + Math.floor(i / 2) * 0.5, 0);
    b.rotation.y = i * 0.3;
    g.add(b);
  }
  return g;
}

function teddy(): Group {
  const g = new Group();
  const fur = toyMaterial('#e0a070', { finish: 'matte' });
  const body = new Mesh(ball(0.4, 16), fur);
  body.position.y = 0.4;
  const head = new Mesh(ball(0.3, 16), fur);
  head.position.y = 0.95;
  g.add(body, head);
  for (const x of [-0.2, 0.2]) {
    const ear = new Mesh(ball(0.1, 10), fur);
    ear.position.set(x, 1.2, 0);
    const eye = new Mesh(ball(0.04, 8), toyMaterial('#3b3355'));
    eye.position.set(x * 0.5, 1.0, 0.27);
    g.add(ear, eye);
  }
  const snout = new Mesh(ball(0.1, 10), toyMaterial('#ffe2c4'));
  snout.position.set(0, 0.9, 0.27);
  g.add(snout);
  return g;
}

function balloon(color: string): Group {
  const g = new Group();
  const orb = new Mesh(ball(0.32, 14), toyMaterial(color, { rimStrength: 0.4 }));
  orb.scale.set(1, 1.15, 1);
  orb.position.y = 2.1;
  const str = new Mesh(new CylinderGeometry(0.01, 0.01, 1.7, 4), toyMaterial('#ffffff'));
  str.position.y = 0.95;
  g.add(orb, str);
  return g;
}

function cloud(): Group {
  const g = new Group();
  for (let k = 0; k < 4; k++) {
    const puff = new Mesh(ball(0.5 - (k % 2) * 0.12, 12), toyMaterial('#ffffff', { finish: 'matte' }));
    puff.position.set(k * 0.5 - 0.75, k === 1 || k === 2 ? 0.22 : 0, 0);
    g.add(puff);
  }
  return g;
}

function gear(color: string, r: number): Group {
  const g = new Group();
  const m = toyMaterial(color);
  const hub = new Mesh(new CylinderGeometry(r, r, 0.18, 20), m);
  hub.rotation.x = Math.PI / 2;
  g.add(hub);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const tooth = new Mesh(roundedBox(0.2, 0.22, 0.18, 0.04), m);
    tooth.position.set(Math.cos(a) * (r + 0.08), Math.sin(a) * (r + 0.08), 0);
    tooth.rotation.z = a;
    g.add(tooth);
  }
  const cap = new Mesh(new CylinderGeometry(r * 0.35, r * 0.35, 0.22, 14), toyMaterial('#ffffff'));
  cap.rotation.x = Math.PI / 2;
  g.add(cap);
  return g;
}

function robot(): Group {
  const g = new Group();
  const body = new Mesh(roundedBox(0.6, 0.7, 0.45, 0.12), toyMaterial('#9fc8ff'));
  body.position.y = 0.55;
  const head = new Mesh(roundedBox(0.5, 0.4, 0.4, 0.1), toyMaterial('#cfe2ff'));
  head.position.y = 1.15;
  g.add(body, head);
  for (const x of [-0.11, 0.11]) {
    const eye = new Mesh(ball(0.06, 10), toyMaterial('#7fe8ff', { rimStrength: 0.8 }));
    eye.position.set(x, 1.18, 0.2);
    g.add(eye);
  }
  const ant = new Mesh(ball(0.07, 10), toyMaterial('#ff8fa3'));
  ant.position.y = 1.5;
  g.add(ant);
  return g;
}

function books(): Group {
  const g = new Group();
  const cols = ['#ff8fa3', '#7fd3f0', '#ffd166', '#8ee6a8', '#c7b3ff'];
  for (let i = 0; i < 5; i++) {
    const b = new Mesh(roundedBox(0.8 - i * 0.05, 0.16, 0.55, 0.03), toyMaterial(cols[i] as string));
    b.position.y = 0.08 + i * 0.17;
    b.rotation.y = (i % 2 ? 1 : -1) * 0.12;
    g.add(b);
  }
  return g;
}

export function dressElevator(map: number, root: Group, life: Life) {
  const add = (o: Object3D, x: number, y: number, z: number, s = 1) => {
    o.position.set(x, y, z);
    o.scale.setScalar(s);
    shadows(o);
    root.add(o);
    return o;
  };
  switch (map) {
    case 0: {
      add(blocks(), -5.2, 0.05, -2.4);
      add(blocks(), 5.4, 0.05, -2.8, 0.9);
      add(teddy(), -4.8, 0.05, 0.6);
      const bs = [add(balloon('#ff8fa3'), 4.6, 0, 0.2), add(balloon('#ffd166'), 5.2, 0, -0.4, 0.9)];
      bob(life, bs, 0.12, 1.1);
      break;
    }
    case 1: {
      const cs = [
        add(cloud(), -5.6, 2.2, -3, 1.3),
        add(cloud(), 5.8, 3.4, -3.4, 1.1),
        add(cloud(), -5.2, 4.4, -4.6, 0.9),
      ];
      bob(life, cs, 0.2, 0.6);
      fall(life, {
        count: 24,
        min: [-8, 0, -7],
        max: [8, 7, -2],
        kind: 'bubble',
        colors: ['#ffffff', '#cfe8ff'],
        speed: 0.6,
      });
      break;
    }
    case 2: {
      const g1 = add(gear('#ffa94d', 0.55), -5.2, 1.4, -3);
      const g2 = add(gear('#9fc8ff', 0.4), -4.2, 2.3, -3.1);
      const g3 = add(gear('#8ee6a8', 0.6), 5.3, 1.6, -3.2);
      spin(life, g1, 0.8, 'z');
      spin(life, g2, -1.1, 'z');
      spin(life, g3, -0.7, 'z');
      const bot = add(robot(), 4.6, 0.05, 0.4);
      bob(life, [bot], 0.06, 2);
      break;
    }
    case 3: {
      add(books(), -5, 0.05, -2.2);
      add(books(), 5.2, 0.05, -2.6, 1.1);
      add(books(), -5.6, 0.05, 0.8, 0.8);
      fall(life, {
        count: 30,
        min: [-8, 0, -7],
        max: [8, 8, 0],
        kind: 'star',
        colors: ['#ffe08a', '#ffffff', '#ffc4dd'],
        speed: 0.5,
      });
      break;
    }
    default: {
      const moon = new Mesh(ball(1.2, 24), toyMaterial('#fff4c2', { rimStrength: 0.9 }));
      add(moon, 5.6, 6.2, -7);
      glow(life, {
        count: 18,
        center: [0, 3.5, -5],
        radius: 7,
        height: [2, 6],
        color: '#fff6c8',
        size: 0.08,
      });
      break;
    }
  }
}
