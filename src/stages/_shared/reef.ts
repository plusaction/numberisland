/**
 * The coral village's play place (V3 5.2): a sandy top on the sea bed with corals, seaweed, bubbles, light and
 * a few fish behind and beside it — never between the camera and what the child touches. The four coral games
 * share it; each map picks the top's shape and colour, the water's blue and its corals. Decoration only (P5).
 */
import { uniform } from 'three/tsl';
import { Group, InstancedMesh, Matrix4, Mesh, type Object3D, Vector3 } from 'three/webgpu';
import { createRng } from '../../domain/rng/rng';
import { bakeParts, markStatic, mergeStatic } from '../../engine/geo/merge';
import { ball, blob } from '../../engine/geo/shapes';
import { branchCoral, reefFish } from '../../engine/life/sea';
import {
  lightNet,
  lightShafts,
  risingBubbles,
  seaweed,
  tubeCoral,
  WEED_GREENS,
  type Weed,
} from '../../engine/life/underwater';
import { toyMaterial } from '../../engine/tsl/materials';
import { type Mood, type RenderWorld, UNDERWATER_GRADE } from '../../engine/world';
import { onTop } from './cloud-top';
import { type GroundShape, mapDiorama } from './diorama';
import type { StageCtx } from './module';
import { type StageMapEnv, startStageMap } from './stagemap';

function starfish(hex: string): Group {
  const g = new Group();
  const m = toyMaterial(hex, { finish: 'satin' });
  for (let i = 0; i < 5; i++) {
    const arm = new Mesh(ball(0.2, 14), m);
    const a = (i / 5) * Math.PI * 2;
    arm.scale.set(1.5, 0.42, 0.72);
    arm.position.set(Math.cos(a) * 0.24, 0, Math.sin(a) * 0.24);
    arm.rotation.y = -a;
    const dot = new Mesh(ball(0.045, 8), toyMaterial('#fff6e6', { finish: 'satin' }));
    dot.position.set(Math.cos(a) * 0.3, 0.075, Math.sin(a) * 0.3);
    g.add(arm, dot);
  }
  return g;
}

function scallop(hex: string): Group {
  const g = new Group();
  for (let i = 0; i < 5; i++) {
    const rib = new Mesh(ball(0.2, 12), toyMaterial(i % 2 ? '#fff2e0' : hex, { finish: 'satin' }));
    const a = -0.9 + i * 0.45;
    rib.scale.set(0.5, 0.45, 1.5);
    rib.position.set(Math.sin(a) * 0.2, 0.03, Math.cos(a) * 0.2);
    rib.rotation.y = a;
    g.add(rib);
  }
  return g;
}

export interface ReefLook {
  shape: GroundShape;
  ground: string;
  /** Colours of the corals round the place. */
  corals: readonly string[];
  fish: readonly [string, string];
}

/** Past the play place the bed fades into the blue. */
const HAZE = { fogNear: 19, fogFar: 38 } as const;

/** Five waters, light to deep (never dark, D69): morning, noon, green shallows, lilac evening, deep blue. */
export const REEF_MOODS: readonly Mood[] = [
  { sky: { top: '#8fe6f5', bottom: '#3aa9d6' }, sun: '#fff3d6', ...HAZE },
  { sky: { top: '#7fdcf2', bottom: '#2f9fd0' }, sun: '#fff0cc', ...HAZE },
  { sky: { top: '#96ecd8', bottom: '#38a9b4' }, sun: '#fff6da', ...HAZE },
  { sky: { top: '#a9b4f5', bottom: '#5f7fd0' }, sun: '#ffe9d6', sunI: 2.2, ...HAZE },
  { sky: { top: '#6fc3f0', bottom: '#2c7fc0' }, sun: '#eaf6ff', sunI: 2.3, ...HAZE },
];

const RADIUS = 7;
/** Seconds the fish swim round a right answer. */
const CHEER_S = 2.6;
const ring = new Vector3();

