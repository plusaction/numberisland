/**
 * What the friends' favours put on the islands (v4.0): twenty little toy places, five an island. Procedural, a
 * handful of meshes each (baked to one or two draws), a few with a slow idle motion.
 */
import {
  ConeGeometry,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Mesh,
  SphereGeometry,
  TorusGeometry,
  Vector2,
} from 'three/webgpu';
import type { FavorId } from '../../../domain/favors';
import { ball, capsule, disc, ring, roundedBox, starGeo } from '../../../engine/geo/shapes';
import { PALETTE } from '../../../engine/palette';
import { toyMaterial, woodMaterial } from '../../../engine/tsl/materials';
import type { Decor } from '../lands/land';
import { glow, HALF, type Mat, matte, put, satin, tint, type V3 } from './parts';

/** A small duck: body, head, beak, tail. */
function duck(size: number, color: string): Group {
  const d = new Group();
  put(d, ball(0.2, 20), satin(color), [0, 0.12, 0], [0, 0, 0], [0.85, 0.7, 1.1]);
  put(d, ball(0.12, 18), satin(color), [0, 0.32, 0.14]);
  put(d, new ConeGeometry(0.05, 0.1, 10), satin('#ff9f3c'), [0, 0.3, 0.27], [HALF, 0, 0], [1.3, 1, 0.7]);
  put(d, new ConeGeometry(0.08, 0.16, 10), satin(color), [0, 0.2, -0.22], [-1.1, 0, 0]);
  for (const x of [-0.055, 0.055]) put(d, ball(0.02, 8), satin(PALETTE.ink), [x, 0.35, 0.235]);
  d.scale.setScalar(size);
  return d;
}

