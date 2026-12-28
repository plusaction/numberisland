/**
 * The cloud city's and the coral village's own decorations (v4.0): ten each, opened by the gems the child has
 * earned. Procedural, baked to one or two draws each; some with a slow idle motion.
 */
import { ConeGeometry, CylinderGeometry, Group, SphereGeometry, TorusGeometry } from 'three/webgpu';
import type { DecorId } from '../../../domain/meta';
import { ball, capsule, disc, ring, roundedBox, starGeo } from '../../../engine/geo/shapes';
import { PALETTE } from '../../../engine/palette';
import { toyMaterial, woodMaterial } from '../../../engine/tsl/materials';
import type { Decor } from '../lands/land';
import { glow, HALF, type Mat, matte, put, satin, tint } from './parts';

const wood = (hex: string) => woodMaterial(hex) as Mat;
const dome = (r: number) => new SphereGeometry(r, 28, 14, 0, Math.PI * 2, 0, HALF);

/** Two shiny eyes looking to +z. */
function eyes(g: Group, x: number, y: number, z: number, r = 0.06): void {
  for (const s of [-1, 1]) {
    put(g, ball(r, 14), satin('#ffffff'), [s * x, y, z]);
    put(g, ball(r * 0.6, 10), satin(PALETTE.ink), [s * x, y, z + r * 0.62]);
  }
}

