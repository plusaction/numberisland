/** 🌈 무지개 섬 as one land: its landscape, the friends that float round it, and its games' models. */
import { CylinderGeometry, Group, Mesh, type Object3D } from 'three/webgpu';
import { markStatic, mergeStatic } from '../../../engine/geo/merge';
import { ball } from '../../../engine/geo/shapes';
import { PALETTE } from '../../../engine/palette';
import { toyMaterial } from '../../../engine/tsl/materials';
import type { Land, LandOptions, LandScene } from './land';
import { rainbowDecor } from './rainbow-decor';
import { rainbowIsland } from './rainbow-land';
import { RAINBOW_MODELS } from './rainbow-models';

/** The rainbow island's eight pedestals, one soft rainbow colour each, in portal order. */
const RAINBOW_PEDESTALS = [
  '#ffa8bf',
  '#ffc48f',
  '#ffe07a',
  '#a8e6b4',
  '#8fd2ff',
  '#b9a8ff',
  '#e8a8f0',
  '#ff9fd0',
] as const;
const WING_V = 0.35;
const RAINBOW_TAIL = ['#ff6f91', '#ffa94d', '#ffd84d', '#7ee08a', '#4fc3ff', '#9f8cff'] as const;
/** Cloud banks sit this far out, far beyond the camera's orbit (r ≤ 13), so they never block the view. */
export const CLOUD_R = 44;