export function reefStage(
  world: RenderWorld,
  root: Group,
  ctx: StageCtx,
  seed: string,
  looks: readonly ReefLook[],
): StageMapEnv & { look: ReefLook; cheer(at: { x: number; z: number }): void } {
  const env = startStageMap(world, root, ctx, REEF_MOODS, null, UNDERWATER_GRADE);
  const look = looks[env.map] as ReefLook;
  const low = world.tier === 'low';
  const rng = createRng(`reef:${seed}:${env.map}`);
  const flow = uniform(0);
  root.add(mapDiorama(look.shape, look.ground, RADIUS, undefined, 'reef'));

  const statics = new Group();
  root.add(statics);
  const put = (g: Object3D, x: number, y: number, z: number, into: Group = statics) => {
    g.position.set(x, y, z);
    g.rotation.y = rng.float() * 6;
    g.traverse((m) => {
      if (m instanceof Mesh) {
        m.castShadow = y > -1;
        m.receiveShadow = true;
      }
    });
    into.add(g);
  };
  const hue = (k: number) => look.corals[k % look.corals.length] as string;
  // small corals along the top's back edge, where its shape ends
  const on = onTop(look.shape, RADIUS, 0.7);
  for (let k = 0; k < 9; k++) {
    const a = Math.PI * (1.08 + (k / 8) * 0.84) + (rng.float() - 0.5) * 0.1;
    let r = 3;
    while (on(Math.cos(a) * (r + 0.1), Math.sin(a) * (r + 0.1)) && r < 9) r += 0.1;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    if (k % 3 === 2) {
      const rock = new Mesh(
        blob(0.42 + rng.float() * 0.2, rng, 0.2, 3),
        toyMaterial('#9fc0c6', { finish: 'satin' }),
      );
      rock.scale.y = 0.7;
      put(rock, x, 0.1, z);
    } else put(branchCoral(0.75 + rng.float() * 0.4, hue(k), k), x, 0, z);
  }
  // the bed behind and beside: bigger corals and tubes, thinning out into the blue
  for (let k = 0; k < (low ? 14 : 28); k++) {
    const a = Math.PI * (0.92 + ((k * 0.618) % 1) * 1.16);
    const r = 9 + (k % 6) * 1.7 + rng.float();
    const [x, z] = [Math.cos(a) * r * 1.15, Math.sin(a) * r];
    put(k % 2 ? tubeCoral(hue(k + 1)) : branchCoral(1.3 + rng.float() * 0.9, hue(k), k), x, -1.15, z);
  }
  // starfish and scallops on the sand's front corners, clear of the middle where the answers stand (v3.2)
  [0.1, 0.2, 0.3, 0.7, 0.8, 0.9].forEach((f, k) => {
    const a = Math.PI * f + (rng.float() - 0.5) * 0.06;
    let r = 3;
    while (on(Math.cos(a) * (r + 0.4), Math.sin(a) * (r + 0.4)) && r < 9) r += 0.1;
    // each its own thing, not part of the batch: a child can press them (v4.0)
    put(
      bakeParts(k % 2 ? scallop(hue(k)) : starfish(k % 4 ? '#ffb04d' : '#ff8fa3')),
      Math.cos(a) * r,
      0.05,
      Math.sin(a) * r,
      root,
    );
  });
  mergeStatic(markStatic(statics), { colors: true });

  const weeds: Weed[] = [];
  for (let k = 0; k < (low ? 7 : 13); k++) {
    const a = Math.PI * (0.95 + ((k * 0.382) % 1) * 1.1);
    const r = 8.2 + (k % 4) * 1.1;
    for (let j = 0; j < 5; j++)
      weeds.push({
        x: Math.cos(a) * r * 1.1 + (rng.float() - 0.5) * 1.1,
        z: Math.sin(a) * r + (rng.float() - 0.5) * 0.9,
        y: -1.15,
        h: 1.9 + rng.float() * 1.3,
        hex: rng.pick(WEED_GREENS),
      });
  }
  const weed = seaweed(weeds, flow);
  root.add(weed.mesh);

  // a few pebbles and shells on the sand, near the rim only
  const shells = new InstancedMesh(ball(0.13, 10), toyMaterial('#fff2e0', { finish: 'satin' }), 26);
  const m4 = new Matrix4();
  for (let i = 0; i < shells.count; i++) {
    const a = (i / shells.count) * Math.PI * 2 + rng.float() * 0.2;
    let r = 3;
    while (on(Math.cos(a) * (r + 0.1), Math.sin(a) * (r + 0.1)) && r < 9) r += 0.1;
    const s = 0.7 + rng.float() * 0.8;
    m4.makeScale(s * 1.3, s * 0.5, s).setPosition(Math.cos(a) * r, 0.02, Math.sin(a) * r);
    shells.setMatrixAt(i, m4);
  }
  shells.receiveShadow = true;
  root.add(shells);

  if (!low)
    root.add(
      lightNet(flow, { r: look.shape === 'flower' ? 4.6 : 6.2, y: 0.012 }, { from: 7.6, to: 24, y: -1.12 }),
    );
  const shafts = lightShafts({ flow });
  root.add(shafts);
  const bubbles = risingBubbles(
    [
      { x: -6.3, z: -2.6 },
      { x: 6.4, z: -2.2 },
      { x: 2.2, z: -7.6 },
    ],
    low ? 12 : 24,
    0,
    6.5,
  );
  root.add(bubbles.mesh);

  // two little schools pass far behind, left to right and back
  const schools = (low ? [0] : [0, 1]).map((i) => {
    const g = new Group();
    const tails: Object3D[] = [];
    for (let k = 0; k < (low ? 2 : 3 - i); k++) {
      const f = reefFish(0.95 - k * 0.1, look.fish[i], i ? '#5fb8ff' : '#ffe27a');
      f.position.set(k === 1 ? 0.45 : k === 2 ? -0.4 : 0, k * 0.2 - 0.1, -k * 0.6);
      tails.push(f.userData.tail as Object3D);
      // far behind: no shadow of theirs reaches the place
      f.traverse((m) => {
        m.castShadow = false;
      });
      g.add(f);
    }
    root.add(g);
    return { g, tails, i };
  });
  // a right answer: the schools come over, swim a ring round the friend and go back; bubbles rise beside them
  const fizz = risingBubbles(
    [
      { x: -2.6, z: -1.8 },
      { x: 2.6, z: -1.8 },
    ],
    low ? 10 : 22,
    0,
    3.6,
  );
  fizz.mesh.visible = false;
  root.add(fizz.mesh);
  let cheerT = CHEER_S;
  const centre = { x: 0, z: 0 };
  let t = 3;
  const place = () => {
    const c = Math.min(1, cheerT / CHEER_S);
    // over in a third of a second, back in the last one
    const near = c >= 1 ? 0 : Math.min(1, Math.min(c / 0.14, (1 - c) / 0.3));
    const pull = near * near * (3 - 2 * near);
    fizz.mesh.visible = c < 1;
    if (c < 1) {
      fizz.place(cheerT * 2.4 + 5);
      fizz.mesh.position.set(centre.x, (c > 0.7 ? (c - 0.7) * 9 : 0) - 0.1, centre.z + 1.8);
    }
    for (const s of schools) {
      const a = t * 0.11 + s.i * 2.6;
      s.g.position.set(Math.sin(a) * 9.5, 1.5 + s.i * 1.5 + Math.sin(t * 0.7 + s.i) * 0.2, -9.5 - s.i * 2);
      s.g.rotation.y = Math.cos(a) > 0 ? Math.PI / 2 : -Math.PI / 2;
      if (pull > 0) {
        const r = cheerT * 4.4 + s.i * Math.PI;
        s.g.position.lerp(
          ring.set(
            // behind whatever is being cheered: a fish in front hid its number (V3 7.3)
            centre.x + Math.sin(r) * 2.9,
            2.3 + Math.sin(r * 2 + s.i) * 0.25,
            centre.z - 2 + Math.cos(r) * 1.1,
          ),
          pull,
        );
        s.g.rotation.y = r + Math.PI / 2;
      }
      s.g.scale.setScalar(1 + pull * 0.35);
      s.tails.forEach((f, k) => {
        f.rotation.y = Math.sin(t * 7 + k * 1.4) * 0.45;
      });
    }
  };
  bubbles.place(t);
  place();
  return {
    ...env,
    look,
    cheer(at) {
      if (ctx.reducedMotion) return;
      centre.x = at.x;
      centre.z = at.z;
      cheerT = 0;
    },
    update(dt) {
      env.update(dt);
      if (ctx.reducedMotion) return;
      t += dt;
      cheerT += dt;
      flow.value = t;
      bubbles.place(t);
      place();
    },
    dispose() {
      weed.low.dispose();
      env.dispose();
    },
  };
}