export function farThing(id: DecorId, g: Group): Decor | null {
  switch (id) {
    // ── the cloud city ──
    case 'lampPosts': {
      put(g, disc(0.2, 0.1, 20), matte('#8a94b8'), [0, 0.05, 0]);
      put(g, capsule(0.045, 1.3), satin('#6f7bb0'), [0, 0.75, 0]);
      put(g, capsule(0.03, 0.62), satin('#6f7bb0'), [0, 1.38, 0], [0, 0, HALF]);
      for (const x of [-0.36, 0.36]) {
        put(g, new ConeGeometry(0.15, 0.14, 16), satin('#6f7bb0'), [x, 1.36, 0]);
        put(g, ball(0.13, 18), glow('#ffe08a'), [x, 1.22, 0]);
      }
      put(g, starGeo(0.13, 0.05), glow('#ffd84d'), [0, 1.56, 0]);
      return { group: g };
    }
    case 'flowerBus': {
      put(g, roundedBox(1.15, 0.5, 0.56, 0.12), satin('#ffd257'), [0, 0.42, 0]);
      put(g, roundedBox(1.0, 0.36, 0.5, 0.12), satin('#fff4e0'), [0, 0.76, 0]);
      for (const x of [-0.3, 0, 0.3])
        put(g, roundedBox(0.23, 0.2, 0.53, 0.04), glow('#8fd8f4'), [x, 0.78, 0]);
      for (const x of [-0.33, 0.33])
        put(g, new CylinderGeometry(0.15, 0.15, 0.6, 20), matte('#4c5876'), [x, 0.16, 0], [HALF, 0, 0]);
      for (const x of [-0.33, 0.33])
        put(g, new CylinderGeometry(0.07, 0.07, 0.62, 14), satin('#ffffff'), [x, 0.16, 0], [HALF, 0, 0]);
      for (let i = 0; i < 7; i++) {
        const x = -0.42 + i * 0.14;
        const z = i % 2 ? 0.1 : -0.08;
        put(g, ball(0.1, 12), matte('#6cc777'), [x, 0.95, z]);
        put(g, ball(0.075, 12), satin(tint(i)), [x, 1.06, z]);
      }
      put(g, ball(0.06, 12), glow('#fff2a8'), [0.57, 0.42, 0.17]);
      put(g, ball(0.06, 12), glow('#fff2a8'), [0.57, 0.42, -0.17]);
      return { group: g };
    }
    case 'iceStand': {
      put(g, roundedBox(0.95, 0.5, 0.5, 0.08), satin('#ffb3c6'), [0, 0.27, 0]);
      put(g, roundedBox(1.05, 0.08, 0.6, 0.03), satin('#ffffff'), [0, 0.55, 0]);
      for (const x of [-0.46, 0.46]) put(g, capsule(0.028, 0.8), satin('#ffffff'), [x, 0.95, 0]);
      for (let i = 0; i < 5; i++)
        put(
          g,
          roundedBox(0.23, 0.07, 0.74, 0.03),
          satin(i % 2 ? '#ffffff' : '#ff8fb0'),
          [-0.44 + i * 0.22, 1.42, 0.04],
          [0.24, 0, 0],
        );
      ['#ff9fb8', '#fff2cf', '#a8745a'].forEach((c, i) => {
        const x = -0.3 + i * 0.3;
        put(g, new ConeGeometry(0.08, 0.22, 14), matte('#e0a45c'), [x, 0.7, 0.12], [Math.PI, 0, 0]);
        put(g, ball(0.11, 16), satin(c), [x, 0.86, 0.12]);
      });
      // the big sign cone
      put(g, new ConeGeometry(0.17, 0.42, 16), matte('#e0a45c'), [0, 1.66, 0], [Math.PI, 0, 0]);
      put(g, ball(0.2, 20), satin('#ff9fb8'), [0, 1.92, 0]);
      put(g, ball(0.15, 18), satin('#fff2cf'), [0, 2.12, 0]);
      put(g, ball(0.05, 12), satin('#e2483d'), [0, 2.28, 0]);
      return { group: g };
    }
    case 'robot': {
      for (const x of [-0.13, 0.13]) put(g, roundedBox(0.17, 0.2, 0.24, 0.05), satin('#6f86c9'), [x, 0.1, 0]);
      put(g, roundedBox(0.52, 0.46, 0.36, 0.1), satin('#8fc8f0'), [0, 0.43, 0]);
      for (let i = 0; i < 3; i++) put(g, ball(0.045, 12), glow(tint(i)), [-0.12 + i * 0.12, 0.42, 0.18]);
      const head = new Group();
      head.position.set(0, 0.86, 0);
      put(head, roundedBox(0.44, 0.34, 0.34, 0.1), satin('#e8f0fb'), [0, 0, 0]);
      eyes(head, 0.1, 0.03, 0.15, 0.065);
      put(head, roundedBox(0.16, 0.03, 0.03, 0.01), satin('#e2695a'), [0, -0.09, 0.175]);
      put(head, capsule(0.018, 0.14), satin('#6f86c9'), [0, 0.24, 0]);
      put(head, ball(0.06, 14), glow('#ff7f9f'), [0, 0.36, 0]);
      g.add(head);
      const arm = new Group();
      arm.position.set(0.3, 0.56, 0);
      put(arm, capsule(0.055, 0.24), satin('#6f86c9'), [0.1, 0.14, 0], [0, 0, -0.6]);
      put(arm, ball(0.085, 14), satin('#ffd257'), [0.2, 0.3, 0]);
      g.add(arm);
      put(g, capsule(0.055, 0.24), satin('#6f86c9'), [-0.33, 0.42, 0], [0, 0, -0.25]);
      put(g, ball(0.085, 14), satin('#ffd257'), [-0.37, 0.26, 0]);
      return {
        group: g,
        update: (t) => {
          head.rotation.y = Math.sin(t * 0.8) * 0.4;
          arm.rotation.z = Math.sin(t * 3) * 0.25;
        },
      };
    }
    case 'pinwheel': {
      put(g, disc(0.2, 0.1, 20), matte('#c8a884'), [0, 0.05, 0]);
      put(g, capsule(0.04, 1.2), wood('#c98a5c'), [0, 0.7, 0]);
      const wheel = new Group();
      wheel.position.set(0, 1.3, 0.09);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        put(
          wheel,
          new ConeGeometry(0.15, 0.4, 4),
          satin(tint(i)),
          [Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0],
          [0.25, 0, a + HALF],
          [1, 1, 0.25],
        );
      }
      put(wheel, ball(0.075, 14), glow('#fff2a8'), [0, 0, 0.05]);
      g.add(wheel);
      return { group: g, update: (t) => (wheel.rotation.z = -t * 1.1) };
    }
    case 'cloudSofa': {
      const puff = matte('#fbfdff');
      const lilac = matte('#dfe4fb');
      put(g, ball(0.5, 24), lilac, [0, 0.2, 0], [0, 0, 0], [1.1, 0.42, 0.72]);
      [-0.42, -0.15, 0.15, 0.42].forEach((x, i) => {
        put(g, ball(i % 3 ? 0.27 : 0.22, 20), puff, [x, i % 3 ? 0.56 : 0.46, -0.2]);
      });
      for (const x of [-0.5, 0.5]) put(g, ball(0.19, 18), puff, [x, 0.36, 0.1]);
      put(g, roundedBox(0.72, 0.12, 0.44, 0.06), satin('#ffb8d0'), [0, 0.42, 0.08]);
      put(g, starGeo(0.12, 0.06), glow('#ffd84d'), [0.2, 0.56, 0.06], [-0.4, 0, 0.3]);
      return { group: g };
    }
    case 'gumball': {
      put(g, new CylinderGeometry(0.22, 0.32, 0.5, 24), satin('#e2584f'), [0, 0.25, 0]);
      put(g, disc(0.3, 0.07, 24), satin('#ffd257'), [0, 0.52, 0]);
      for (let i = 0; i < 26; i++) {
        const a = i * 2.4;
        const y = 1 - (i / 25) * 2;
        const r = Math.sqrt(1 - y * y) * 0.3;
        put(g, ball(0.095, 12), glow(tint(i)), [Math.cos(a) * r, 0.88 + y * 0.29, Math.sin(a) * r]);
      }
      put(g, dome(0.2), satin('#e2584f'), [0, 1.18, 0]);
      put(g, ball(0.06, 12), satin('#ffd257'), [0, 1.4, 0]);
      put(g, disc(0.1, 0.06, 18), satin('#ffd257'), [0, 0.32, 0.27], [HALF, 0, 0]);
      put(g, capsule(0.02, 0.1), satin('#ffffff'), [0, 0.32, 0.31], [0, 0, 0.7]);
      return { group: g };
    }
    case 'plane': {
      const plane = new Group();
      plane.position.y = 0.62;
      put(plane, capsule(0.2, 0.62), satin('#ff8a6b'), [0, 0, 0], [0, 0, HALF]);
      put(plane, roundedBox(0.3, 0.05, 1.3, 0.02), satin('#fff4e0'), [0.06, 0.03, 0]);
      put(plane, roundedBox(0.18, 0.04, 0.5, 0.02), satin('#fff4e0'), [-0.46, 0.06, 0]);
      put(plane, roundedBox(0.2, 0.26, 0.05, 0.02), satin('#ffd257'), [-0.47, 0.2, 0]);
      put(plane, ball(0.15, 18), glow('#8fd8f4'), [0.12, 0.17, 0], [0, 0, 0], [1.2, 0.8, 0.8]);
      const prop = new Group();
      prop.position.x = 0.56;
      put(prop, roundedBox(0.03, 0.56, 0.08, 0.012), satin('#6f7bb0'), [0, 0, 0]);
      put(prop, ball(0.055, 12), satin('#ffd257'), [0.02, 0, 0]);
      plane.add(prop);
      g.add(plane);
      put(g, capsule(0.035, 0.36), satin('#8a94b8'), [0, 0.24, 0]);
      put(g, disc(0.32, 0.08, 24), matte('#b9c3e6'), [0, 0.04, 0]);
      return {
        group: g,
        update: (t) => {
          prop.rotation.x = t * 6;
          plane.position.y = 0.62 + Math.sin(t * 1.4) * 0.05;
          plane.rotation.z = Math.sin(t * 0.9) * 0.08;
        },
      };
    }
    case 'miniRocket': {
      put(g, disc(0.46, 0.1, 28), matte('#8a94b8'), [0, 0.05, 0]);
      put(g, capsule(0.21, 0.56), satin('#fbfdff'), [0, 0.74, 0]);
      put(g, new ConeGeometry(0.2, 0.34, 22), satin('#ff7f9f'), [0, 1.3, 0]);
      put(g, ring(0.1, 0.03), satin('#ffd257'), [0, 0.86, 0.2]);
      put(g, disc(0.095, 0.04, 20), glow('#7fd0f2'), [0, 0.86, 0.2], [HALF, 0, 0]);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + HALF;
        put(
          g,
          roundedBox(0.24, 0.34, 0.05, 0.02),
          satin('#ff7f9f'),
          [Math.cos(a) * 0.26, 0.36, Math.sin(a) * 0.26],
          [0, -a, 0.3],
        );
      }
      for (const [x, z] of [
        [0.28, 0.2],
        [-0.3, 0.16],
        [0.02, 0.34],
      ] as const)
        put(g, ball(0.13, 16), matte('#ffffff'), [x, 0.15, z]);
      return { group: g };
    }
    case 'starBench': {
      put(g, starGeo(0.52, 0.14), glow('#ffd84d'), [0, 0.42, 0], [-HALF, 0, 0]);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        put(g, capsule(0.05, 0.28), wood('#c98a5c'), [Math.cos(a) * 0.22, 0.2, Math.sin(a) * 0.22]);
      }
      put(g, starGeo(0.3, 0.12), glow('#ffe9a0'), [0, 0.82, -0.32]);
      put(g, capsule(0.04, 0.36), wood('#c98a5c'), [0, 0.52, -0.36]);
      eyes(g, 0.08, 0.84, -0.2, 0.035);
      return { group: g };
    }
    // ── the coral village ──
    case 'coralArch': {
      put(g, new TorusGeometry(0.55, 0.11, 14, 32, Math.PI), satin('#ff8f86'), [0, 0.42, 0]);
      for (const x of [-0.55, 0.55]) {
        put(g, capsule(0.12, 0.34), satin('#ff8f86'), [x, 0.26, 0]);
        put(g, ball(0.17, 16), matte('#e8d2a4'), [x, 0.07, 0.04], [0, 0, 0], [1.3, 0.6, 1.1]);
      }
      for (let i = 0; i < 7; i++) {
        const a = ((i + 0.5) / 7) * Math.PI;
        const r = 0.7 + (i % 2) * 0.05;
        const at = [Math.cos(a) * r, 0.42 + Math.sin(a) * r, 0] as const;
        put(g, capsule(0.045, 0.16), satin('#ffb0a2'), at, [0, 0, a - HALF]);
        put(g, ball(0.065, 12), glow(tint(i)), [
          Math.cos(a) * (r + 0.13),
          0.42 + Math.sin(a) * (r + 0.13),
          0,
        ]);
      }
      return { group: g };
    }
    case 'treasure': {
      put(g, roundedBox(0.7, 0.34, 0.46, 0.06), wood('#a8683c'), [0, 0.2, 0]);
      const lid = new CylinderGeometry(0.23, 0.23, 0.7, 24, 1, false, 0, Math.PI);
      put(g, lid, wood('#b97846'), [0, 0.56, -0.24], [0.5, 0, HALF]);
      for (const x of [-0.24, 0.24])
        put(g, roundedBox(0.07, 0.36, 0.48, 0.02), satin('#ffd257'), [x, 0.2, 0]);
      put(g, roundedBox(0.13, 0.14, 0.05, 0.02), satin('#ffd257'), [0, 0.3, 0.24]);
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4;
        const r = 0.05 + (i / 9) * 0.2;
        put(g, ball(0.085, 12), glow(i % 3 ? '#ffd84d' : tint(i)), [
          Math.cos(a) * r * 1.2,
          0.42 + (1 - i / 9) * 0.1,
          Math.sin(a) * r * 0.7,
        ]);
      }
      return { group: g };
    }
    case 'seahorse': {
      put(g, ball(0.24, 18), matte('#e8d2a4'), [0, 0.03, 0], [0, 0, 0], [1.2, 0.4, 1]);
      const body = new Group();
      const c = satin('#ffb45c');
      const arc: [number, number, number][] = [
        [0.02, 0.2, 0.08],
        [-0.07, 0.3, 0.1],
        [-0.1, 0.43, 0.13],
        [-0.06, 0.58, 0.17],
        [0.0, 0.76, 0.18],
        [0.02, 0.94, 0.14],
      ];
      for (const [x, y, r] of arc) put(body, ball(r, 16), c, [x, y, 0]);
      put(body, new TorusGeometry(0.09, 0.05, 12, 20, 4.2), c, [0.06, 0.17, 0], [0, 0, 2.4]);
      put(body, ball(0.17, 20), c, [0.07, 1.1, 0]);
      put(body, capsule(0.05, 0.16), c, [0.27, 1.05, 0], [0, 0, HALF + 0.15]);
      for (let i = 0; i < 5; i++)
        put(
          body,
          new ConeGeometry(0.05, 0.13, 10),
          satin('#ff7f9f'),
          [-0.09 - (i % 2) * 0.03, 1.2 - i * 0.13, 0],
          [0, 0, 1.1],
        );
      put(body, ball(0.12, 16), satin('#ffe0a8'), [0.1, 0.72, 0], [0, 0, 0], [1, 1.3, 1]);
      for (const z of [-0.13, 0.13]) {
        put(body, ball(0.05, 12), satin('#ffffff'), [0.13, 1.14, z]);
        put(body, ball(0.03, 10), satin(PALETTE.ink), [0.16, 1.14, z * 1.2]);
      }
      body.rotation.y = -0.7;
      g.add(body);
      return { group: g, update: (t) => (body.rotation.z = Math.sin(t * 1.3) * 0.07) };
    }
    case 'crab': {
      put(g, ball(0.34, 24), satin('#ff7a5e'), [0, 0.34, 0], [0, 0, 0], [1.25, 0.72, 0.9]);
      for (const s of [-1, 1]) {
        put(g, capsule(0.028, 0.12), satin('#ff7a5e'), [s * 0.12, 0.62, 0.12]);
        put(g, ball(0.075, 14), satin('#ffffff'), [s * 0.12, 0.72, 0.13]);
        put(g, ball(0.042, 12), satin(PALETTE.ink), [s * 0.12, 0.73, 0.185]);
        for (let i = 0; i < 3; i++)
          put(g, capsule(0.035, 0.18), satin('#e8604a'), [s * 0.42, 0.16, -0.14 + i * 0.13], [0, 0, s * 0.7]);
      }
      put(
        g,
        new TorusGeometry(0.07, 0.016, 8, 16, Math.PI),
        satin('#8c2f2a'),
        [0, 0.34, 0.31],
        [0, 0, Math.PI],
      );
      const claws = [-1, 1].map((s) => {
        const claw = new Group();
        claw.position.set(s * 0.42, 0.42, 0.14);
        put(claw, capsule(0.045, 0.16), satin('#ff7a5e'), [s * 0.08, 0.08, 0], [0, 0, -s * 0.8]);
        put(claw, ball(0.13, 18), satin('#ff7a5e'), [s * 0.17, 0.23, 0], [0, 0, 0], [1, 0.8, 0.7]);
        for (const k of [-1, 1])
          put(
            claw,
            new ConeGeometry(0.055, 0.17, 12),
            satin('#ff9a80'),
            [s * 0.17 + k * 0.07, 0.37, 0],
            [0, 0, -k * 0.2],
          );
        g.add(claw);
        return claw;
      });
      return {
        group: g,
        update: (t) => {
          claws.forEach((c, i) => {
            c.rotation.z = Math.sin(t * 2.2 + i * Math.PI) * 0.22;
          });
        },
      };
    }
    case 'turtle': {
      put(g, dome(0.46), satin('#5fbf7a'), [0, 0.2, 0], [0, 0, 0], [1, 0.82, 1.1]);
      put(g, disc(0.49, 0.1, 30), satin('#ffe0a0'), [0, 0.19, 0], [0, 0, 0], [1, 1, 1.1]);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        put(
          g,
          ball(0.12, 14),
          satin('#8fdc9a'),
          [Math.cos(a) * 0.3, 0.42, Math.sin(a) * 0.33],
          [0, 0, 0],
          [1, 0.55, 1],
        );
      }
      put(g, ball(0.14, 16), satin('#8fdc9a'), [0, 0.55, 0], [0, 0, 0], [1, 0.45, 1]);
      for (const [x, z] of [
        [-0.42, 0.3],
        [0.42, 0.3],
        [-0.38, -0.34],
        [0.38, -0.34],
      ] as const)
        put(g, ball(0.15, 14), satin('#a5dd8b'), [x, 0.1, z], [0, 0, 0], [1.2, 0.5, 0.9]);
      const head = new Group();
      head.position.set(0, 0.32, 0.5);
      put(head, ball(0.2, 20), satin('#a5dd8b'), [0, 0.06, 0.1]);
      eyes(head, 0.09, 0.12, 0.25, 0.045);
      g.add(head);
      return {
        group: g,
        update: (t) => {
          head.position.z = 0.5 + Math.sin(t * 1.1) * 0.06;
          head.rotation.y = Math.sin(t * 0.7) * 0.25;
        },
      };
    }
    case 'jellyLamp': {
      put(g, ball(0.24, 16), matte('#e8d2a4'), [0, 0.03, 0], [0, 0, 0], [1.2, 0.4, 1.1]);
      put(g, capsule(0.03, 0.9), satin('#ff9f94'), [0, 0.5, 0]);
      const jelly = new Group();
      jelly.position.y = 1.15;
      put(jelly, dome(0.32), toyMaterial('#c9b4ff', { rimStrength: 1 }), [0, 0, 0]);
      put(jelly, disc(0.31, 0.05, 26), glow('#eadfff'), [0, 0, 0]);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        put(jelly, capsule(0.028, 0.24 + (i % 2) * 0.1), glow('#ffb6d9'), [
          Math.cos(a) * 0.2,
          -0.17 - (i % 2) * 0.05,
          Math.sin(a) * 0.2,
        ]);
      }
      eyes(jelly, 0.1, 0.12, 0.27, 0.04);
      g.add(jelly);
      return {
        group: g,
        update: (t) => {
          jelly.position.y = 1.15 + Math.sin(t * 1.6) * 0.06;
          jelly.scale.set(
            1 - Math.sin(t * 1.6) * 0.05,
            1 + Math.sin(t * 1.6) * 0.06,
            1 - Math.sin(t * 1.6) * 0.05,
          );
        },
      };
    }
    case 'whaleFountain': {
      put(g, disc(0.66, 0.1, 36), matte('#ffd9c2'), [0, 0.05, 0]);
      put(g, disc(0.57, 0.06, 36), glow('#6fd0ee'), [0, 0.09, 0]);
      put(g, ball(0.38, 26), satin('#5c9fe0'), [0, 0.32, 0], [0, 0, 0], [0.95, 0.8, 1.15]);
      put(g, ball(0.34, 22), satin('#e6f4ff'), [0, 0.24, 0.06], [0, 0, 0], [0.95, 0.66, 1.15]);
      eyes(g, 0.2, 0.36, 0.34, 0.05);
      put(g, capsule(0.09, 0.16), satin('#5c9fe0'), [0, 0.44, -0.42], [-0.7, 0, 0]);
      for (const s of [-1, 1])
        put(
          g,
          ball(0.14, 14),
          satin('#5c9fe0'),
          [s * 0.13, 0.62, -0.5],
          [0, s * 0.5, s * 0.5],
          [1.3, 0.35, 0.8],
        );
      const jet = new Group();
      jet.position.y = 0.6;
      put(jet, capsule(0.045, 0.32), glow('#dff6ff'), [0, 0.18, 0]);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        put(jet, ball(0.06, 10), glow('#dff6ff'), [
          Math.cos(a) * 0.19,
          0.38 - (i % 2) * 0.1,
          Math.sin(a) * 0.19,
        ]);
      }
      put(jet, ball(0.1, 12), glow('#ffffff'), [0, 0.42, 0]);
      g.add(jet);
      return { group: g, update: (t) => jet.scale.set(1, 0.9 + Math.sin(t * 3) * 0.16, 1) };
    }
    case 'bubbleMachine': {
      put(g, new CylinderGeometry(0.28, 0.34, 0.42, 24), satin('#7f8fe0'), [0, 0.21, 0]);
      put(g, disc(0.36, 0.06, 26), satin('#ffd257'), [0, 0.44, 0]);
      put(g, new CylinderGeometry(0.24, 0.1, 0.26, 22), satin('#ff9f94'), [0, 0.6, 0]);
      for (let i = 0; i < 3; i++) put(g, ball(0.05, 12), glow(tint(i * 2)), [-0.13 + i * 0.13, 0.24, 0.31]);
      const pops = [0, 1, 2, 3].map((i) => {
        const b = new Group();
        put(
          b,
          ball(0.09 + i * 0.022, 16),
          glow(['#d8f4ff', '#ffdff0', '#e8e0ff', '#dffbe6'][i] as string),
          [0, 0, 0],
        );
        g.add(b);
        return b;
      });
      return {
        group: g,
        update: (t) => {
          pops.forEach((b, i) => {
            const k = (t * 0.28 + i / 4) % 1;
            b.position.set(
              Math.sin(t * 1.2 + i * 2) * 0.16 * k * 2,
              0.76 + k * 0.95,
              Math.cos(t + i) * 0.1 * k,
            );
            b.scale.setScalar(Math.min(1, k * 4) * Math.min(1, (1 - k) * 5) + 0.01);
          });
        },
      };
    }
    case 'littleBoat': {
      put(g, ball(0.5, 20), matte('#f0dcb0'), [0, 0, 0], [0, 0, 0], [1.25, 0.22, 0.8]);
      const boat = new Group();
      boat.position.y = 0.32;
      const hull = new SphereGeometry(0.46, 26, 12, 0, Math.PI * 2, HALF, HALF);
      put(boat, hull, satin('#ff7a5e'), [0, 0.1, 0], [0, 0, 0], [1.2, 0.62, 0.66]);
      put(boat, disc(0.46, 0.05, 28), wood('#d9a066'), [0, 0.1, 0], [0, 0, 0], [1.22, 1, 0.68]);
      put(boat, capsule(0.028, 0.9), wood('#a86f45'), [0, 0.6, 0]);
      put(boat, new ConeGeometry(0.34, 0.72, 3), satin('#fff4e0'), [0.17, 0.62, 0], [0, 0, 0], [1, 1, 0.12]);
      put(boat, new ConeGeometry(0.22, 0.5, 3), satin('#8fd8f4'), [-0.15, 0.52, 0], [0, 0, 0], [1, 1, 0.12]);
      put(
        boat,
        new ConeGeometry(0.07, 0.18, 4),
        satin('#ffd257'),
        [0.08, 1.1, 0],
        [0, 0, -HALF],
        [1, 1, 0.3],
      );
      g.add(boat);
      return { group: g, update: (t) => (boat.rotation.z = Math.sin(t * 1.2) * 0.07) };
    }
    case 'pearlFountain': {
      put(g, disc(0.56, 0.14, 34), satin('#ffc9c0'), [0, 0.07, 0]);
      put(g, disc(0.47, 0.06, 34), glow('#7fd8ee'), [0, 0.13, 0]);
      put(g, new CylinderGeometry(0.08, 0.14, 0.42, 18), satin('#fff1ea'), [0, 0.33, 0]);
      put(g, new CylinderGeometry(0.34, 0.12, 0.14, 26), satin('#ffc9c0'), [0, 0.58, 0]);
      put(g, disc(0.3, 0.04, 26), glow('#7fd8ee'), [0, 0.65, 0]);
      put(g, ball(0.17, 22), glow('#fff6fb'), [0, 0.82, 0]);
      const drops = new Group();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        put(drops, ball(0.05, 10), glow('#dff6ff'), [
          Math.cos(a) * 0.38,
          0.5 - (i % 2) * 0.14,
          Math.sin(a) * 0.38,
        ]);
      }
      g.add(drops);
      return { group: g, update: (t) => (drops.rotation.y = t * 0.5) };
    }
    default:
      return null;
  }
}
