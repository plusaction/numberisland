/**
 * Island decorations (D40): ten little toys an island that appear in a fixed order as the child's coins grow. Procedural and cheap (a handful of meshes each); a few of them move.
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
import type { DecorId } from '../../../domain/meta';
import { mergeStatic } from '../../../engine/geo/merge';
import { ball, capsule, disc, ring, roundedBox } from '../../../engine/geo/shapes';
import { PALETTE } from '../../../engine/palette';
import { toyMaterial, woodMaterial } from '../../../engine/tsl/materials';
import { landOf } from '../lands';
import type { Decor } from '../lands/land';
import { farThing } from './far-things';
import { ONE_LOOK } from './parts';

const post = (h: number, color = '#8a5a3c') => {
  const m = new Mesh(capsule(0.06, h), woodMaterial(color));
  m.position.y = h / 2 + 0.06;
  m.castShadow = true;
  return m;
};

function buildDecor(id: DecorId): Decor {
  const g = new Group();
  switch (id) {
    case 'flags': {
      const a = post(1.3);
      a.position.x = -0.8;
      const b = post(1.3);
      b.position.x = 0.8;
      g.add(a, b);
      const colors = [PALETTE.berry, PALETTE.sun, '#2fb4cc', '#7ee08a', PALETTE.lavender];
      colors.forEach((c, i) => {
        const f = new Mesh(new ConeGeometry(0.13, 0.26, 3), toyMaterial(c));
        f.rotation.z = Math.PI;
        f.position.set(-0.6 + i * 0.3, 1.25 - Math.sin((i / 4) * Math.PI) * 0.18, 0);
        g.add(f);
      });
      return { group: g };
    }
    case 'lanterns': {
      const lights: Group[] = [];
      [-0.5, 0, 0.5].forEach((x, i) => {
        const h = 0.95 + (i % 2) * 0.32;
        const p = post(h, '#c98a5c');
        p.position.x = x;
        const l = new Group();
        const cap = toyMaterial('#e2695a', { finish: 'satin' });
        const globe = new Mesh(
          ball(0.17, 20),
          toyMaterial(i % 2 ? PALETTE.sun : '#ffb86b', { rimStrength: 1 }),
        );
        globe.scale.set(1, 0.92, 1);
        l.add(globe);
        for (const y of [-0.15, 0.15]) {
          const c = new Mesh(disc(0.1, 0.05, 18), cap);
          c.position.y = y;
          l.add(c);
        }
        for (const y of [-0.07, 0, 0.07]) {
          const rib = new Mesh(ring(Math.sqrt(0.17 * 0.17 - y * y) + 0.002, 0.007), cap);
          rib.rotation.x = Math.PI / 2;
          rib.position.y = y;
          l.add(rib);
        }
        const tassel = new Mesh(new ConeGeometry(0.035, 0.14, 10), toyMaterial(PALETTE.sun));
        tassel.position.y = -0.24;
        l.add(tassel);
        l.position.set(x, h + 0.32, 0);
        lights.push(l);
        g.add(p, l);
      });
      return {
        group: g,
        update: (t) => {
          lights.forEach((l, i) => {
            l.rotation.z = Math.sin(t * 1.4 + i) * 0.12;
          });
        },
      };
    }
    case 'balloons': {
      const bunch = new Group();
      [PALETTE.berry, '#2fb4cc', PALETTE.sun].forEach((c, i) => {
        const b = new Mesh(ball(0.28, 16), toyMaterial(c, { rimStrength: 0.5 }));
        b.position.set((i - 1) * 0.3, 1.5 + (i % 2) * 0.25, 0);
        b.scale.y = 1.15;
        bunch.add(b);
      });
      const string = new Mesh(new CylinderGeometry(0.012, 0.012, 1.3, 5), toyMaterial(PALETTE.white));
      string.position.y = 0.75;
      g.add(bunch, string, new Mesh(disc(0.2, 0.12, 12), toyMaterial('#b9a48e', { finish: 'matte' })));
      return { group: g, update: (t) => bunch.rotation.set(0, 0, Math.sin(t * 1.3) * 0.08) };
    }
    case 'bench': {
      const seat = new Mesh(roundedBox(1.2, 0.1, 0.4, 0.04), woodMaterial('#c98a5c'));
      seat.position.y = 0.42;
      seat.castShadow = true;
      const back = new Mesh(roundedBox(1.2, 0.36, 0.08, 0.03), woodMaterial('#c98a5c'));
      back.position.set(0, 0.72, -0.18);
      g.add(seat, back);
      for (const x of [-0.5, 0.5]) {
        const leg = new Mesh(roundedBox(0.1, 0.36, 0.36, 0.03), toyMaterial('#6b7280', { finish: 'matte' }));
        leg.position.set(x, 0.2, 0);
        g.add(leg);
      }
      return { group: g };
    }
    case 'windmill': {
      const tower = new Mesh(
        new CylinderGeometry(0.28, 0.5, 1.9, 8),
        toyMaterial('#fff1d9', { finish: 'matte' }),
      );
      tower.position.y = 0.95;
      tower.castShadow = true;
      const cap = new Mesh(new ConeGeometry(0.42, 0.5, 8), toyMaterial('#e2695a'));
      cap.position.y = 2.15;
      const blades = new Group();
      for (let i = 0; i < 4; i++) {
        const blade = new Mesh(
          roundedBox(0.16, 0.95, 0.04, 0.03),
          toyMaterial(PALETTE.white, { finish: 'satin' }),
        );
        blade.position.y = 0.5;
        const arm = new Group();
        arm.rotation.z = (i / 4) * Math.PI * 2;
        arm.add(blade);
        blades.add(arm);
      }
      blades.position.set(0, 1.75, 0.34);
      g.add(tower, cap, blades);
      return { group: g, update: (t) => blades.rotation.set(0, 0, t * 0.9) };
    }
    case 'swing': {
      for (const x of [-0.55, 0.55]) {
        const p = post(1.5);
        p.position.x = x;
        g.add(p);
      }
      const bar = new Mesh(roundedBox(1.3, 0.1, 0.1, 0.04), woodMaterial('#8a5a3c'));
      bar.position.y = 1.6;
      const seat = new Group();
      const plank = new Mesh(roundedBox(0.5, 0.06, 0.22, 0.02), toyMaterial(PALETTE.berry));
      plank.position.y = -1.05;
      for (const x of [-0.2, 0.2]) {
        const rope = new Mesh(new CylinderGeometry(0.012, 0.012, 1.05, 5), toyMaterial(PALETTE.white));
        rope.position.set(x, -0.52, 0);
        seat.add(rope);
      }
      seat.add(plank);
      seat.position.y = 1.58;
      g.add(bar, seat);
      return { group: g, update: (t) => seat.rotation.set(Math.sin(t * 1.6) * 0.35, 0, 0) };
    }
    case 'fountain': {
      const stone = toyMaterial('#dfe4f0', { finish: 'satin' });
      const water = toyMaterial('#7fd6ee', { rimStrength: 0.5 });
      const add = (geo: ConstructorParameters<typeof Mesh>[0], mat: typeof stone, y: number, to = g) => {
        const m = new Mesh(geo, mat);
        m.position.y = y;
        m.castShadow = true;
        to.add(m);
        return m;
      };
      add(disc(0.66, 0.12, 36), stone, 0.06);
      add(ring(0.6, 0.075), stone, 0.2).rotation.x = Math.PI / 2;
      add(disc(0.56, 0.05, 36), water, 0.17);
      add(new CylinderGeometry(0.09, 0.17, 0.42, 18), stone, 0.36);
      add(new CylinderGeometry(0.34, 0.1, 0.13, 28), stone, 0.6);
      add(disc(0.29, 0.04, 28), water, 0.66);
      add(new CylinderGeometry(0.045, 0.07, 0.2, 14), stone, 0.76);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const s = add(ball(0.06, 12), toyMaterial(i % 2 ? PALETTE.sun : '#ff9fb8'), 0.24);
        s.position.x = Math.cos(a) * 0.6;
        s.position.z = Math.sin(a) * 0.6;
      }
      // the jet: drops on an arc all round, rising and falling together
      const jet = new Group();
      const drop = toyMaterial('#d8f5ff', { rimStrength: 0.8 });
      add(ball(0.085, 14), drop, 0.18, jet);
      for (let i = 0; i < 12; i++) {
        const a = (i / 6) * Math.PI * 2;
        const k = i < 6 ? 0.5 : 1;
        const d = add(ball(0.05, 10), drop, 0.16 - k * k * 0.24, jet);
        d.position.x = Math.cos(a) * 0.26 * k;
        d.position.z = Math.sin(a) * 0.26 * k;
      }
      jet.position.y = 0.86;
      g.add(jet);
      return {
        group: g,
        update: (t) => {
          jet.scale.y = 1 + Math.sin(t * 3) * 0.18;
          jet.rotation.y = t * 0.6;
        },
      };
    }
    case 'kite': {
      // a diamond of four colours on its two sticks, three bows on the string
      const kite = new Group();
      const P = [
        [0, 0.5],
        [0.34, 0.12],
        [0, -0.46],
        [-0.34, 0.12],
      ] as const;
      const colors = [PALETTE.berry, PALETTE.sun, '#2fb4cc', '#7ee08a'];
      P.forEach(([x, y], i) => {
        const [nx, ny] = P[(i + 1) % 4] as readonly [number, number];
        const sail = new BufferGeometry();
        sail.setAttribute(
          'position',
          new Float32BufferAttribute(
            [0, 0.12, 0.05, nx, ny, 0, x, y, 0, 0, 0.12, 0.03, x, y, -0.02, nx, ny, -0.02],
            3,
          ),
        );
        sail.computeVertexNormals();
        kite.add(new Mesh(sail, toyMaterial(colors[i] as string, { finish: 'satin' })));
      });
      for (let i = 0; i < 3; i++)
        for (const side of [-1, 1]) {
          const bow = new Mesh(new ConeGeometry(0.06, 0.13, 10), toyMaterial(colors[i + 1] as string));
          bow.position.set(side * 0.06, -0.62 - i * 0.2, 0);
          bow.rotation.z = (side * Math.PI) / 2;
          kite.add(bow);
        }
      const string = new Mesh(new CylinderGeometry(0.008, 0.008, 0.66, 5), toyMaterial(PALETTE.white));
      string.position.y = -0.78;
      kite.add(string);
      kite.position.y = 2.7;
      const pole = post(0.5, '#c98a5c');
      const line = new Mesh(new CylinderGeometry(0.008, 0.008, 1.2, 5), toyMaterial(PALETTE.white));
      line.position.y = 1.1;
      g.add(kite, pole, line);
      return {
        group: g,
        update: (t) => {
          kite.position.set(Math.sin(t * 0.9) * 0.1, 2.75 + Math.sin(t * 1.4) * 0.12, 0);
          kite.rotation.z = Math.sin(t * 0.9) * 0.22;
        },
      };
    }
    case 'lighthouse': {
      [0, 1, 2].forEach((i) => {
        const band = new Mesh(
          new CylinderGeometry(0.34 - i * 0.05, 0.4 - i * 0.05, 0.7, 12),
          toyMaterial(i % 2 ? PALETTE.white : '#e2695a', { finish: 'satin' }),
        );
        band.position.y = 0.35 + i * 0.7;
        band.castShadow = true;
        g.add(band);
      });
      const lamp = new Mesh(ball(0.22, 12), toyMaterial(PALETTE.sun, { rimStrength: 1 }));
      lamp.position.y = 2.35;
      const cap = new Mesh(new ConeGeometry(0.3, 0.3, 10), toyMaterial('#6f86c9'));
      cap.position.y = 2.7;
      g.add(lamp, cap);
      return { group: g, update: (t) => lamp.scale.setScalar(1 + Math.max(0, Math.sin(t * 2.5)) * 0.25) };
    }
    case 'rainbow': {
      ['#ff6f91', '#ffc93c', '#7ee08a', '#2fb4cc', '#b9a6f2'].forEach((c, i) => {
        const arc = new Mesh(
          new TorusGeometry(6.4 - i * 0.22, 0.1, 6, 40, Math.PI),
          toyMaterial(c, { rimStrength: 0.7 }),
        );
        g.add(arc);
      });
      g.position.y = 0.2;
      return { group: g };
    }
    default:
      // the rainbow island's own ten (V2 R5) come with its land, the later islands' twenty from `far-things`
      return farThing(id, g) ?? landOf(2)?.decor?.(id, g) ?? { group: g };
  }
}

/**
 * A decoration with its still parts batched per material (V2 4.4: one island had ~300 separate meshes).
 * The moving parts are found by running the idle motion at two moments and seeing which transforms change;
 * those stay separate, what they carry is merged with them, and the rest is one batch.
 */
