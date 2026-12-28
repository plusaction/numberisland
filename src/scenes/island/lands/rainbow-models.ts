/** Portal models of the rainbow island's eight games (loaded with the island). */

import { ConeGeometry, CylinderGeometry, Group, TorusGeometry } from 'three/webgpu';
import { ball, capsule, disc, roundedBox } from '../../../engine/geo/shapes';
import { PALETTE } from '../../../engine/palette';
import { jellyMaterial, metalMaterial, waterMaterial, woodMaterial } from '../../../engine/tsl/materials';
import { WAVES_TOY } from '../../../engine/water/waves';
import { eyes, part } from '../portal-parts';
import type { PortalModels } from './land';

/** 🐸 A frog mid-hop over a pond of lily pads (number-line stepping stones). */
function frog(g: Group) {
  part(g, disc(0.78, 0.06, 40), '#5fc9e8', {
    at: [0, 0.03, 0],
    mat: waterMaterial('#3fb6d9', '#8fe3f2', 1, WAVES_TOY),
  });
  // a curved path of pads, the frog on the middle one about to jump
  const pads: [number, number][] = [
    [-0.5, 0.28],
    [-0.18, 0.05],
    [0.16, 0.05],
    [0.48, 0.28],
  ];
  pads.forEach(([x, z], i) => {
    part(g, disc(0.17, 0.03, 20), i % 2 ? '#6cc85a' : '#86d66b', { at: [x, 0.08, z] });
    part(g, ball(0.035, 8), '#ff9fc5', { at: [x + 0.08, 0.11, z - 0.06] });
  });
  const f = new Group();
  part(f, ball(0.16, 18), '#7ed957', { scale: [1.15, 0.85, 1] });
  part(f, ball(0.09, 12), '#c8f2a8', { at: [0, -0.03, 0.1], scale: [1.2, 0.8, 0.6] });
  eyes(f, 0.13, 0.05, 0.08, 0.055);
  for (const x of [-0.13, 0.13])
    part(f, ball(0.06, 8), '#5fbf45', { at: [x, -0.1, 0.06], scale: [1, 0.5, 1.4] });
  f.position.set(-0.18, 0.28, 0.05);
  f.rotation.y = 0.5;
  g.add(f);
  // the hop arc: little dots to the next pad
  for (let k = 1; k <= 3; k++) {
    const t = k / 4;
    part(g, ball(0.025, 8), PALETTE.white, {
      at: [-0.18 + 0.34 * t, 0.3 + Math.sin(t * Math.PI) * 0.25, 0.05],
    });
  }
}

/** ⚖️ A toy seesaw scale with number weights in both pans, just balanced. */
function scale(g: Group) {
  part(g, new ConeGeometry(0.2, 0.4, 4), '#ffb84d', { at: [0, 0.2, 0], rot: [0, Math.PI / 4, 0] });
  const beam = new Group();
  part(beam, roundedBox(1.3, 0.06, 0.12, 0.03), '#ff7fa8');
  for (const [x, c] of [
    [-0.55, '#4fc3ff'],
    [0.55, '#7ee08a'],
  ] as const) {
    part(beam, new CylinderGeometry(0.012, 0.012, 0.22, 6), '#e9edf5', { at: [x, -0.12, 0] });
    part(beam, disc(0.2, 0.04, 20), '#fff1c2', { at: [x, -0.24, 0] });
    part(beam, roundedBox(0.14, 0.14, 0.14, 0.04), c, { at: [x - 0.05, -0.15, 0] });
    part(beam, roundedBox(0.1, 0.1, 0.1, 0.03), '#ffd23f', { at: [x + 0.08, -0.17, 0.02] });
  }
  beam.position.y = 0.44;
  beam.rotation.z = 0.06;
  g.add(beam);
  part(g, ball(0.05, 10), PALETTE.sun, { at: [0, 0.48, 0.07] });
}

/** 🍎 A fruit stall: a crate of ten apples (two rows of five) and a few loose ones. */
function fruit(g: Group) {
  part(g, roundedBox(0.9, 0.26, 0.46, 0.04), '#c98a5c', { at: [0, 0.13, 0], mat: woodMaterial('#c98a5c') });
  for (let i = 0; i < 10; i++) {
    const x = -0.32 + (i % 5) * 0.16;
    const z = i < 5 ? -0.09 : 0.09;
    part(g, ball(0.075, 14), i === 9 ? '#ffb23c' : '#ff5f5f', { at: [x, 0.3, z] });
  }
  for (const [x, z] of [
    [0.62, 0.32],
    [0.48, 0.45],
    [-0.6, 0.38],
  ] as const) {
    part(g, ball(0.075, 14), '#ff5f5f', { at: [x, 0.08, z] });
    part(g, capsule(0.012, 0.04), '#8a5a3c', { at: [x, 0.17, z] });
  }
  // a striped awning on two posts
  for (const x of [-0.45, 0.45])
    part(g, new CylinderGeometry(0.025, 0.025, 0.9, 8), '#ffffff', { at: [x, 0.45, -0.28] });
  for (let i = 0; i < 4; i++)
    part(g, roundedBox(0.25, 0.05, 0.36, 0.02), i % 2 ? '#ffffff' : '#ff7fa8', {
      at: [-0.375 + i * 0.25, 0.9, -0.16],
      rot: [0.35, 0, 0],
    });
}

