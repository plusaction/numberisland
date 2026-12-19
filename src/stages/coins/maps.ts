/**
 * The coin market's five shops (V2 7.4). The counter, the tray and the coin keys stay where play needs them;
 * each place changes the awning, the ground, the sky and the goods around the stall.
 *  ① 사탕 가게 — lollipops and a jar of sweets
 *  ② 빵집 — loaves and a cake on a stand
 *  ③ 장난감 가게 — blocks, a ball and a spinning top
 *  ④ 과일 시장 — crates of apples and a watermelon
 *  ⑤ 밤 축제 장터 — paper lanterns and fireflies (a lilac evening, never dark)
 */
import { ConeGeometry, CylinderGeometry, Group, Mesh, type Object3D } from 'three/webgpu';
import { ball, roundedBox } from '../../engine/geo/shapes';
import { bob, glow, type Life, spin } from '../../engine/life/life';
import { toyMaterial } from '../../engine/tsl/materials';
import type { Mood } from '../../engine/world';
import type { GroundShape } from '../_shared/diorama';

export interface CoinsLook {
  shape: GroundShape;
  ground: string;
  /** Awning stripes and the counter. */
  stripe: string;
  counter: string;
}

export const COINS_LOOKS: readonly CoinsLook[] = [
  { shape: 'round', ground: '#ffe0ef', stripe: '#ff8fbf', counter: '#ffd6a8' },
  { shape: 'square', ground: '#f6e6c8', stripe: '#ffb36b', counter: '#e8c49a' },
  { shape: 'hex', ground: '#dff0ff', stripe: '#7fc8ff', counter: '#ffe08a' },
  { shape: 'blob', ground: '#d8f2c8', stripe: '#7edc8f', counter: '#e8c49a' },
  { shape: 'round', ground: '#cfc6f2', stripe: '#c49bff', counter: '#ffd6a8' },
];

export const COINS_MOODS: readonly Mood[] = [
  { sky: { top: '#ffc8e0', bottom: '#fff4e8' } },
  { sky: { top: '#ffd6a8', bottom: '#fff6e6' }, sun: '#ffe8c8', sunI: 2.8 },
  { sky: { top: '#9fd8ff', bottom: '#fff1d6' } },
  { sky: { top: '#a8e6b8', bottom: '#fffbe0' }, sunI: 3 },
  { sky: { top: '#7f86d8', bottom: '#d6c8f6' }, sun: '#dfe6ff', sunI: 1.8, hemi: 0.55 },
];

const shadows = (o: Object3D) =>
  o.traverse((c) => {
    c.castShadow = true;
  });

function lolly(color: string): Group {
  const g = new Group();
  const stick = new Mesh(new CylinderGeometry(0.03, 0.03, 0.9, 6), toyMaterial('#ffffff'));
  stick.position.y = 0.45;
  const candy = new Mesh(new CylinderGeometry(0.28, 0.28, 0.08, 20), toyMaterial(color));
  candy.rotation.x = Math.PI / 2;
  candy.position.y = 1.0;
  g.add(stick, candy);
  return g;
}

function loaf(): Group {
  const g = new Group();
  const b = new Mesh(ball(0.32, 14), toyMaterial('#e8a860', { finish: 'satin' }));
  b.scale.set(1.5, 0.7, 0.9);
  b.position.y = 0.22;
  g.add(b);
  return g;
}

function cake(): Group {
  const g = new Group();
  const stand = new Mesh(new CylinderGeometry(0.2, 0.3, 0.3, 16), toyMaterial('#ffffff'));
  stand.position.y = 0.15;
  const body = new Mesh(new CylinderGeometry(0.45, 0.45, 0.4, 24), toyMaterial('#ffc4dd'));
  body.position.y = 0.5;
  const cherry = new Mesh(ball(0.08, 10), toyMaterial('#ff6f91'));
  cherry.position.y = 0.78;
  g.add(stand, body, cherry);
  return g;
}

function top(): Group {
  const g = new Group();
  const body = new Mesh(new ConeGeometry(0.3, 0.45, 16), toyMaterial('#7fd3f0'));
  body.rotation.x = Math.PI;
  body.position.y = 0.3;
  const cap = new Mesh(new CylinderGeometry(0.3, 0.3, 0.08, 16), toyMaterial('#ffd166'));
  cap.position.y = 0.55;
  g.add(body, cap);
  return g;
}