function build(o: LandOptions): LandScene {
  // the island's own landscape: ring path, waterfall pond + rainbow bridge, candy trees (V2 4.2)
  const land = rainbowIsland(o);
  const group = land.group;
  const inTheWay: Object3D[] = [];
  const floaters: { o: Object3D; y: number; ph: number }[] = [];
  const friends2: { o: Object3D; r: number; y: number; speed: number; ph: number; flap: Object3D[] }[] = [];
  const colors = ['#ff7fa8', '#ffd23f', '#4fc3ff', '#7ee08a', '#c49bff'];
  for (let i = 0; i < 7; i++) {
    if (o.low && i % 2) continue;
    // between portals (22.5° + k·45°), skipping the boat's gap
    const gaps = [22.5, 67.5, 112.5, 157.5, 202.5, 292.5, 337.5];
    const a = ((gaps[i] as number) * Math.PI) / 180;
    const b = new Group();
    const orb = new Mesh(
      ball(0.3, 14),
      toyMaterial(colors[i % colors.length] as string, { rimStrength: 0.4 }),
    );
    orb.scale.set(1, 1.15, 1);
    // the string has the balloon's look in white, so the two merge into one mesh (V3 1.4: was two draws)
    const str = new Mesh(
      new CylinderGeometry(0.01, 0.01, 1.1, 4),
      toyMaterial(PALETTE.white, { rimStrength: 0.4 }),
    );
    str.position.y = -0.8;
    b.add(orb, str);
    mergeStatic(markStatic(b), { colors: true });
    const y = 2.6 + (i % 3) * 0.5;
    // over the sand rim (r 7.2), well outside the portal ring (r 4.7), so a balloon never stands on a portal
    b.position.set(Math.cos(a) * 7.0, y, Math.sin(a) * 7.0);
    group.add(b);
    floaters.push({ o: b, y, ph: i * 1.3 });
    inTheWay.push(b);
  }
  // cloud banks far out over the sea (D68): well outside the camera's orbit (r ≤ 13), so one can never come
  // between the camera and the island — they only ever show behind it, low on the horizon
  // all seven banks are one mesh (V3 1.4: was one draw each) that bobs as a whole, slowly
  const banks = new Group();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.2;
    const c = new Group();
    for (let k = 0; k < 4; k++) {
      const puff = new Mesh(ball(0.42 - (k % 2) * 0.08, 12), toyMaterial(PALETTE.white, { finish: 'matte' }));
      puff.position.set(k * 0.42 - 0.63, k === 1 || k === 2 ? 0.2 : 0, 0);
      c.add(puff);
    }
    c.scale.setScalar(5 + (i % 3) * 1.2);
    const r = CLOUD_R + (i % 3) * 4;
    const y = 4 + (i % 2) * 3;
    c.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    c.lookAt(0, y, 0);
    banks.add(c);
  }
  mergeStatic(markStatic(banks), { colors: true });
  group.add(banks);
  floaters.push({ o: banks, y: 0, ph: 0 });
  // island friends (D65): two fluffy cloud sheep riding little clouds round the shore, three rainbow birds
  for (let i = 0; i < 2; i++) {
    const sheep = new Group();
    const fleece = toyMaterial(PALETTE.white, { finish: 'matte' });
    for (let k = 0; k < 5; k++) {
      const puff = new Mesh(ball(0.2, 10), fleece);
      puff.position.set(Math.cos(k * 1.26) * 0.16, 0.42 + (k % 2) * 0.08, Math.sin(k * 1.26) * 0.12);
      sheep.add(puff);
    }
    const face = new Mesh(ball(0.13, 10), toyMaterial('#ffd9e6'));
    face.position.set(0, 0.46, 0.24);
    sheep.add(face);
    for (const sx of [-1, 1]) {
      const eye = new Mesh(ball(0.025, 6), toyMaterial(PALETTE.ink));
      eye.position.set(sx * 0.05, 0.5, 0.35);
      sheep.add(eye);
    }
    const cloud = new Group();
    for (let k = 0; k < 3; k++) {
      const puff = new Mesh(ball(0.3 - (k % 2) * 0.06, 10), toyMaterial('#eaf6ff', { finish: 'matte' }));
      puff.position.set(k * 0.34 - 0.34, 0.12, 0);
      cloud.add(puff);
    }
    sheep.add(cloud);
    mergeStatic(markStatic(sheep), { colors: true }); // 11 parts → one mesh per material (V2 4.4)
    group.add(sheep);
    inTheWay.push(sheep);
    friends2.push({ o: sheep, r: 7.4, y: 0.9, speed: 0.12, ph: i * Math.PI, flap: [] });
  }
  // rainbow birds (V3 1.3): round body with eyes, rounded wings held up in a soft V, and a fan of rainbow
  // tail feathers, so from the side they read as birds, not little planes
  const birdColors = ['#ff7fa8', '#ffd23f', '#4fc3ff'];
  for (let i = 0; i < (o.low ? 1 : 3); i++) {
    const bird = new Group();
    const mat = toyMaterial(birdColors[i] as string);
    const body = new Mesh(ball(0.15, 12), mat);
    body.scale.set(1, 0.95, 1.3);
    const head = new Mesh(ball(0.1, 10), mat);
    head.position.set(0, 0.09, 0.15);
    const beak = new Mesh(ball(0.035, 6), toyMaterial('#ff9a3c'));
    beak.scale.set(1, 0.8, 1.5);
    beak.position.set(0, 0.08, 0.26);
    bird.add(markStatic(body), markStatic(head), markStatic(beak));
    for (const sx of [-1, 1]) {
      const eye = new Mesh(ball(0.022, 6), toyMaterial(PALETTE.ink));
      eye.position.set(sx * 0.055, 0.12, 0.23);
      bird.add(markStatic(eye));
    }
    for (let k = 0; k < 5; k++) {
      const fan = (k - 2) * 0.28;
      const tail = new Mesh(
        ball(0.06, 8),
        toyMaterial(RAINBOW_TAIL[(i + k) % RAINBOW_TAIL.length] as string),
      );
      tail.scale.set(0.55, 0.3, 2);
      tail.position.set(Math.sin(fan) * 0.08, 0.03, -0.2 - Math.cos(fan) * 0.06);
      tail.rotation.y = fan;
      bird.add(markStatic(tail));
    }
    const flap: Object3D[] = [];
    for (const sx of [-1, 1]) {
      const wing = new Group();
      // a flattened teardrop, wider at the shoulder
      const feather = new Mesh(ball(0.12, 10), mat);
      feather.scale.set(1.7, 0.28, 1);
      feather.position.x = sx * 0.17;
      wing.add(feather);
      wing.position.set(sx * 0.07, 0.04, 0);
      wing.userData.side = sx;
      bird.add(wing);
      flap.push(wing);
    }
    mergeStatic(bird, { colors: true });
    group.add(bird);
    inTheWay.push(bird);
    friends2.push({
      o: bird,
      r: 4.6 + i * 0.6,
      // under the HUD band at the hub's camera height (was 4.2–4.9: they flew among the rank bar and buttons)
      y: 3.0 + i * 0.25,
      speed: 0.35 + i * 0.05,
      ph: i * 2.1,
      flap,
    });
  }
  let t = 0;
  return {
    group,
    obstacles: land.obstacles,
    inTheWay,
    update(dt) {
      t += dt;
      land.update(dt);
      if (!o.calm) for (const f of floaters) f.o.position.y = f.y + Math.sin(t * 0.9 + f.ph) * 0.18;
      // the rainbow island's friends go round (with reduced motion they stay put, facing along their path)
      for (const f of friends2) {
        const a = f.ph + (o.calm ? 0 : t * f.speed);
        f.o.position.set(
          Math.cos(a) * f.r,
          f.y + (o.calm ? 0 : Math.sin(t * 2 + f.ph) * 0.12),
          Math.sin(a) * f.r,
        );
        f.o.rotation.y = -a;
        // held up in a soft V, flapping round it (still under reduced motion, wings up)
        for (const w of f.flap)
          w.rotation.z =
            (WING_V + (o.calm ? 0 : Math.sin(t * 12 + f.ph) * 0.55)) * (w.userData.side as number);
      }
    },
    dispose: () => land.dispose(),
  };
}

export const RAINBOW: Land = {
  models: RAINBOW_MODELS,
  build,
  decor: rainbowDecor,
  pedestals: RAINBOW_PEDESTALS,
  grass: ['#7fd8a8', '#9be6be', '#6ccb98'],
};
