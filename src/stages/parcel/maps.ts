/**
 * 📦 택배 배달 — five maps (V2 7.4). The parcel shelf stands in the middle; the town stays at the back.
 *  ① 우리 동네 — little houses with red roofs
 *  ② 공원 앞 — round trees, a bench and a duck pond
 *  ③ 학교 앞 — a toy school with a clock and a flag
 *  ④ 다리 건너 — a rainbow bridge over a blue stream
 *  ⑤ 놀이공원 — a turning big wheel and balloons
 */
import {
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  type Object3D,
  TorusGeometry,
} from 'three/webgpu';
import { ball, disc, roundedBox, waterPlane } from '../../engine/geo/shapes';
import { duck, tree } from '../../engine/life/critters';
import { bob, type Life, spin } from '../../engine/life/life';
import { sandMaterial, toyMaterial, waterMaterial } from '../../engine/tsl/materials';
import { WAVES_CALM } from '../../engine/water/waves';
import type { Mood } from '../../engine/world';
import { onTop } from '../_shared/cloud-top';
import type { GroundShape } from '../_shared/diorama';

export interface ParcelLook {
  shape: GroundShape;
  ground: string;
  /** The shelf board and the empty answer boxes. */
  shelf: string;
  box: string;
}

export const PARCEL_LOOKS: readonly ParcelLook[] = [
  { shape: 'square', ground: '#e6f0d8', shelf: '#ffe2b8', box: '#f3d9b0' },
  { shape: 'round', ground: '#cfeebf', shelf: '#fff0d0', box: '#f3d9b0' },
  { shape: 'hex', ground: '#f2ecd8', shelf: '#dff0ff', box: '#f3d9b0' },
  { shape: 'blob', ground: '#d6f0e8', shelf: '#ffe2ef', box: '#f3d9b0' },
  { shape: 'round', ground: '#f6e6ff', shelf: '#fff6c8', box: '#f3d9b0' },
];

export const PARCEL_MOODS: readonly Mood[] = [
  { sky: { top: '#8fd3ff', bottom: '#f6fbff' } },
  { sky: { top: '#9fe0b8', bottom: '#fbfff0' }, sunI: 3 },
  { sky: { top: '#a8c8ff', bottom: '#fff6e8' } },
  { sky: { top: '#7fd8e8', bottom: '#f4ffff' }, sun: '#fff4d8', sunI: 2.8 },
  { sky: { top: '#ffc8e8', bottom: '#fff4e0' } },
];

function house(roof: string, wall: string): Group {
  const g = new Group();
  const body = new Mesh(roundedBox(1.0, 0.8, 0.8, 0.08), toyMaterial(wall));
  body.position.y = 0.4;
  const top = new Mesh(new ConeGeometry(0.78, 0.55, 4), toyMaterial(roof));
  top.position.y = 1.07;
  top.rotation.y = Math.PI / 4;
  const door = new Mesh(roundedBox(0.24, 0.36, 0.04, 0.04), toyMaterial('#ffb36b'));
  door.position.set(0, 0.2, 0.41);
  const win = new Mesh(roundedBox(0.22, 0.2, 0.04, 0.04), toyMaterial('#dff6ff'));
  win.position.set(0.3, 0.52, 0.41);
  g.add(body, top, door, win);
  return g;
}

function balloon(color: string): Group {
  const g = new Group();
  const b = new Mesh(ball(0.26, 14), toyMaterial(color, { rimStrength: 0.6 }));
  b.scale.set(1, 1.2, 1);
  b.position.y = 1.8;
  const string = new Mesh(new CylinderGeometry(0.01, 0.01, 1.5, 4), toyMaterial('#ffffff'));
  string.position.y = 0.85;
  g.add(b, string);
  return g;
}