export function favorThing(id: FavorId): Decor {
  const g = new Group();
  switch (id) {
    case 'ducks': {
      put(g, disc(0.62, 0.08, 32), matte('#e9d8b4'), [0, 0.04, 0]);
      put(g, disc(0.52, 0.05, 32), glow('#6fd0ee'), [0, 0.085, 0]);
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9 + 0.3;
        put(
          g,
          ball(0.09, 10),
          matte(i % 2 ? '#cfd6e4' : '#b9c3d6'),
          [Math.cos(a) * 0.57, 0.09, Math.sin(a) * 0.57],
          [0, a, 0],
          [1.2, 0.7, 1],
        );
      }
      const swim = new Group();
      const family = [
        duck(1, '#fff6df'),
        duck(0.55, '#ffd84d'),
        duck(0.55, '#ffd84d'),
        duck(0.55, '#ffd84d'),
      ];
      family.forEach((d, i) => {
        const a = i ? -0.55 - i * 0.62 : 0;
        d.position.set(Math.cos(a) * 0.3, 0.1, Math.sin(a) * 0.3);
        d.rotation.y = -a + Math.PI;
        swim.add(d);
      });
      swim.rotation.y = 0.6;
      g.add(swim);
      return {
        group: g,
        update: (t) => {
          swim.rotation.y = 0.6 + t * 0.35;
          swim.position.y = Math.sin(t * 2) * 0.012;
        },
      };
    }
    case 'picnic': {
      put(g, disc(0.7, 0.04, 40), satin('#ff8f8f'), [0, 0.02, 0]);
      put(g, disc(0.6, 0.045, 40), satin('#fff4e4'), [0, 0.022, 0]);
      put(g, disc(0.5, 0.05, 40), satin('#ff8f8f'), [0, 0.024, 0]);
      put(g, disc(0.36, 0.07), woodMaterial('#c98a5c') as Mat, [0, 0.3, 0]);
      put(g, new CylinderGeometry(0.07, 0.14, 0.26, 14), woodMaterial('#a86f45') as Mat, [0, 0.15, 0]);
      put(g, disc(0.27, 0.05, 32), matte('#e8b46a'), [0, 0.36, 0]);
      put(g, disc(0.23, 0.05, 32), satin('#ffd45c'), [0, 0.375, 0]);
      for (let i = 0; i < 6; i++)
        put(g, disc(0.045, 0.03, 14), satin(i % 2 ? '#e2483d' : '#5fbf5a'), [
          Math.cos(i * 1.05) * 0.14,
          0.41,
          Math.sin(i * 1.05) * 0.14,
        ]);
      for (let i = 0; i < 3; i++) {
        const a = i * 2.1 + 0.5;
        put(
          g,
          roundedBox(0.3, 0.12, 0.3, 0.05),
          satin(tint(i + 3)),
          [Math.cos(a) * 0.54, 0.09, Math.sin(a) * 0.54],
          [0, -a, 0],
        );
      }
      return { group: g };
    }
    case 'trampoline': {
      const jelly = new Group();
      put(
        jelly,
        ball(0.5, 28),
        toyMaterial('#a8ebd8', { rimStrength: 0.8 }),
        [0, 0, 0],
        [0, 0, 0],
        [1, 0.36, 1],
      );
      put(jelly, starGeo(0.16, 0.05), glow('#fff6c8'), [0, 0.185, 0], [-HALF, 0, 0]);
      jelly.position.y = 0.3;
      put(g, ring(0.52, 0.09), satin('#ff8fab'), [0, 0.3, 0], [HALF, 0, 0]);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        put(g, capsule(0.05, 0.2), satin(i % 2 ? '#ffffff' : '#ffd166'), [
          Math.cos(a) * 0.52,
          0.15,
          Math.sin(a) * 0.52,
        ]);
      }
      g.add(jelly);
      return {
        group: g,
        update: (t) =>
          jelly.scale.set(
            1 - Math.sin(t * 2.4) * 0.03,
            1 + Math.sin(t * 2.4) * 0.16,
            1 - Math.sin(t * 2.4) * 0.03,
          ),
      };
    }
    case 'podium': {
      const cup = new Group();
      (
        [
          [0, 0.5, '#ffd15c'],
          [-0.42, 0.34, '#d5deea'],
          [0.42, 0.22, '#eab184'],
        ] as const
      ).forEach(([x, h, c]) => {
        put(g, roundedBox(0.42, h, 0.42, 0.05), satin(c), [x, h / 2, 0]);
        put(g, disc(0.12, 0.03, 24), satin('#ffffff'), [x, h * 0.55, 0.215], [HALF, 0, 0]);
        put(g, starGeo(0.075, 0.03), satin(c), [x, h * 0.55, 0.24]);
      });
      put(
        cup,
        new LatheGeometry(
          [
            [0.02, 0],
            [0.1, 0.02],
            [0.03, 0.08],
            [0.03, 0.14],
            [0.13, 0.22],
            [0.15, 0.36],
            [0.12, 0.36],
          ].map(([x, y]) => new Vector2(x, y)),
          24,
        ),
        toyMaterial('#ffc93c', { rimStrength: 0.6 }),
        [0, 0, 0],
      );
      for (const x of [-0.15, 0.15])
        put(cup, new TorusGeometry(0.055, 0.016, 8, 16), satin('#ffc93c'), [x, 0.27, 0]);
      cup.position.y = 0.52;
      g.add(cup);
      return { group: g, update: (t) => cup.rotation.set(0, t * 0.8, 0) };
    }
    case 'stage': {
      put(g, disc(0.74, 0.16, 40), woodMaterial('#d79a63') as Mat, [0, 0.08, 0]);
      put(g, ring(0.74, 0.035), satin('#ffd15c'), [0, 0.16, 0], [HALF, 0, 0]);
      for (const x of [-0.6, 0.6]) {
        put(g, capsule(0.045, 1.15), satin('#fff4e4'), [x, 0.72, -0.28]);
        for (let i = 0; i < 3; i++)
          put(
            g,
            capsule(0.075, 0.85),
            satin(i % 2 ? '#e0486a' : '#f2637f'),
            [x - Math.sign(x) * (0.06 + i * 0.1), 0.66, -0.3],
            [0, 0, 0],
            [1, 1, 0.7],
          );
      }
      put(g, roundedBox(1.36, 0.2, 0.16, 0.06), satin('#e0486a'), [0, 1.3, -0.28]);
      for (let i = 0; i < 5; i++) put(g, ball(0.05, 10), glow('#ffe27a'), [-0.52 + i * 0.26, 1.2, -0.18]);
      put(g, new CylinderGeometry(0.15, 0.13, 0.24, 20), satin(PALETTE.ink), [0, 0.28, 0.12]);
      put(g, disc(0.23, 0.025, 24), satin(PALETTE.ink), [0, 0.17, 0.12]);
      put(g, new CylinderGeometry(0.146, 0.14, 0.05, 20), satin('#ff7f9f'), [0, 0.21, 0.12]);
      const cards = new Group();
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        put(
          cards,
          roundedBox(0.16, 0.22, 0.02, 0.01),
          satin(tint(i * 2)),
          [Math.cos(a) * 0.26, Math.sin(i * 2) * 0.05, Math.sin(a) * 0.26],
          [0, -a + HALF, 0.15],
        );
      }
      cards.position.set(0, 0.72, 0.12);
      g.add(cards);
      return { group: g, update: (t) => cards.rotation.set(0, t * 0.9, 0) };
    }
    case 'signal': {
      put(g, disc(0.32, 0.12, 24), matte('#8f98ab'), [0, 0.06, 0]);
      for (let i = 0; i < 4; i++)
        put(g, new CylinderGeometry(0.06, 0.06, 0.3, 14), satin(i % 2 ? '#ff6f7d' : '#ffffff'), [
          0,
          0.27 + i * 0.3,
          0,
        ]);
      put(g, roundedBox(0.34, 0.62, 0.2, 0.08), satin(PALETTE.ink), [0, 1.55, 0]);
      const red = put(g, ball(0.11, 16), glow('#ff5c5c'), [0, 1.7, 0.1], [0, 0, 0], [1, 1, 0.5]);
      const green = put(g, ball(0.11, 16), glow('#55dd7c'), [0, 1.42, 0.1], [0, 0, 0], [1, 1, 0.5]);
      put(g, roundedBox(0.95, 0.12, 0.05, 0.03), satin('#ffd15c'), [0, 1.02, 0.07], [0, 0, 0.5]);
      put(g, roundedBox(0.95, 0.12, 0.05, 0.03), satin('#ffd15c'), [0, 1.02, 0.09], [0, 0, -0.5]);
      return {
        group: g,
        update: (t) => {
          const k = Math.sin(t * 2.2) * 0.5 + 0.5;
          red.scale.set(0.8 + k * 0.4, 0.8 + k * 0.4, 0.5);
          green.scale.set(1.2 - k * 0.4, 1.2 - k * 0.4, 0.5);
        },
      };
    }
    case 'leafUmbrella': {
      put(g, capsule(0.05, 1.25), satin('#6fbf5f'), [0, 0.66, 0], [0.06, 0, 0.08]);
      const leaf = new Group();
      const top = new Mesh(new SphereGeometry(0.72, 32, 10, 0.2, Math.PI * 1.9, 0, 0.95), satin('#6ed36a'));
      top.scale.y = 0.55;
      top.castShadow = true;
      leaf.add(top);
      for (let i = 0; i < 6; i++)
        put(
          leaf,
          capsule(0.014, 0.44),
          satin('#4fae55'),
          [Math.cos(i * 1.05) * 0.28, 0.31, Math.sin(i * 1.05) * 0.28],
          [Math.sin(i * 1.05) * 1.15, 0, -Math.cos(i * 1.05) * 1.15],
        );
      leaf.position.set(-0.05, 1.0, 0.04);
      put(g, disc(0.17, 0.2, 20), satin('#fff4e4'), [0.38, 0.1, 0.22]);
      put(g, ball(0.24, 20), satin('#ff8fab'), [0.38, 0.2, 0.22], [0, 0, 0], [1, 0.55, 1]);
      for (const [x, z] of [
        [0.3, 0.32],
        [0.46, 0.3],
        [0.4, 0.12],
      ] as const)
        put(g, ball(0.035, 8), satin('#ffffff'), [x, 0.31, z]);
      g.add(leaf);
      return {
        group: g,
        update: (t) => leaf.rotation.set(Math.sin(t * 1.1) * 0.05, 0, Math.cos(t * 0.9) * 0.05),
      };
    }
    case 'honeyJar': {
      put(
        g,
        new LatheGeometry(
          [
            [0, 0],
            [0.32, 0],
            [0.42, 0.12],
            [0.43, 0.5],
            [0.33, 0.68],
            [0.3, 0.72],
            [0, 0.72],
          ].map(([x, y]) => new Vector2(x, y)),
          32,
        ),
        toyMaterial('#ffb52e', { rimStrength: 0.5 }),
        [0, 0, 0],
      );
      put(g, disc(0.34, 0.1, 32), satin('#fff4e4'), [0, 0.76, 0]);
      put(g, disc(0.28, 0.06, 32), woodMaterial('#c98a5c') as Mat, [0, 0.84, 0]);
      for (const [x, h] of [
        [-0.18, 0.16],
        [0.02, 0.28],
        [0.2, 0.12],
      ] as const)
        put(g, capsule(0.05, h), toyMaterial('#ffcf5a', { rimStrength: 0.6 }), [
          x,
          0.68 - h / 2,
          Math.sqrt(0.13 - x * x) + 0.05,
        ]);
      put(g, disc(0.16, 0.03, 24), satin('#fff4e4'), [0, 0.3, 0.42], [HALF, 0, 0]);
      put(g, starGeo(0.09, 0.03), satin('#ff9f3c'), [0, 0.3, 0.44]);
      put(g, capsule(0.03, 0.5), woodMaterial('#c98a5c') as Mat, [0.2, 1.08, 0], [0, 0, -0.4]);
      const bee = new Group();
      put(bee, ball(0.075, 14), satin('#ffd84d'), [0, 0, 0], [0, 0, 0], [1, 0.9, 1.3]);
      put(bee, new TorusGeometry(0.066, 0.016, 8, 18), satin(PALETTE.ink), [0, 0, 0]);
      for (const x of [-0.07, 0.07])
        put(bee, ball(0.05, 10), satin('#e6f7ff'), [x, 0.08, -0.01], [0, 0, x * 8], [1.2, 0.3, 0.8]);
      bee.position.set(0.6, 0.9, 0);
      g.add(bee);
      return {
        group: g,
        update: (t) => {
          bee.position.set(Math.cos(t * 1.3) * 0.6, 0.95 + Math.sin(t * 3.1) * 0.12, Math.sin(t * 1.3) * 0.6);
          bee.rotation.y = -t * 1.3;
        },
      };
    }
    case 'fruitCart': {
      put(g, roundedBox(0.95, 0.3, 0.55, 0.06), woodMaterial('#d79a63') as Mat, [0, 0.42, 0]);
      for (const x of [-0.32, 0.32])
        for (const z of [-0.3, 0.3]) {
          put(g, ring(0.17, 0.045), satin('#8a5a3c'), [x, 0.2, z]);
          put(g, ball(0.06, 10), satin('#ffd15c'), [x, 0.2, z]);
        }
      for (const x of [-0.42, 0.42]) put(g, capsule(0.03, 0.7), satin('#fff4e4'), [x, 0.88, -0.2]);
      for (let i = 0; i < 6; i++)
        put(
          g,
          roundedBox(0.18, 0.05, 0.62, 0.02),
          satin(i % 2 ? '#ffffff' : '#ff7f8f'),
          [-0.45 + i * 0.18, 1.27, -0.02],
          [0.28, 0, 0],
        );
      const fruit = ['#ff5f5f', '#ffa03c', '#8bd45f', '#b98af0'];
      for (let i = 0; i < 12; i++)
        put(g, ball(0.105, 14), satin(fruit[i % 4] as string), [
          -0.33 + (i % 4) * 0.22,
          0.6 + (i >= 8 ? 0.13 : 0),
          i >= 8 ? 0 : i >= 4 ? 0.13 : -0.13,
        ]);
      return { group: g };
    }
    case 'blockTower': {
      let y = 0;
      [0.52, 0.46, 0.4, 0.34].forEach((w, i) => {
        put(g, roundedBox(w, 0.34, w, 0.05), satin(tint(i)), [0, y + 0.17, 0], [0, i * 0.35, 0]);
        put(
          g,
          starGeo(w * 0.2, 0.03),
          satin('#ffffff'),
          [Math.sin(i * 0.35) * (w / 2 + 0.005), y + 0.17, Math.cos(i * 0.35) * (w / 2 + 0.005)],
          [0, i * 0.35, 0],
        );
        y += 0.34;
      });
      put(g, new ConeGeometry(0.26, 0.34, 4), satin('#ff7f9f'), [0, y + 0.17, 0], [0, Math.PI / 4, 0]);
      const flag = new Group();
      put(flag, new ConeGeometry(0.1, 0.26, 3), satin('#ffd15c'), [0.13, 0, 0], [0, 0, -HALF], [1, 1, 0.25]);
      flag.position.y = y + 0.62;
      put(g, capsule(0.018, 0.36), satin('#ffffff'), [0, y + 0.5, 0]);
      put(g, roundedBox(0.24, 0.24, 0.24, 0.04), satin(tint(4)), [0.44, 0.12, 0.2], [0, 0.5, 0]);
      g.add(flag);
      return { group: g, update: (t) => flag.rotation.set(0, Math.sin(t * 1.7) * 0.5, 0) };
    }
    case 'telescope': {
      put(g, disc(0.74, 0.14, 40), satin('#7c86d8'), [0, 0.07, 0]);
      put(g, ring(0.74, 0.03), satin('#ffd15c'), [0, 0.14, 0], [HALF, 0, 0]);
      for (let i = 0; i < 3; i++)
        put(
          g,
          capsule(0.04, 0.72),
          satin('#fff4e4'),
          [Math.cos(i * 2.1) * 0.2, 0.48, Math.sin(i * 2.1) * 0.2],
          [Math.sin(i * 2.1) * -0.45, 0, Math.cos(i * 2.1) * 0.45],
        );
      const tube = new Group();
      put(tube, new CylinderGeometry(0.13, 0.13, 0.5, 24), satin('#5d6bd0'), [0, 0.1, 0]);
      put(tube, new CylinderGeometry(0.18, 0.18, 0.42, 24), satin('#6f7fe6'), [0, 0.5, 0]);
      put(tube, new CylinderGeometry(0.2, 0.2, 0.07, 24), satin('#ffd15c'), [0, 0.7, 0]);
      put(tube, disc(0.15, 0.03, 24), glow('#cfeeff'), [0, 0.73, 0]);
      put(tube, new CylinderGeometry(0.08, 0.1, 0.16, 18), satin('#ffd15c'), [0, -0.2, 0]);
      tube.position.y = 0.9;
      tube.rotation.set(-0.85, 0, 0);
      const star = put(g, starGeo(0.12, 0.05), glow('#ffe27a'), [0, 1.95, -0.75]);
      g.add(tube);
      return {
        group: g,
        update: (t) => {
          tube.rotation.set(-0.85, Math.sin(t * 0.4) * 0.35, 0);
          star.rotation.z = Math.sin(t * 1.2) * 0.4;
          star.scale.setScalar(1 + Math.sin(t * 2.4) * 0.12);
        },
      };
    }
    case 'piggy': {
      const pink = satin('#ff9fb8');
      put(g, ball(0.46, 30), pink, [0, 0.52, 0], [0, 0, 0], [0.95, 0.85, 1.1]);
      put(g, disc(0.16, 0.12, 24), satin('#ff86a6'), [0, 0.52, 0.52], [HALF, 0, 0]);
      for (const x of [-0.055, 0.055]) put(g, ball(0.028, 8), satin('#c9506e'), [x, 0.52, 0.59]);
      for (const x of [-0.19, 0.19]) {
        put(g, ball(0.045, 10), satin(PALETTE.ink), [x, 0.68, 0.43]);
        put(
          g,
          new ConeGeometry(0.1, 0.18, 12),
          satin('#ff86a6'),
          [x * 1.15, 0.92, 0.2],
          [0.3, 0, -x * 1.4],
          [1, 1, 0.5],
        );
        for (const z of [-0.25, 0.25]) put(g, capsule(0.09, 0.1), pink, [x * 1.2, 0.13, z]);
      }
      put(g, roundedBox(0.05, 0.02, 0.26, 0.008), satin('#a83f5e'), [0, 0.915, -0.04]);
      put(g, new TorusGeometry(0.07, 0.022, 8, 18, 5), satin('#ff86a6'), [0, 0.6, -0.55], [0, HALF, 0]);
      const coin = new Group();
      put(coin, disc(0.17, 0.05, 28), toyMaterial('#ffc93c', { rimStrength: 0.6 }), [0, 0, 0], [HALF, 0, 0]);
      for (const z of [-0.03, 0.03]) put(coin, starGeo(0.1, 0.02), satin('#fff0b0'), [0, 0, z]);
      coin.position.y = 1.3;
      g.add(coin);
      return {
        group: g,
        update: (t) => {
          coin.rotation.y = t * 1.6;
          coin.position.y = 1.3 + Math.sin(t * 2) * 0.08;
        },
      };
    }
    case 'hopscotch': {
      const row: V3[] = [
        [0, 0, 0.72],
        [-0.21, 0, 0.3],
        [0.21, 0, 0.3],
        [0, 0, -0.12],
        [-0.21, 0, -0.54],
        [0.21, 0, -0.54],
      ];
      row.forEach(([x, , z], i) => {
        put(g, roundedBox(0.39, 0.06, 0.39, 0.03), satin(tint(i)), [x, 0.035, z]);
        put(g, starGeo(0.1, 0.02), satin('#ffffff'), [x, 0.07, z], [-HALF, 0, 0]);
      });
      put(g, disc(0.24, 0.06, 28), satin('#fff4e4'), [0, 0.035, -0.95]);
      return { group: g };
    }
    case 'postbox': {
      put(g, disc(0.32, 0.1, 28), matte('#8f98ab'), [0, 0.05, 0]);
      put(g, new CylinderGeometry(0.28, 0.28, 0.85, 28), satin('#f0564f'), [0, 0.5, 0]);
      put(g, ball(0.28, 28), satin('#f0564f'), [0, 0.93, 0], [0, 0, 0], [1, 0.7, 1]);
      put(g, ring(0.285, 0.03), satin('#fff4e4'), [0, 0.92, 0], [HALF, 0, 0]);
      put(g, roundedBox(0.32, 0.07, 0.06, 0.02), satin(PALETTE.ink), [0, 0.74, 0.27]);
      put(g, roundedBox(0.3, 0.22, 0.03, 0.02), satin('#fff4e4'), [0, 0.45, 0.28]);
      put(g, new TorusGeometry(0.05, 0.02, 8, 16), satin('#ff8fab'), [0, 0.45, 0.3]);
      const letter = new Group();
      put(letter, roundedBox(0.32, 0.22, 0.03, 0.015), satin('#ffffff'), [0, 0, 0]);
      put(
        letter,
        new ConeGeometry(0.16, 0.12, 3),
        satin('#bfe0ff'),
        [0, 0.05, 0.012],
        [Math.PI, 0, 0],
        [1, 1, 0.12],
      );
      put(letter, ball(0.03, 10), satin('#f0564f'), [0, -0.01, 0.025]);
      letter.position.set(0, 1.42, 0);
      g.add(letter);
      return {
        group: g,
        update: (t) => {
          letter.position.y = 1.42 + Math.sin(t * 2.2) * 0.07;
          letter.rotation.set(0, Math.sin(t * 0.8) * 0.6, Math.sin(t * 1.6) * 0.12);
        },
      };
    }
    case 'clockTower': {
      put(g, roundedBox(0.78, 0.2, 0.78, 0.06), matte('#b9c3d6'), [0, 0.1, 0]);
      put(g, roundedBox(0.58, 1.3, 0.58, 0.08), satin('#ffe2b8'), [0, 0.82, 0]);
      put(g, roundedBox(0.72, 0.62, 0.72, 0.1), satin('#ff9f7a'), [0, 1.62, 0]);
      put(g, new ConeGeometry(0.58, 0.55, 4), satin('#6f7fe6'), [0, 2.2, 0], [0, Math.PI / 4, 0]);
      put(g, ball(0.07, 12), glow('#ffd84d'), [0, 2.5, 0]);
      put(g, roundedBox(0.24, 0.42, 0.04, 0.02), woodMaterial('#a86f45') as Mat, [0, 0.4, 0.29]);
      const hands: Mesh[][] = [[], []];
      for (let i = 0; i < 4; i++) {
        const side = new Group();
        put(side, disc(0.25, 0.04, 32), satin('#ffffff'), [0, 0, 0.36], [HALF, 0, 0]);
        put(side, ring(0.25, 0.025), satin('#5d6bd0'), [0, 0, 0.375]);
        for (let k = 0; k < 4; k++)
          put(side, ball(0.022, 8), satin('#5d6bd0'), [
            Math.cos(k * HALF) * 0.19,
            Math.sin(k * HALF) * 0.19,
            0.385,
          ]);
        hands[0]?.push(
          put(
            side,
            roundedBox(0.03, 0.36, 0.02, 0.01).clone().translate(0, 0.07, 0),
            satin(PALETTE.ink),
            [0, 0, 0.395],
          ),
        );
        hands[1]?.push(
          put(
            side,
            roundedBox(0.045, 0.24, 0.02, 0.01).clone().translate(0, 0.05, 0),
            satin('#f0564f'),
            [0, 0, 0.4],
          ),
        );
        side.position.y = 1.62;
        side.rotation.y = i * HALF;
        g.add(side);
      }
      return {
        group: g,
        update: (t) => {
          for (const h of hands[0] ?? []) h.rotation.z = -t * 0.5;
          for (const h of hands[1] ?? []) h.rotation.z = -1 - t * 0.5 * (1 / 12);
        },
      };
    }
    case 'pearl': {
      const shell = satin('#ffc4d6');
      for (const [up, tilt] of [
        [0, 0.12],
        [1, -0.95],
      ] as const) {
        const half = new Group();
        for (let i = 0; i < 7; i++) {
          const a = (i - 3) * 0.36;
          put(
            half,
            capsule(0.09, 0.5),
            i % 2 ? satin('#ff9fbf') : shell,
            [Math.sin(a) * 0.33, up ? 0.04 : -0.02, Math.cos(a) * 0.33],
            [HALF, 0, -a],
          );
        }
        half.position.set(0, 0.16, -0.3);
        half.rotation.x = tilt;
        g.add(half);
      }
      const pearl = put(
        g,
        ball(0.27, 32),
        toyMaterial('#fdf6ff', { roughness: 0.16, rimStrength: 0.9 }),
        [0, 0.42, 0.02],
      );
      return { group: g, update: (t) => pearl.position.set(0, 0.42 + Math.sin(t * 1.3) * 0.03, 0.02) };
    }
    case 'xylophone': {
      for (const z of [-0.2, 0.2])
        put(g, capsule(0.05, 1.15), satin('#fff4e4'), [0, 0.24, z], [0, z * 0.55, HALF]);
      for (const x of [-0.5, 0.5])
        for (const z of [-0.18, 0.18]) put(g, capsule(0.045, 0.14), satin('#ff9f7a'), [x, 0.12, z]);
      for (let i = 0; i < 6; i++)
        put(g, roundedBox(0.16, 0.06, 0.82 - i * 0.075, 0.03), toyMaterial(tint(i)), [
          -0.5 + i * 0.2,
          0.32,
          0,
        ]);
      const sticks = [-1, 1].map((k) => {
        const s = new Group();
        put(s, capsule(0.02, 0.46), satin('#ffffff'), [0, 0.24, 0]);
        put(s, ball(0.07, 14), satin('#ff6f91'), [0, 0, 0]);
        s.position.set(k * 0.25, 0.46, 0.1);
        s.rotation.set(0.6, 0, k * -0.35);
        g.add(s);
        return s;
      });
      return {
        group: g,
        update: (t) =>
          sticks.forEach((s, i) => {
            s.position.x = (i ? 0.25 : -0.25) + Math.sin(t * 0.7 + i) * 0.2;
            s.position.y = 0.43 + Math.abs(Math.sin(t * 3 + i * 1.57)) * 0.16;
          }),
      };
    }
    case 'bubbleHoops': {
      const hoops = [-0.5, 0, 0.5].map((z, i) => {
        const h = new Group();
        put(
          h,
          ring(0.34, 0.05),
          toyMaterial(['#8fe3ff', '#c9b6ff', '#a8f0d0'][i] as string, { rimStrength: 0.8 }),
          [0, 0, 0],
        );
        h.position.set(0, 0.78 + (i % 2) * 0.2, z);
        put(g, capsule(0.03, 0.34 + (i % 2) * 0.2), satin('#ff9f7a'), [0, 0.2 + (i % 2) * 0.1, z]);
        g.add(h);
        return h;
      });
      const fish = new Group();
      put(fish, ball(0.11, 18), satin('#ffb14d'), [0, 0, 0], [0, 0, 0], [0.7, 0.9, 1.3]);
      put(
        fish,
        new ConeGeometry(0.09, 0.14, 12),
        satin('#ff8f3c'),
        [0, 0, -0.18],
        [HALF, 0, 0],
        [0.4, 1, 1.2],
      );
      for (const x of [-0.065, 0.065]) put(fish, ball(0.022, 8), satin(PALETTE.ink), [x, 0.03, 0.08]);
      fish.position.set(0, 0.85, -0.9);
      g.add(fish);
      return {
        group: g,
        update: (t) => {
          const a = t * 0.8;
          // through the three hoops, round the side and back
          fish.position.set((1 - Math.cos(a)) * 0.45, 0.85 + Math.sin(a * 2) * 0.08, Math.sin(a) * 0.9);
          fish.rotation.y = Math.atan2(Math.sin(a) * 0.45, Math.cos(a) * 0.9);
          for (const [i, h] of hoops.entries()) h.rotation.set(0, Math.sin(t * 0.9 + i) * 0.2, 0);
        },
      };
    }
    case 'lampBuoy': {
      put(g, ball(0.4, 28), satin('#ff7f6f'), [0, 0.2, 0], [0, 0, 0], [1, 0.62, 1]);
      put(g, ring(0.385, 0.05), satin('#ffffff'), [0, 0.24, 0], [HALF, 0, 0]);
      put(g, new CylinderGeometry(0.12, 0.2, 0.6, 20), satin('#fff4e4'), [0, 0.7, 0]);
      put(g, disc(0.22, 0.05, 24), satin('#5d6bd0'), [0, 1.0, 0]);
      const lamp = put(g, ball(0.17, 20), glow('#ffe27a'), [0, 1.17, 0]);
      for (let i = 0; i < 4; i++)
        put(g, capsule(0.018, 0.3), satin('#5d6bd0'), [
          Math.cos(i * HALF) * 0.18,
          1.18,
          Math.sin(i * HALF) * 0.18,
        ]);
      put(g, new ConeGeometry(0.26, 0.24, 20), satin('#5d6bd0'), [0, 1.48, 0]);
      return { group: g, update: (t) => lamp.scale.setScalar(1 + Math.max(0, Math.sin(t * 2)) * 0.22) };
    }
    case 'coralHarp': {
      const coral = satin('#ff7f7a');
      put(g, disc(0.42, 0.12, 28), matte('#f3dcae'), [0, 0.06, 0]);
      put(g, capsule(0.08, 1.05), coral, [-0.32, 0.68, 0], [0, 0, 0.12]);
      put(g, new TorusGeometry(0.42, 0.075, 12, 28, Math.PI * 0.8), coral, [0.02, 1.12, 0], [0, 0, 0.35]);
      put(g, capsule(0.07, 0.95), coral, [0.18, 0.6, 0], [0, 0, -0.42]);
      for (const [x, y, r] of [
        [-0.46, 1.32, 0.1],
        [-0.55, 0.9, 0.08],
        [0.46, 1.42, 0.09],
      ] as const)
        put(g, ball(r, 14), satin('#ff9f94'), [x, y, 0]);
      const strings = [0, 1, 2, 3, 4].map((i) => {
        const h = 0.92 - i * 0.12;
        return put(g, new CylinderGeometry(0.014, 0.014, h, 6), glow('#fff2c0'), [
          -0.2 + i * 0.1,
          0.36 + h / 2 + i * 0.13,
          0,
        ]);
      });
      return {
        group: g,
        update: (t) => {
          for (const [i, s] of strings.entries()) s.scale.set(1, 1, 1 + Math.sin(t * 9 + i * 1.3) * 0.6);
        },
      };
    }
  }
}