function crate(fruit: string): Group {
  const g = new Group();
  const box = new Mesh(roundedBox(0.9, 0.4, 0.6, 0.06), toyMaterial('#d9a46c', { finish: 'matte' }));
  box.position.y = 0.2;
  g.add(box);
  for (let i = 0; i < 6; i++) {
    const f = new Mesh(ball(0.13, 10), toyMaterial(fruit));
    f.position.set((i % 3) * 0.26 - 0.26, 0.47, Math.floor(i / 3) * 0.24 - 0.12);
    g.add(f);
  }
  return g;
}

function lantern(color: string): Group {
  const g = new Group();
  const string = new Mesh(new CylinderGeometry(0.01, 0.01, 1.2, 4), toyMaterial('#ffffff'));
  string.position.y = 2.6;
  const l = new Mesh(ball(0.28, 14), toyMaterial(color, { rimStrength: 0.9 }));
  l.scale.set(1, 1.2, 1);
  l.position.y = 1.9;
  g.add(string, l);
  return g;
}

export function dressCoins(map: number, root: Group, life: Life) {
  const add = (o: Object3D, x: number, y: number, z: number, s = 1) => {
    o.position.set(x, y, z);
    o.scale.setScalar(s);
    shadows(o);
    root.add(o);
    return o;
  };
  switch (map) {
    case 0: {
      add(lolly('#ff8fbf'), -5.4, 0.05, -2.6, 1.3);
      add(lolly('#7fd3f0'), -4.8, 0.05, -3.2, 1.1);
      add(lolly('#ffd166'), 5.3, 0.05, -2.8, 1.2);
      const jar = new Mesh(
        new CylinderGeometry(0.4, 0.4, 0.8, 18),
        toyMaterial('#dff6ff', { finish: 'satin' }),
      );
      add(jar, 5.6, 0.45, 0.4);
      // sweets showing through the top so it reads as a sweet jar, not a grey can
      for (const [i, c] of ['#ff8fbf', '#ffd84d', '#8ee6a8', '#9fd8ff'].entries()) {
        const sweet = new Mesh(ball(0.13, 10), toyMaterial(c));
        add(sweet, 5.6 + Math.cos(i * 1.6) * 0.18, 0.8, 0.4 + Math.sin(i * 1.6) * 0.18);
      }
      break;
    }
    case 1: {
      add(loaf(), -5.2, 0.05, -2.4);
      add(loaf(), -4.6, 0.05, -1.6, 0.8);
      add(cake(), 5.3, 0.05, -2.2);
      break;
    }
    case 2: {
      const t = add(top(), -5, 0.05, -2.2, 1.2);
      spin(life, t, 3);
      const b = add(new Mesh(ball(0.4, 16), toyMaterial('#ff8fa3')), 5.2, 0.45, -2);
      bob(life, [b], 0.25, 2.2);
      add(new Mesh(roundedBox(0.6, 0.6, 0.6, 0.1), toyMaterial('#8ee6a8')), -5.6, 0.35, 0.6);
      break;
    }
    case 3: {
      add(crate('#ff6f61'), -5.2, 0.05, -2.4);
      add(crate('#ffd166'), 5.2, 0.05, -2.6);
      const melon = new Mesh(ball(0.55, 18), toyMaterial('#6fcf6a'));
      melon.scale.set(1.25, 1, 1);
      add(melon, 5.6, 0.55, 0.4);
      break;
    }
    default: {
      const ls = [
        add(lantern('#ff9fb8'), -4.8, 0, -2.8),
        add(lantern('#ffd166'), -2.6, 0.4, -3.6),
        add(lantern('#9fd8ff'), 2.8, 0.3, -3.6),
        add(lantern('#c7b3ff'), 5, 0, -2.8),
      ];
      bob(life, ls, 0.08, 1);
      glow(life, {
        count: 16,
        center: [0, 2.5, -4],
        radius: 7,
        height: [1, 4],
        color: '#fff6c8',
        size: 0.07,
      });
      break;
    }
  }
}