/** A flat strip along z round x = `cx`, gently winding, both ends cut along the edge of the play top. */
function streamGeometry(on: (x: number, z: number) => boolean, cx: number, half: number, top: number) {
  const STEPS = 28;
  const row = (side: number) => {
    const wind = (z: number) => cx + side * half + Math.sin(z * 0.9) * 0.22;
    const end = (dir: number) => {
      let z = 0;
      while (Math.abs(z) < 12 && on(wind(z), z)) z += dir * 0.02;
      return z;
    };
    const from = end(-1);
    const to = end(1);
    return Array.from({ length: STEPS + 1 }, (_, i) => {
      const z = from + ((to - from) * i) / STEPS;
      return [wind(z), z] as const;
    });
  };
  const left = row(-1);
  const right = row(1);
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const [lx, lz] = left[i] as readonly [number, number];
    const [rx, rz] = right[i] as readonly [number, number];
    pos.push(lx, top, lz, rx, top, rz);
    if (i < STEPS) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute(
    'normal',
    new Float32BufferAttribute(
      pos.map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  g.setAttribute('uv', new Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  g.setIndex(idx);
  return g;
}

/** Where the map's own water lies: the lawn round the rim keeps off it. */
export const PARCEL_WATER: readonly (readonly { x: number; z: number; r: number }[])[] = [
  [],
  [{ x: -4.7, z: 1.5, r: 1.5 }],
  [],
  Array.from({ length: 12 }, (_, i) => ({ x: -4.8, z: -5.5 + i, r: 1.4 })),
  [],
];

export function dressParcel(map: number, root: Group, life: Life) {
  const add = (o: Object3D, x: number, y: number, z: number, s = 1, ry = 0) => {
    o.position.set(x, y, z);
    o.scale.multiplyScalar(s);
    o.rotation.y = ry;
    o.traverse((c) => {
      c.castShadow = true;
    });
    root.add(o);
    return o;
  };
  switch (map) {
    case 0: {
      add(house('#ff8f8f', '#fff6e8'), -5.0, 0.05, -2.6, 1.2, 0.4);
      add(house('#ffb36b', '#fffaf0'), 5.0, 0.05, -2.8, 1.1, -0.4);
      add(house('#9f8cff', '#fff6e8'), -3.6, 0.05, -4.0, 0.9, 0.2);
      break;
    }
    case 1: {
      add(tree('round', '#7edc8f', 1.3), -5.2, 0.05, -2.6);
      add(tree('round', '#a8e66b', 1.0), 5.2, 0.05, -3.0);
      add(new Mesh(disc(1.3, 0.05, 36), sandMaterial('#f6e3b8')), -4.7, 0.03, 1.5);
      const pond = new Mesh(waterPlane(1.1, 36), waterMaterial('#2f9fd0', '#8fe0f5', 1.1, WAVES_CALM));
      add(pond, -4.7, 0.11, 1.5).castShadow = false;
      const d = add(duck(0.9), -4.7, 0.12, 1.4, 1, 0.7);
      bob(life, [d], 0.04, 1.4);
      const bench = new Group();
      for (const [w, h, d2, x, y] of [
        [1.3, 0.12, 0.45, 0, 0.42],
        [0.12, 0.4, 0.4, -0.5, 0.2],
        [0.12, 0.4, 0.4, 0.5, 0.2],
      ] as const) {
        const part = new Mesh(roundedBox(w, h, d2, 0.04), toyMaterial('#ffb36b'));
        part.position.set(x, y, 0);
        bench.add(part);
      }
      add(bench, -4.9, 0.02, -0.7, 1, 0.5);
      break;
    }
    case 2: {
      const school = new Group();
      const body = new Mesh(roundedBox(2.2, 1.2, 0.9, 0.1), toyMaterial('#fff0d0'));
      body.position.y = 0.6;
      const roof = new Mesh(roundedBox(2.4, 0.18, 1.0, 0.06), toyMaterial('#ff9f7a'));
      roof.position.y = 1.28;
      const clock = new Mesh(new CylinderGeometry(0.22, 0.22, 0.06, 20), toyMaterial('#ffffff'));
      clock.rotation.x = Math.PI / 2;
      clock.position.set(0, 0.95, 0.46);
      school.add(body, roof, clock);
      add(school, -4.6, 0.05, -3.2, 1, 0.35);
      const pole = new Mesh(new CylinderGeometry(0.03, 0.03, 2, 6), toyMaterial('#ffffff'));
      add(pole, 4.6, 1.0, -2.8);
      const flag = new Mesh(roundedBox(0.5, 0.32, 0.03, 0.02), toyMaterial('#7fc8ff'));
      add(flag, 4.86, 1.8, -2.8);
      break;
    }
    case 3: {
      // a winding stream with sandy banks, from the back edge of the land to the front one
      const on = onTop(PARCEL_LOOKS[3]?.shape ?? 'blob', 7, 0);
      add(new Mesh(streamGeometry(on, -4.8, 1.05, 0.05), sandMaterial('#f6e3b8')), 0, 0, 0);
      add(
        new Mesh(streamGeometry(on, -4.8, 0.75, 0.075), toyMaterial('#6fcdf5', { roughness: 0.12 })),
        0,
        0,
        0,
      );
      const colors = ['#ff8f8f', '#ffd27a', '#8ee6a8', '#7fc8ff', '#c49bff'];
      colors.forEach((c, i) => {
        const arc = new Mesh(new TorusGeometry(1.2 - i * 0.08, 0.05, 6, 24, Math.PI), toyMaterial(c));
        add(arc, -4.8, 0.06, -2.4 + i * 0.12, 1, Math.PI / 2);
      });
      add(tree('pine', '#7ecfa0', 1.1), 5.0, 0.05, -2.8);
      break;
    }
    default: {
      const wheel = new Group();
      const rim = new Mesh(new TorusGeometry(1.4, 0.07, 8, 32), toyMaterial('#ff9fc4'));
      wheel.add(rim);
      const seats = ['#ffd27a', '#8ee6a8', '#7fc8ff', '#c49bff', '#ff8f8f', '#ffb36b'];
      seats.forEach((c, i) => {
        const a = (i / seats.length) * Math.PI * 2;
        const cab = new Mesh(roundedBox(0.36, 0.3, 0.3, 0.08), toyMaterial(c));
        cab.position.set(Math.cos(a) * 1.4, Math.sin(a) * 1.4, 0);
        wheel.add(cab);
      });
      const stand = new Mesh(new ConeGeometry(0.9, 2.2, 4), toyMaterial('#ffffff'));
      add(stand, -4.8, 1.1, -3.2, 1, Math.PI / 4);
      add(wheel, -4.8, 2.3, -2.8);
      spin(life, wheel, 0.4, 'z');
      const bs = [
        add(balloon('#ff8fbf'), 4.6, 0.05, -2.6),
        add(balloon('#ffd84d'), 5.1, 0.05, -2.2),
        add(balloon('#7fc8ff'), 4.2, 0.05, -3.2),
      ];
      bob(life, bs, 0.1, 1.2);
      break;
    }
  }
}
