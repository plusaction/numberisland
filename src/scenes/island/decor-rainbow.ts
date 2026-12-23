/**
 * The rainbow island's ten decorations (V2 R5 / D81): candy-bright playground toys that keep arriving after the
 * first island's ten are all out (gems only ever grow, so nothing here ever goes away). Procedural and cheap —
 * a handful of meshes each, pastel and light (never dark), a few with a slow idle motion.
 */
import {
  CatmullRomCurve3,
  ConeGeometry,
  CylinderGeometry,
  Group as G,
  type Group,
  Mesh,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three/webgpu';
import type { DecorId } from '../../domain/meta';
import { ball, capsule, disc, roundedBox } from '../../engine/geo/shapes';
import { PALETTE } from '../../engine/palette';
import { toyMaterial } from '../../engine/tsl/materials';

const CANDY = ['#ff8fb8', '#ffd166', '#8ee6a8', '#7fd3f0', '#c7b3ff'] as const;
const pick = (i: number) => CANDY[i % CANDY.length] as string;

const stick = (h: number, color: string = PALETTE.white) => {
  const m = new Mesh(capsule(0.05, h), toyMaterial(color, { finish: 'satin' }));
  m.position.y = h / 2 + 0.05;
  m.castShadow = true;
  return m;
};

/** Same shape as `Decor` in decor.ts (not imported: decor.ts imports this file). */
interface Decor {
  group: Group;
  update?(t: number): void;
}

/** A two-turn spiral lying on the front of a flattened ball (radius 0.3, 0.42 deep). */
function swirlGeometry() {
  const pts = Array.from({ length: 40 }, (_, k) => {
    const r = 0.015 + (k / 39) * 0.255;
    const a = (k / 39) * Math.PI * 4.4;
    const z = 0.42 * Math.sqrt(Math.max(0, 0.09 - r * r));
    return new Vector3(Math.cos(a) * r, Math.sin(a) * r, z);
  });
  return new TubeGeometry(new CatmullRomCurve3(pts), 64, 0.026, 6);
}

export function rainbowDecor(id: DecorId, g: Group): Decor {
  switch (id) {
    case 'lollipops': {
      [-0.45, 0, 0.45].forEach((x, i) => {
        const h = 0.9 + (i % 2) * 0.35;
        const s = stick(h);
        s.position.x = x;
        // clear candy colours and a wound-up swirl on a fat disc, so it is a sweet and not a road sign (V3 4.4)
        const hex = ['#ff4f8b', '#ffa51f', '#22b8a0'][i] as string;
        const pop = new Mesh(ball(0.3, 22), toyMaterial(hex));
        pop.scale.set(1, 1, 0.42);
        pop.position.set(x, h + 0.28, 0);
        const swirl = new Mesh(swirlGeometry(), toyMaterial(PALETTE.white));
        swirl.position.set(x, h + 0.28, 0);
        g.add(s, pop, swirl);
        for (const side of [-1, 1]) {
          const bow = new Mesh(ball(0.085, 10), toyMaterial(hex));
          bow.scale.set(1.25, 0.8, 0.6);
          bow.position.set(x + side * 0.09, h - 0.04, 0.05);
          bow.rotation.z = side * 0.35;
          g.add(bow);
        }
      });
      return { group: g };
    }
    case 'seesaw': {
      const base = new Mesh(new ConeGeometry(0.22, 0.4, 4), toyMaterial(pick(4)));
      base.position.y = 0.2;
      const beam = new G();
      const plank = new Mesh(roundedBox(1.6, 0.08, 0.26, 0.03), toyMaterial(pick(1), { finish: 'satin' }));
      const seats = [-0.7, 0.7].map((x, i) => {
        const seat = new Mesh(roundedBox(0.26, 0.12, 0.3, 0.05), toyMaterial(pick(i ? 0 : 3)));
        seat.position.set(x, 0.08, 0);
        return seat;
      });
      beam.add(plank, ...seats);
      beam.position.y = 0.44;
      g.add(base, beam);
      return { group: g, update: (t) => beam.rotation.set(0, 0, Math.sin(t * 1.1) * 0.2) };
    }
    case 'bubbler': {
      const box = new Mesh(roundedBox(0.5, 0.45, 0.5, 0.1), toyMaterial(pick(3), { finish: 'satin' }));
      box.position.y = 0.23;
      const ringM = new Mesh(new TorusGeometry(0.14, 0.03, 6, 16), toyMaterial(PALETTE.white));
      ringM.position.set(0, 0.58, 0);
      const bubbles = [0, 1, 2, 3].map((i) => {
        const b = new Mesh(ball(0.09 + (i % 2) * 0.04, 12), toyMaterial('#e6f7ff', { rimStrength: 1 }));
        g.add(b);
        return b;
      });
      g.add(box, ringM);
      return {
        group: g,
        update: (t) => {
          bubbles.forEach((b, i) => {
            const k = (t * 0.35 + i / bubbles.length) % 1;
            b.position.set(Math.sin(k * 6 + i) * 0.25, 0.65 + k * 1.6, Math.cos(k * 5 + i) * 0.15);
            b.scale.setScalar(0.6 + k * 0.7);
          });
        },
      };
    }
    case 'flowerArch': {
      const arch = new Mesh(new TorusGeometry(0.75, 0.07, 8, 24, Math.PI), toyMaterial('#9fe3c4'));
      arch.position.y = 0.05;
      g.add(arch);
      for (let i = 0; i <= 6; i++) {
        const a = (i / 6) * Math.PI;
        const f = new Mesh(ball(0.12, 10), toyMaterial(pick(i), { rimStrength: 0.5 }));
        f.position.set(Math.cos(a) * 0.75, 0.05 + Math.sin(a) * 0.75, 0.05);
        g.add(f);
      }
      return { group: g };
    }
    case 'drum': {
      const body = new Mesh(
        new CylinderGeometry(0.34, 0.34, 0.4, 20),
        toyMaterial(pick(0), { finish: 'satin' }),
      );
      body.position.y = 0.2;
      body.castShadow = true;
      const skin = new Mesh(disc(0.33, 0.03, 20), toyMaterial('#fff6e8', { finish: 'matte' }));
      skin.position.y = 0.42;
      const band = new Mesh(new TorusGeometry(0.34, 0.03, 6, 24), toyMaterial(pick(1)));
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.4;
      const sticks = new G();
      [-0.12, 0.12].forEach((x) => {
        const st = new Mesh(capsule(0.025, 0.4), toyMaterial('#f3d2a8'));
        st.position.set(x, 0.18, 0);
        st.rotation.z = x < 0 ? 0.5 : -0.5;
        const tip = new Mesh(ball(0.05, 8), toyMaterial(pick(3)));
        tip.position.set(x * 2.2, 0.36, 0);
        sticks.add(st, tip);
      });
      sticks.position.y = 0.45;
      g.add(body, skin, band, sticks);
      return {
        group: g,
        update: (t) => sticks.position.set(0, 0.47 + Math.abs(Math.sin(t * 2.2)) * 0.12, 0),
      };
    }
    case 'slide': {
      const tower = new Mesh(roundedBox(0.5, 1.0, 0.5, 0.08), toyMaterial(pick(4), { finish: 'satin' }));
      tower.position.set(-0.45, 0.5, 0);
      tower.castShadow = true;
      const roof = new Mesh(new ConeGeometry(0.42, 0.4, 4), toyMaterial(pick(0)));
      roof.position.set(-0.45, 1.2, 0);
      roof.rotation.y = Math.PI / 4;
      const chute = new Mesh(roundedBox(1.2, 0.06, 0.36, 0.03), toyMaterial(pick(1), { finish: 'satin' }));
      chute.position.set(0.3, 0.55, 0);
      chute.rotation.z = -0.7;
      g.add(tower, roof, chute);
      return { group: g };
    }
    case 'starLamp': {
      const s = stick(1.2, '#c7b3ff');
      const star = new G();
      for (let i = 0; i < 5; i++) {
        const ray = new Mesh(new ConeGeometry(0.08, 0.26, 4), toyMaterial(PALETTE.sun, { rimStrength: 1 }));
        ray.position.set(Math.sin((i / 5) * Math.PI * 2) * 0.13, Math.cos((i / 5) * Math.PI * 2) * 0.13, 0);
        ray.rotation.z = -(i / 5) * Math.PI * 2;
        star.add(ray);
      }
      star.add(new Mesh(ball(0.1, 10), toyMaterial(PALETTE.sun, { rimStrength: 1 })));
      star.position.y = 1.45;
      g.add(s, star);
      return { group: g, update: (t) => star.rotation.set(0, t * 0.8, 0) };
    }
    case 'carousel': {
      const floor = new Mesh(disc(0.85, 0.14, 28), toyMaterial('#fff1f7', { finish: 'satin' }));
      floor.position.y = 0.08;
      const spin = new G();
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const pole = new Mesh(new CylinderGeometry(0.025, 0.025, 1.0, 6), toyMaterial(PALETTE.sun));
        pole.position.set(Math.cos(a) * 0.6, 0.65, Math.sin(a) * 0.6);
        const pony = new Mesh(roundedBox(0.3, 0.2, 0.14, 0.06), toyMaterial(pick(i), { finish: 'satin' }));
        pony.position.set(Math.cos(a) * 0.6, 0.55 + (i % 2) * 0.12, Math.sin(a) * 0.6);
        pony.rotation.y = -a;
        spin.add(pole, pony);
      }
      const roof = new Mesh(new ConeGeometry(0.95, 0.5, 16), toyMaterial('#ff8fb8'));
      roof.position.y = 1.4;
      const top = new Mesh(ball(0.1, 10), toyMaterial(PALETTE.sun, { rimStrength: 0.8 }));
      top.position.y = 1.72;
      spin.add(roof, top);
      g.add(floor, spin);
      return { group: g, update: (t) => spin.rotation.set(0, t * 0.5, 0) };
    }
    case 'skyBalloon': {
      const balloon = new G();
      const env = new Mesh(ball(0.55, 20), toyMaterial(pick(0), { rimStrength: 0.5 }));
      env.scale.y = 1.15;
      const stripe = new Mesh(new TorusGeometry(0.55, 0.06, 6, 28), toyMaterial(pick(1)));
      stripe.rotation.x = Math.PI / 2;
      const basket = new Mesh(roundedBox(0.3, 0.22, 0.3, 0.05), toyMaterial('#f3d2a8', { finish: 'matte' }));
      basket.position.y = -0.95;
      balloon.add(env, stripe, basket);
      balloon.position.y = 4.2;
      g.add(balloon);
      return {
        group: g,
        update: (t) => balloon.position.set(Math.sin(t * 0.2) * 0.6, 4.2 + Math.sin(t * 0.7) * 0.25, 0),
      };
    }
    case 'ferris': {
      const legs = [-0.4, 0.4].map((x) => {
        const leg = new Mesh(capsule(0.05, 1.5), toyMaterial('#c7b3ff', { finish: 'satin' }));
        leg.position.set(x, 0.75, 0);
        leg.rotation.z = x < 0 ? -0.25 : 0.25;
        return leg;
      });
      const wheel = new G();
      wheel.add(new Mesh(new TorusGeometry(0.9, 0.05, 6, 32), toyMaterial(PALETTE.white)));
      const cars: Mesh[] = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const spoke = new Mesh(new CylinderGeometry(0.02, 0.02, 0.9, 4), toyMaterial(PALETTE.white));
        spoke.position.set(Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0);
        spoke.rotation.z = a - Math.PI / 2;
        const car = new Mesh(roundedBox(0.22, 0.2, 0.2, 0.06), toyMaterial(pick(i), { finish: 'satin' }));
        cars.push(car);
        wheel.add(spoke, car);
      }
      wheel.position.y = 1.6;
      g.add(...legs, wheel);
      return {
        group: g,
        update: (t) => {
          const r = t * 0.25;
          wheel.rotation.z = r;
          // the cars hang level as the wheel turns
          cars.forEach((c, i) => {
            const a = (i / 6) * Math.PI * 2 + 0;
            c.position.set(Math.cos(a) * 0.9, Math.sin(a) * 0.9 - 0.08, 0);
            c.rotation.z = -r;
          });
        },
      };
    }
    default:
      return { group: g };
  }
}