/** 🫧 Two soap bubbles of different sizes on a little wand stand, a twin pair floating behind. */
function bubble(g: Group) {
  // a pink soap tub with a foam rim, so the see-through bubbles stand out against it (not pale on pale)
  part(g, new CylinderGeometry(0.5, 0.42, 0.2, 32), '#ff8fbf', { at: [0, 0.1, 0] });
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    part(g, ball(0.085, 10), PALETTE.white, { at: [Math.cos(a) * 0.44, 0.22, Math.sin(a) * 0.44] });
  }
  part(g, new CylinderGeometry(0.02, 0.02, 0.5, 8), '#ffb84d', {
    at: [-0.34, 0.42, 0.18],
    rot: [0, 0, 0.25],
  });
  part(g, new TorusGeometry(0.1, 0.024, 8, 20), '#4fc3ff', { at: [-0.4, 0.72, 0.18] });
  part(g, ball(0.3, 24), '#7fd3ff', { at: [0.12, 0.62, 0], mat: jellyMaterial('#7fd3ff').material });
  part(g, ball(0.17, 20), '#ff9fd8', { at: [-0.42, 1.04, -0.05], mat: jellyMaterial('#ff9fd8').material });
  for (const x of [0.36, 0.58])
    part(g, ball(0.1, 16), '#b48cff', { at: [x, 1.08, -0.15], mat: jellyMaterial('#b48cff').material });
  part(g, ball(0.06, 10), PALETTE.white, { at: [0.02, 0.76, 0.24] });
}

/** 🚂 A rainbow toy engine pulling two numbered wagons along a short track. */
function train(g: Group) {
  for (const z of [-0.12, 0.12])
    part(g, roundedBox(1.4, 0.03, 0.04, 0.01), '#c9cfdc', {
      at: [0, 0.04, z],
      mat: metalMaterial('#c9cfdc'),
    });
  for (let i = 0; i < 7; i++)
    part(g, roundedBox(0.06, 0.03, 0.36, 0.01), '#c98a5c', {
      at: [-0.6 + i * 0.2, 0.02, 0],
      mat: woodMaterial('#c98a5c'),
    });
  // engine
  part(g, roundedBox(0.42, 0.26, 0.3, 0.06), '#ff6b6b', { at: [0.42, 0.22, 0] });
  part(g, roundedBox(0.2, 0.22, 0.3, 0.05), '#ffd23f', { at: [0.32, 0.46, 0] });
  part(g, new CylinderGeometry(0.06, 0.08, 0.2, 12), '#4fc3ff', { at: [0.56, 0.44, 0] });
  // wagons
  for (const [x, c] of [
    [-0.06, '#7ee08a'],
    [-0.5, '#c49bff'],
  ] as const) {
    part(g, roundedBox(0.36, 0.2, 0.28, 0.05), c, { at: [x, 0.2, 0] });
    part(g, roundedBox(0.16, 0.12, 0.02, 0.03), PALETTE.white, { at: [x, 0.22, 0.15] });
  }
  for (const x of [0.52, 0.32, 0.04, -0.16, -0.38, -0.62])
    for (const z of [-0.15, 0.15])
      part(g, new CylinderGeometry(0.06, 0.06, 0.04, 14), '#ffb84d', {
        at: [x, 0.08, z],
        rot: [Math.PI / 2, 0, 0],
      });
  // puffs of steam
  for (let k = 0; k < 3; k++)
    part(g, ball(0.06 + k * 0.025, 10), PALETTE.white, { at: [0.6 + k * 0.05, 0.62 + k * 0.13, 0] });
}