export const decorModel = (id: DecorId): Decor => bakeDecor(buildDecor(id));

export function bakeDecor(d: Decor): Decor {
  const moving = new Set<Object3D>();
  if (d.update) {
    const before = new Map<Object3D, string>();
    const sig = (o: Object3D) =>
      `${o.position.toArray().join()}|${o.quaternion.toArray().join()}|${o.scale.toArray().join()}|${o.visible}`;
    d.update(0.37);
    d.group.traverse((o) => {
      before.set(o, sig(o));
    });
    d.update(1.91);
    d.group.traverse((o) => {
      if (o !== d.group && before.get(o) !== sig(o)) moving.add(o);
    });
    d.update(0);
  }
  // what stands still on a moving part goes into one batch with it: a wheel with its spokes is one draw too
  const carrier = (o: Object3D): Object3D => {
    for (let p: Object3D | null = o; p && p !== d.group; p = p.parent) if (moving.has(p)) return p;
    return d.group;
  };
  const loads = new Map<Object3D, Mesh[]>();
  d.group.traverse((o) => {
    if (!(o instanceof Mesh) || moving.has(o)) return;
    const c = carrier(o);
    loads.set(c, [...(loads.get(c) ?? []), o]);
  });
  for (const [c, meshes] of loads) {
    for (const m of meshes) m.userData.static = true;
    mergeStatic(c, { colors: true, look: ONE_LOOK, wood: true });
  }
  return d;
}