/** 🐝 A round bee hovering over three flowers and a honey pot. */
function bee(g: Group) {
  part(g, disc(0.62, 0.06, 32), '#9be07a', { at: [0, 0.03, 0] });
  for (const [x, z, c] of [
    [-0.4, 0.15, '#ff7fa8'],
    [0.0, 0.32, '#ffd23f'],
    [0.38, 0.12, '#c49bff'],
  ] as const) {
    part(g, new CylinderGeometry(0.015, 0.015, 0.3, 6), '#5fbf45', { at: [x, 0.2, z] });
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      part(g, ball(0.06, 10), c, {
        at: [x + Math.cos(a) * 0.07, 0.36, z + Math.sin(a) * 0.07],
        scale: [1, 0.5, 1],
      });
    }
    part(g, ball(0.04, 8), '#ffb23c', { at: [x, 0.38, z] });
  }
  part(g, new CylinderGeometry(0.16, 0.13, 0.24, 18), '#ffb23c', { at: [0.1, 0.14, -0.3] });
  part(g, new CylinderGeometry(0.17, 0.17, 0.04, 18), '#ffd88a', { at: [0.1, 0.27, -0.3] });
  const b = new Group();
  part(b, ball(0.14, 16), '#ffd23f', { scale: [1.25, 1, 1] });
  for (const x of [-0.05, 0.06])
    part(b, new CylinderGeometry(0.142, 0.142, 0.035, 16), '#7a5636', {
      at: [x, 0, 0],
      rot: [0, 0, Math.PI / 2],
      scale: [1, 1, 0.9],
    });
  for (const sx of [-1, 1])
    part(b, ball(0.09, 10), '#e8f6ff', {
      at: [0, 0.13, sx * 0.08],
      scale: [1, 0.35, 0.7],
      mat: jellyMaterial('#e8f6ff').material,
    });
  eyes(b, 0.03, 0.12, 0.05, 0.035);
  b.position.set(-0.05, 0.72, 0.05);
  b.rotation.y = 0.3;
  g.add(b);
}

/** 🏰 A block castle: a ten-block tower, a few ones beside it and a flag on top. */
function castle(g: Group) {
  part(g, roundedBox(1.2, 0.08, 0.8, 0.04), '#ffe0a8', { at: [0, 0.04, 0] });
  // a ten-rod tower (ten cubes stacked) and a second tower
  for (let i = 0; i < 10; i++)
    part(g, roundedBox(0.11, 0.1, 0.11, 0.02), i % 2 ? '#4fc3ff' : '#7fd3ff', {
      at: [-0.2, 0.13 + i * 0.1, 0],
    });
  for (let i = 0; i < 6; i++)
    part(g, roundedBox(0.11, 0.1, 0.11, 0.02), i % 2 ? '#ff7fa8' : '#ff9fc0', {
      at: [0.2, 0.13 + i * 0.1, 0],
    });
  // wall between them with crenellations
  part(g, roundedBox(0.3, 0.3, 0.1, 0.03), '#ffd23f', { at: [0, 0.23, 0.02] });
  for (const x of [-0.09, 0.09])
    part(g, roundedBox(0.07, 0.07, 0.1, 0.02), '#ffd23f', { at: [x, 0.42, 0.02] });
  // loose ones
  for (const [x, z] of [
    [0.45, 0.25],
    [0.55, 0.05],
    [-0.5, 0.25],
  ] as const)
    part(g, roundedBox(0.11, 0.1, 0.11, 0.02), '#7ee08a', { at: [x, 0.13, z] });
  part(g, new CylinderGeometry(0.012, 0.012, 0.34, 6), '#ffffff', { at: [-0.2, 1.24, 0] });
  part(g, new ConeGeometry(0.1, 0.18, 3), '#ff6b6b', {
    at: [-0.13, 1.34, 0],
    rot: [0, 0, -Math.PI / 2],
    scale: [1, 1, 0.3],
  });
}

/** 🚀 A friendly rocket coming down onto a striped landing pad, a height ruler beside it. */
function rocket(g: Group) {
  part(g, new CylinderGeometry(0.45, 0.5, 0.08, 32), '#e9edf5', { at: [0, 0.04, 0] });
  for (let i = 0; i < 4; i++)
    part(
      g,
      new CylinderGeometry(0.34 - i * 0.08, 0.34 - i * 0.08, 0.01, 28),
      i % 2 ? PALETTE.white : '#ffd23f',
      { at: [0, 0.085 + i * 0.002, 0] },
    );
  // ruler
  part(g, roundedBox(0.06, 1.1, 0.06, 0.02), PALETTE.white, { at: [0.6, 0.55, -0.1] });
  for (let i = 0; i < 6; i++)
    part(g, roundedBox(0.1, 0.02, 0.07, 0.008), '#4fc3ff', { at: [0.6, 0.12 + i * 0.18, -0.1] });
  const r = new Group();
  part(r, capsule(0.15, 0.36), '#ffffff', {});
  part(r, new ConeGeometry(0.15, 0.22, 20), '#ff6b6b', { at: [0, 0.38, 0] });
  part(r, ball(0.075, 14), '#7fd3ff', { at: [0, 0.08, 0.13], scale: [1, 1, 0.5] });
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    part(r, roundedBox(0.04, 0.18, 0.14, 0.02), '#4fc3ff', {
      at: [Math.sin(a) * 0.15, -0.22, Math.cos(a) * 0.15],
      rot: [0, a, 0],
    });
  }
  part(r, new ConeGeometry(0.09, 0.2, 14), '#ffb23c', { at: [0, -0.4, 0], rot: [Math.PI, 0, 0] });
  r.position.set(-0.05, 0.85, 0);
  r.rotation.z = 0.08;
  g.add(r);
}

export const RAINBOW_MODELS: PortalModels = { frog, scale, fruit, bubble, train, bee, castle, rocket };
