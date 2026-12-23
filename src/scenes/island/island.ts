/**
 * Hub scene (SPEC §10): round toy island, 8 stage portals in 3 zones, growth tree, buildings.
 * Selection by tap/click (big hit proxies), arrow keys, or gamepad; camera dollies to the selection.
 */

import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { reflector } from 'three/tsl';
import {
  type BufferGeometry,
  type Camera,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicNodeMaterial,
  type Object3D,
  Plane,
  Quaternion,
  Raycaster,
  Shape,
  Vector2,
  Vector3,
} from 'three/webgpu';
import type { SeasonId } from '../../domain/festival';
import { DECOR, DECOR_PER_ISLAND, type DecorId } from '../../domain/meta';
import { createRng } from '../../domain/rng/rng';
import { ISLAND_STAGES, type IslandId, STAGE_GROUP, type StageId } from '../../domain/stage/types';
import { ContactShadows } from '../../engine/fx/contact-shadows';
import { Spring } from '../../engine/fx/juice';
import { SightFade } from '../../engine/fx/occlusion';
import { MIRROR_LAYER, mirrorBig, pruneShadowCasters } from '../../engine/geo/budget';
import { createMeadow } from '../../engine/geo/meadow';
import { bakeParts, markStatic, mergeStatic } from '../../engine/geo/merge';
import { releaseTree } from '../../engine/geo/release';
import { ball, blob, capsule, disc, ring, roundedBox, waterPlane, waterRing } from '../../engine/geo/shapes';
import { PALETTE } from '../../engine/palette';
import {
  grassMaterial,
  grassVertexMaterial,
  lawnMaterial,
  sandMaterial,
  toyMaterial,
  waterMaterial,
  woodMaterial,
} from '../../engine/tsl/materials';
import { WAVES_SEA } from '../../engine/water/waves';
import { type Grade, OPEN_SKY_GRADE, type RenderWorld, SKIES } from '../../engine/world';
import type { ActionSnapshot } from '../../infra/input/input';
import { retryImport } from '../../infra/platform/chunk';
import type { PointerInfo, SceneController } from '../common/controller';
import { type CityIsland, cityIsland } from './city-island';
import { DECOR_SIZE, DECOR_SPOT, type Decor, decorModel } from './decor';
import { createFriend } from './friend';
import { CROWN_BALLS, createGrowthTree } from './growth-tree';
import { portalModel } from './portal-models';
import { type RainbowIsland, rainbowIsland } from './rainbow-island';
import type { Fireworks, SeasonDress } from './season';
import { initWander, type Obstacle, stepWander, type WanderWorld } from './wander';

const ZONE_COLOR = {
  block: PALETTE.peach,
  collect: PALETTE.sky,
  together: PALETTE.lavender,
  rainbow: '#ffc4e1',
  city: '#ffe08a',
} as const;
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
/** Portal angles: block (left), collect (front-right), together (back). */
const ANGLES: Record<StageId, number> = {
  bomb: 200,
  zombie: 230,
  fishing: 280,
  slime: 315,
  escape: 350,
  pizza: 50,
  cardbattle: 95,
  race: 140,
  // 무지개 섬 (D64, D70): eight portals every 45°, the first one facing the boat landing
  frog: 270,
  scale: 315,
  fruit: 0,
  bubble: 45,
  train: 90,
  bee: 135,
  castle: 180,
  rocket: 225,
  // 구름 도시 (V2 7.3): four portals every 90°, the first one facing the boat landing
  elevator: 270,
  coins: 0,
  kangaroo: 90,
  parcel: 180,
};
/** Where the boat waits in the sea, per island (between portals, so it never hides one). */
const BOAT_ANGLE: Record<IslandId, number> = { 1: 117, 2: 247.5, 3: 225 };
/** Move angle `a` (radians) to 16° beside the nearest portal angle when it lies within 14° of it. */
export function clearOfPortals(a: number, portalAngles: readonly number[]): number {
  const near = (14 * Math.PI) / 180;
  const side = (16 * Math.PI) / 180;
  for (const p of portalAngles) {
    const d = Math.atan2(Math.sin(a - p), Math.cos(a - p));
    if (Math.abs(d) < near) return p + (d < 0 ? -side : side);
  }
  return a;
}
const WING_V = 0.35;
/** Draw budget (V3 1.4): the least size (world radius) that still casts a shadow / shows in the sea mirror. */
const SHADOW_MIN_R = 0.45;
const MIRROR_MIN_R = 1.0;
/** The rainbow over the island: its size and how far behind the island's centre it stands. */
const BOW_SCALE = 0.62;
const BOW_BACK = 4.4;
const RAINBOW_TAIL = ['#ff6f91', '#ffa94d', '#ffd84d', '#7ee08a', '#4fc3ff', '#9f8cff'] as const;
/** The hub's UI boxes that floating friends hide behind (V3 1.3), and the margin round them in CSS px. */
const UI_PANELS = '.hub-overlay .pill, .hub-overlay .card, .hub-overlay button';
const UI_PAD_PX = 28;
/** Cloud banks sit this far out, far beyond the camera's orbit (r ≤ 13), so they never block the view. */
export const CLOUD_R = 44;
/** How far out the boat waits: the sand rim is r 7.2, the hull is ±0.55 wide (side-on). */
const BOAT_R = 8.15;
/** Each island's own look: sand, grass, the tree's crown. */
const LOOK: Record<IslandId, { sand: string; grass: string; crown: string; houses: boolean }> = {
  1: { sand: PALETTE.sand, grass: '#7cc96f', crown: '#5fb86c', houses: true },
  2: { sand: '#ffe0ef', grass: '#9fe3c4', crown: '#ffb3d1', houses: false },
  3: { sand: '#f3f0ff', grass: '#bfe6a8', crown: '#ffd27a', houses: false },
};

export interface IslandOptions {
  selected: StageId;
  /** One growth stage (0–3) per skill on the number tree (V3 3.3). */
  growth: readonly number[];
  /** Which island to build (default the first). */
  island?: IslandId;
  /** The boat in the sea was tapped (hub: sail to the other island, or say how to open it). */
  onBoat?(): void;
  reducedMotion: boolean;
  /** Title / placement backdrop: slow camera sway, no selection, the monster friend on the beach. */
  showcase?: boolean;
  onSelect(stage: StageId): void;
  onEnter(stage: StageId): void;
  /** The roaming monster friend was tapped (hub: feed it). */
  onFriend?(): void;
  /** The number tree was tapped (hub: open it). */
  onTree?(): void;
}

/** What the child has earned so far, as the island shows it. */
export interface IslandMeta {
  /** Best stars per stage → pennants beside its portal. */
  stars: Partial<Record<StageId, number>>;
  /** How many decorations are open (in `DECOR` order). */
  decor: number;
  /** 0 baby, 1 child, 2 grown. */
  friendStage: 0 | 1 | 2;
  /** The festival outfit the island wears (V3 3.5), or null for its own look. */
  season: SeasonId | null;
}

export interface IslandController extends SceneController {
  /** Showcase only: the monster friend reacts to an answer. */
  cheer(ok: boolean): void;
  select(stage: StageId): void;
  setGrowth(stages: readonly number[]): void;
  /** Hub: show earned stars, decorations and the friend's size (new decorations pop in with sparkles). */
  setMeta(meta: IslandMeta): void;
  /** Hub: the friend got a snack. */
  feed(): void;
  /** Hub: fireworks over the island (a number festival opens, V3 3.5). */
  festival(): void;
  portalScreenPos(stage: StageId): { x: number; y: number };
}

/** Ease `from` toward `to` around the island's axis: the shortest turn, then distance and height. */
function orbitLerp(from: Vector3, to: Vector3, k: number) {
  const a0 = Math.atan2(from.z, from.x);
  const a1 = Math.atan2(to.z, to.x);
  let d = a1 - a0;
  d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
  const r0 = Math.hypot(from.x, from.z);
  const r1 = Math.hypot(to.x, to.z);
  // near the axis the angle means little: plain ease there
  if (r0 < 0.5 || r1 < 0.5) {
    from.lerp(to, k);
    return;
  }
  const a = a0 + d * k;
  const r = r0 + (r1 - r0) * k;
  from.set(Math.cos(a) * r, from.y + (to.y - from.y) * k, Math.sin(a) * r);
}

export function createIsland(world: RenderWorld, opts: IslandOptions): IslandController {
  const islandId: IslandId = opts.island ?? 1;
  /** The rainbow island's own rainbow (the first island earns its rainbow as a decoration). */
  let decorBow: Decor | null = null;
  const look = LOOK[islandId];
  const rng = createRng(islandId === 1 ? 'island' : `island-${islandId}`);
  const root = new Group();
  root.name = 'island';
  world.scene.add(root);
  world.setGround(0.25, 6.6);
  const hour = new Date().getHours();
  world.setSky(hour >= 19 || hour < 6 ? SKIES.night : hour >= 17 ? SKIES.sunset : SKIES.day);
  // the pastel islands (rainbow, cloud city) take the open-sky look their stages have (V3 4.6), so they do not
  // wash out to white; an own copy, so leaving takes off only this hub's grade, never a stage's
  // (D93: under the new tone curve all three hubs looked a stop duller than the games, so each is lifted)
  const grade: Grade =
    islandId === 1
      ? { exposure: 1.18, sun: 1.12, hemi: 1.15, env: 1.05, fog: 1, sky: 0 }
      : { ...OPEN_SKY_GRADE, exposure: 1.22, sun: 1.04, hemi: 1.05, env: 0.9 };
  world.setGrade(grade, true);

  // ground
  // sea: Gerstner swell + sky reflection + sun glints; shallow turquoise near the beach
  // high tiers: a live mirror of the island in the swell (renders the scene once more at low resolution)
  const rich = world.governor.tier === 'high' || world.governor.tier === 'ultra';
  const mirror = rich ? reflector({ resolutionScale: 0.4, bounces: false }) : undefined;
  const sea = new Mesh(waterPlane(22, 96), waterMaterial('#0b5f86', '#2fb4cc', 22, WAVES_SEA, true, mirror));
  if (mirror) {
    // the mirror only sees the island's big shapes (V3 1.4): at 0.4 resolution under the swell small props do
    // not show, and each one cost a draw in the mirror pass. Its camera is a clone of the main one made on the
    // first frame; it is put on the mirror layer, and the lights join that layer so it is still lit.
    const base = mirror.reflector as unknown as {
      getVirtualCamera(c: Camera): Camera;
      updateBefore(frame: unknown): unknown;
    };
    const getCam = base.getVirtualCamera.bind(base);
    base.getVirtualCamera = (c) => {
      const v = getCam(c);
      v.layers.set(MIRROR_LAYER);
      return v;
    };
    // the sun's shadow map is drawn once per camera per frame: the mirror's camera would draw it all again.
    // It reuses the map the main view draws (the mirror is blurry and wavy; nobody sees a frame's lag).
    const renderMirror = base.updateBefore.bind(base);
    base.updateBefore = (frame) => {
      const sh = world.sun.shadow;
      const auto = sh.autoUpdate;
      sh.autoUpdate = false;
      try {
        return renderMirror(frame);
      } finally {
        sh.autoUpdate = auto;
      }
    };
    world.sun.layers.enable(MIRROR_LAYER);
    world.hemi.layers.enable(MIRROR_LAYER);
    // the mirror plane is the target's XY plane: lay it flat on the water
    mirror.target.rotateX(-Math.PI / 2);
    sea.add(mirror.target);
  }
  sea.position.y = -0.55;
  sea.receiveShadow = true;
  sea.userData.noMirror = true; // the mirror is the water: it never shows the water itself
  root.add(sea);
  // far sea to the horizon: same material (flat beyond the wave radius), 1/40 of the vertices
  const farSea = new Mesh(waterRing(22, 140), sea.material);
  farSea.position.y = sea.position.y;
  farSea.userData.noMirror = true;
  root.add(farSea);
  const base = new Mesh(disc(7.2, 1.4, 96), sandMaterial(look.sand));
  base.position.y = -0.7;
  base.receiveShadow = true;
  root.add(markStatic(base));
  const grass = new Mesh(disc(6.6, 0.3, 128), lawnMaterial(look.grass));
  grass.position.y = 0.1;
  grass.receiveShadow = true;
  // not part of the static batch: a festival outfit gives the lawn another colour (it was a draw of its own anyway)
  root.add(grass);

  // zone paths (coloured stepping stones toward each portal)
  const portals = new Map<StageId, { group: Group; ring: Mesh; spring: Spring; pos: Vector3 }>();
  const proxies: Object3D[] = [];
  for (const id of ISLAND_STAGES[islandId]) {
    const a = (ANGLES[id] * Math.PI) / 180;
    const pos = new Vector3(Math.cos(a) * 4.7, 0.25, Math.sin(a) * 4.7);
    const g = new Group();
    g.position.copy(pos);
    g.lookAt(0, 0.25, 0);
    g.rotateY(Math.PI);
    // the rainbow island's pedestals and stepping stones go round in rainbow order (V3 1.3): all one pink, they
    // sank into the pink-and-mint ground and the island read as the first one repainted
    const zone =
      islandId === 2
        ? (RAINBOW_PEDESTALS[ISLAND_STAGES[2].indexOf(id) % RAINBOW_PEDESTALS.length] as string)
        : ZONE_COLOR[STAGE_GROUP[id]];
    const pedestal = new Mesh(disc(0.85, 0.3), toyMaterial(zone));
    pedestal.position.y = 0.15;
    pedestal.receiveShadow = true;
    pedestal.castShadow = true;
    markStatic(pedestal);
    const model = portalModel(id);
    model.position.y = 0.3;
    const sel = new Mesh(ring(0.98, 0.07), toyMaterial(PALETTE.sun, { rimStrength: 0.6 }));
    sel.rotation.x = Math.PI / 2;
    sel.position.y = 0.32;
    sel.visible = false;
    g.add(pedestal, model, sel);
    // invisible, generous hit proxy (≥ 64 px on a 1080p screen)
    const proxyMat = new MeshBasicNodeMaterial({ transparent: true, opacity: 0, depthWrite: false });
    const proxy = new Mesh(new CylinderGeometry(1.25, 1.25, 2.2, 12), proxyMat);
    proxy.position.y = 0.9;
    proxy.layers.set(1); // pointer-only layer: never rendered
    proxy.userData.stage = id;
    g.add(proxy);
    proxies.push(proxy);
    for (let s = 1; s <= 3; s++) {
      const stone = new Mesh(disc(0.22, 0.08, 16), toyMaterial(zone, { finish: 'satin' }));
      stone.position.set(Math.cos(a) * (4.7 - s * 0.85), 0.28, Math.sin(a) * (4.7 - s * 0.85));
      stone.receiveShadow = true;
      root.add(markStatic(stone));
    }
    root.add(g);
    portals.set(id, { group: model, ring: sel, spring: new Spring(0, 160, 10), pos });
  }

  // growth tree (centre): trunk + crown; what each skill grew hangs on it (SPEC §12.2)
  const tree = new Group();
  {
    // a gently tapered, slightly leaning trunk with root flares and two branches up into the crown (D66)
    const tg = new CylinderGeometry(0.2, 0.34, 1.7, 20, 8);
    const tp = tg.getAttribute('position');
    for (let i = 0; i < tp.count; i++) {
      const k = (tp.getY(i) + 0.85) / 1.7; // 0 at the foot → 1 at the top
      tp.setX(i, tp.getX(i) + Math.sin(k * Math.PI * 0.9) * 0.07);
      tp.setZ(i, tp.getZ(i) - k * k * 0.05);
    }
    tg.computeVertexNormals();
    const bark = woodMaterial('#8a5a3c');
    const trunk = new Mesh(tg, bark);
    trunk.position.y = 1.0;
    trunk.castShadow = true;
    tree.add(markStatic(trunk));
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + 0.4;
      const flare = new Mesh(new CylinderGeometry(0.04, 0.13, 0.55, 10), bark);
      flare.position.set(Math.cos(a) * 0.3, 0.3, Math.sin(a) * 0.3);
      flare.rotation.set(Math.sin(a) * 1.05, 0, -Math.cos(a) * 1.05);
      flare.castShadow = true;
      tree.add(markStatic(flare));
    }
    for (const [a, tilt, len] of [
      [0.6, 0.75, 0.8],
      [3.6, 0.65, 0.7],
    ] as const) {
      const br = new Mesh(new CylinderGeometry(0.06, 0.11, len, 10), bark);
      br.position.set(Math.cos(a) * len * 0.3, 1.65 + len * 0.35, Math.sin(a) * len * 0.3);
      br.rotation.set(Math.sin(a) * tilt, 0, -Math.cos(a) * tilt);
      br.castShadow = true;
      tree.add(markStatic(br));
    }
  }
  let leavesMesh: Mesh | null = null;
  // the crown: a cluster of soft leaf balls in three close shades, not one lump (D66)
  const crown = new Group();
  crown.position.y = 2.25;
  {
    const treeRng = createRng(islandId === 1 ? 'island-tree' : `island-${islandId}-tree`);
    const shade = (dl: number) => `#${new Color(look.crown).offsetHSL(0, 0, dl).getHexString()}`;
    // all leaf balls are one vertex-coloured mesh: one draw (and one shadow, one mirror draw) instead of seven
    // (V3 1.4)
    const parts: BufferGeometry[] = [];
    const c = new Color();
    CROWN_BALLS.forEach(([x, y, z, r, dl], i) => {
      // the first ball keeps the island's own random stream, so the rest of the island stays where it was
      const src = i === 0 ? blob(r, rng, 0.15) : blob(r, treeRng, 0.16, 3);
      const geo = (src.index ? src.toNonIndexed() : src.clone()) as BufferGeometry;
      src.dispose();
      for (const name of Object.keys(geo.attributes))
        if (name !== 'position' && name !== 'normal') geo.deleteAttribute(name);
      geo.translate(x, y, z);
      c.set(shade(dl));
      const n = geo.getAttribute('position').count;
      const col = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) col.set([c.r, c.g, c.b], k * 3);
      geo.setAttribute('color', new Float32BufferAttribute(col, 3));
      parts.push(geo);
    });
    const leaves = mergeGeometries(parts, false);
    for (const g of parts) g.dispose();
    if (leaves) {
      const m = new Mesh(leaves, grassVertexMaterial());
      m.castShadow = true;
      m.receiveShadow = true;
      crown.add(m);
      leavesMesh = m;
    }
  }
  tree.add(crown);
  // a leaf, a blossom or a fruit per skill, breathing with the crown (one draw call)
  const growth = createGrowthTree();
  growth.set(opts.growth);
  crown.add(growth.mesh);
  root.add(tree);
  if (!opts.showcase) {
    // the crown itself and the trunk, no wider: a portal seen beside the tree must stay easy to press
    const mat = new MeshBasicNodeMaterial({ transparent: true, opacity: 0, depthWrite: false });
    for (const [geo, y] of [
      [ball(1.15, 12), 2.3],
      [new CylinderGeometry(0.4, 0.4, 1.6, 8), 1.0],
    ] as const) {
      const proxy = new Mesh(geo, mat);
      proxy.position.y = y;
      proxy.layers.set(1);
      proxy.userData.tree = true;
      tree.add(proxy);
      proxies.push(proxy);
    }
  }

  // buildings (M7/M8 content later): museum, shop, board, home, parent door
  const buildings: [number, string, number][] = [
    [20, PALETTE.lavender, 0.9],
    [-25, PALETTE.peach, 0.75],
    [170, PALETTE.sky, 0.7],
    [255, PALETTE.mint, 0.8],
  ];
  // everything the friend has to walk round (its little brain gets this list — see wander.ts)
  const obstacles: Obstacle[] = [{ x: 0, z: 0, r: 1.15, interesting: true }];
  for (const p of portals.values()) obstacles.push({ x: p.pos.x, z: p.pos.z, r: 0.88, interesting: true });
  for (const [deg, color, size] of look.houses ? buildings : []) {
    const a = (deg * Math.PI) / 180;
    obstacles.push({ x: Math.cos(a) * 2.6, z: Math.sin(a) * 2.6, r: size * 0.72 });
    const house = new Mesh(roundedBox(size, size * 0.9, size), toyMaterial(color, { finish: 'satin' }));
    house.position.set(Math.cos(a) * 2.6, 0.25 + size * 0.45, Math.sin(a) * 2.6);
    house.castShadow = true;
    house.receiveShadow = true;
    const roof = new Mesh(new CylinderGeometry(0, size * 0.8, size * 0.6, 4), toyMaterial(PALETTE.berry));
    roof.position.set(house.position.x, house.position.y + size * 0.75, house.position.z);
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    // a toy house, not a box: a door with a knob, two windows, a chimney and a doorstep, all facing the
    // centre of the island (where the paths meet)
    const front = new Group();
    front.position.copy(house.position);
    front.lookAt(0, house.position.y, 0);
    const half = size / 2;
    const add = (
      geo: ConstructorParameters<typeof Mesh>[0],
      mat: ConstructorParameters<typeof Mesh>[1],
      x: number,
      y: number,
      z: number,
    ) => {
      const m = new Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      front.add(markStatic(m));
      return m;
    };
    const wood = woodMaterial('#9a6a48');
    add(roundedBox(size * 0.3, size * 0.48, 0.05, 0.03), wood, 0, -size * 0.2, half + 0.02);
    add(ball(0.025, 8), toyMaterial(PALETTE.sun), size * 0.09, -size * 0.2, half + 0.06);
    for (const x of [-size * 0.3, size * 0.3]) {
      add(
        roundedBox(size * 0.2, size * 0.2, 0.04, 0.02),
        toyMaterial('#bfe9ff', { rimStrength: 0.6 }),
        x,
        size * 0.12,
        half + 0.02,
      );
      add(
        roundedBox(size * 0.24, 0.025, 0.06, 0.01),
        toyMaterial(PALETTE.white),
        x,
        size * 0.12 - size * 0.11,
        half + 0.04,
      );
    }
    add(
      roundedBox(size * 0.42, 0.06, 0.18, 0.02),
      toyMaterial('#d8cfc4', { finish: 'matte' }),
      0,
      -half + 0.03,
      half + 0.1,
    );
    add(
      roundedBox(size * 0.14, size * 0.38, size * 0.14, 0.03),
      toyMaterial('#c8553d'),
      -size * 0.22,
      size * 0.85,
      -size * 0.12,
    );
    root.add(markStatic(house), markStatic(roof), front);
  }
  const portalAngles = ISLAND_STAGES[islandId].map((id) => (ANGLES[id] * Math.PI) / 180);
  // bushes: one shared lumpy geometry, instanced with seeded scale/rotation/tint (1 draw call)
  const bushGeo = blob(0.42, rng, 0.2);
  const tmp = new Matrix4();
  const bushes = new InstancedMesh(bushGeo, grassMaterial('#ffffff'), 14);
  bushes.castShadow = true;
  bushes.receiveShadow = true;
  const q = new Quaternion();
  const tint = new Color();
  for (let i = 0; i < bushes.count; i++) {
    // never straight in front of a portal (the camera looks at each portal from outside it): a bush that
    // would land within 14° of one is nudged to 16° beside it (no extra rng draw, so the rest is unchanged)
    const a = clearOfPortals(rng.float() * Math.PI * 2, portalAngles);
    const r = 5.6 + rng.float() * 0.8;
    const sc = 0.75 + rng.float() * 0.55;
    q.setFromAxisAngle(new Vector3(0, 1, 0), rng.float() * Math.PI * 2);
    bushes.setMatrixAt(
      i,
      tmp.compose(new Vector3(Math.cos(a) * r, 0.4, Math.sin(a) * r), q, new Vector3(sc, sc * 0.85, sc)),
    );
    obstacles.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, r: 0.42 * sc });
    bushes.setColorAt(i, tint.set(i % 3 ? '#86d49a' : '#a8ebd8'));
  }
  root.add(bushes);

  // the boat between the islands (D64): bobbing in the sea by the beach, tap it to sail
  const boat = new Group();
  {
    const hull = new Mesh(capsule(0.42, 1.3), toyMaterial('#ff8a5c', { finish: 'satin' }));
    hull.rotation.z = Math.PI / 2;
    hull.scale.set(0.75, 1, 1.25);
    const deck = new Mesh(roundedBox(1.5, 0.12, 0.62, 0.05), woodMaterial('#e8b07a'));
    deck.position.y = 0.28;
    const mast = new Mesh(new CylinderGeometry(0.04, 0.05, 1.5, 8), woodMaterial('#a0643c'));
    mast.position.y = 1.0;
    // a real triangle sail whose straight edge hangs on the mast (it used to float beside it)
    const sailShape = new Shape();
    sailShape.moveTo(0.05, 0.42);
    sailShape.lineTo(0.05, 1.62);
    sailShape.quadraticCurveTo(0.42, 0.95, 0.78, 0.46);
    sailShape.lineTo(0.05, 0.42);
    const sailGeo = new ExtrudeGeometry(sailShape, {
      depth: 0.03,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 2,
      curveSegments: 10,
    });
    sailGeo.translate(0, 0, -0.015);
    const sail = new Mesh(sailGeo, toyMaterial(PALETTE.white, { finish: 'satin' }));
    const flag = new Mesh(
      roundedBox(0.3, 0.18, 0.02, 0.01),
      toyMaterial(islandId === 1 ? '#ff7fa8' : islandId === 2 ? '#4fc3ff' : '#ffd84d', { finish: 'satin' }),
    );
    flag.position.set(0.17, 1.66, 0);
    for (const m of [hull, deck, mast, sail, flag]) {
      m.castShadow = true;
      boat.add(m);
    }
    // a rainbow stripe on the hull: this boat goes to the rainbow island
    ['#ff5f7e', '#ffd23f', '#4fc3ff'].forEach((c, i) => {
      const band = new Mesh(roundedBox(1.62, 0.05, 0.9, 0.02), toyMaterial(c, { finish: 'satin' }));
      band.position.y = 0.05 - i * 0.07;
      boat.add(band);
    });
    // hull, sail, flag and stripes share one satin look; deck and mast are wood: 8 draws → 3 (V3 1.6)
    bakeParts(boat);
    const ba = (BOAT_ANGLE[islandId] * Math.PI) / 180;
    // side-on to the beach and clear of the sand rim (r 7.2): the hull no longer pokes into the island
    boat.position.set(Math.cos(ba) * BOAT_R, -0.35, Math.sin(ba) * BOAT_R);
    boat.rotation.y = -ba + Math.PI / 2;
    const boatProxy = new Mesh(
      new CylinderGeometry(1.2, 1.2, 2.4, 10),
      new MeshBasicNodeMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    );
    boatProxy.position.y = 0.9;
    boatProxy.layers.set(1);
    boatProxy.userData.boat = true;
    boat.add(boatProxy);
    if (!opts.showcase) proxies.push(boatProxy);
    root.add(boat);
  }
  // the rainbow island: a rainbow over it from the start, balloons and cloud puffs drifting round
  const floaters: { o: Object3D; y: number; ph: number }[] = [];
  const friends2: { o: Object3D; r: number; y: number; speed: number; ph: number; flap: Object3D[] }[] = [];
  /** Balloons, sheep and birds that drift into the view toward a portal turn see-through (D68). */
  const inTheWay: Object3D[] = [];
  let land: RainbowIsland | null = null;
  let city: CityIsland | null = null;
  if (islandId === 3) {
    // the toy town on a cloud (V2 7.3)
    city = cityIsland({
      portalDegs: ISLAND_STAGES[3].map((id) => ANGLES[id]),
      boatDeg: BOAT_ANGLE[3],
      calm: opts.reducedMotion,
    });
    root.add(city.group);
    obstacles.push(...city.obstacles);
  }
  if (islandId === 2) {
    // the island's own landscape: ring path, waterfall pond + rainbow bridge, candy trees (V2 4.2)
    land = rainbowIsland({
      portalDegs: ISLAND_STAGES[2].map((id) => ANGLES[id]),
      low: world.governor.tier === 'low',
      calm: opts.reducedMotion,
      emit: (at, n) => world.particles.emit('sparkle', at, n),
    });
    root.add(land.group);
    obstacles.push(...land.obstacles);
    const bow = decorModel('rainbow');
    root.add(bow.group);
    decorBow = bow;
    const colors = ['#ff7fa8', '#ffd23f', '#4fc3ff', '#7ee08a', '#c49bff'];
    // the low tier keeps fewer floating friends (V3 1.4 draw budget)
    const lowTier = world.governor.tier === 'low';
    for (let i = 0; i < 7; i++) {
      if (lowTier && i % 2) continue;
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
      root.add(b);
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
        const puff = new Mesh(
          ball(0.42 - (k % 2) * 0.08, 12),
          toyMaterial(PALETTE.white, { finish: 'matte' }),
        );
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
    root.add(banks);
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
      root.add(sheep);
      inTheWay.push(sheep);
      friends2.push({ o: sheep, r: 7.4, y: 0.9, speed: 0.12, ph: i * Math.PI, flap: [] });
    }
    // rainbow birds (V3 1.3): round body with eyes, rounded wings held up in a soft V, and a fan of rainbow
    // tail feathers, so from the side they read as birds, not little planes
    const birdColors = ['#ff7fa8', '#ffd23f', '#4fc3ff'];
    for (let i = 0; i < (lowTier ? 1 : 3); i++) {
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
      root.add(bird);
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
  }
  const batch = mergeStatic(root, { colors: true });
  root.userData.batch = batch;
  // draw budget (V3 1.4): small props cast no shadow, the sea mirror sees only big shapes
  pruneShadowCasters(root, SHADOW_MIN_R);
  if (mirror) mirrorBig(root, MIRROR_MIN_R);
  // every portal and the tree stay in clear view; anything floating in the near foreground fades too (D69)
  // …and so does anything that drifts behind a HUD pill, a button or the stage card on screen (V3 1.3): a bird
  // over the rank bar or a balloon on the card's corner read as part of the UI. Fully hidden, not a ghost.
  const uiRects: { l: number; t: number; r: number; b: number }[] = [];
  let uiAge = 1;
  const ndc = new Vector3();
  const behindUi = (p: Vector3) => {
    if (!uiRects.length) return 0;
    ndc.copy(p).project(world.camera);
    if (ndc.z > 1) return 0;
    const cv = world.renderer.domElement.getBoundingClientRect();
    const x = cv.left + ((ndc.x + 1) / 2) * cv.width;
    const y = cv.top + ((1 - ndc.y) / 2) * cv.height;
    const pad = UI_PAD_PX;
    return uiRects.some((r) => x > r.l - pad && x < r.r + pad && y > r.t - pad && y < r.b + pad) ? 1 : 0;
  };
  const readUi = () => {
    uiRects.length = 0;
    if (typeof document === 'undefined') return;
    for (const el of document.querySelectorAll(UI_PANELS)) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) uiRects.push({ l: r.left, t: r.top, r: r.right, b: r.bottom });
    }
  };
  const sight = inTheWay.length
    ? new SightFade(inTheWay, {
        radius: 1.0,
        near: 3.5,
        minAlpha: 0,
        front: { halfDeg: 30, tMax: 0.55 },
        screen: behindUi,
      })
    : null;
  const sightTargets = [
    new Vector3(),
    new Vector3(0, 2.2, 0),
    ...[...portals.values()].map((p) => p.pos.clone().setY(0.9)),
  ];

  // a stage from the other island was picked last: start on this island's first portal
  let selected: StageId = portals.has(opts.selected)
    ? opts.selected
    : (ISLAND_STAGES[islandId][0] as StageId);
  let t = 0;
  const camPos = new Vector3();
  const camLook = new Vector3();
  const wantPos = new Vector3();
  const wantLook = new Vector3();

  const applySelection = (id: StageId) => {
    selected = id;
    for (const [sid, p] of portals) p.ring.visible = sid === id && !opts.showcase;
    portals.get(id)?.spring.impulse(4);
  };
  applySelection(selected);
  // decorations: built when first opened
  const decor = new Map<DecorId, Decor>();
  let decorShown = -1;
  const friend = createFriend();
  // hub: a tap target on the roaming friend
  const friendProxy = new Mesh(
    new CylinderGeometry(0.9, 0.9, 1.8, 10),
    new MeshBasicNodeMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  friendProxy.position.y = 0.8;
  friendProxy.layers.set(1);
  friendProxy.userData.friend = true;
  let friendSize = 0.75;
  const friendRay = new Raycaster();
  const friendNdc = new Vector2();
  const friendGround = new Plane(new Vector3(0, 1, 0), -0.3);
  const friendHit = new Vector3();
  friend.group.position.set(3.9, 0.25, 5.0);
  root.add(friend.group);
  pruneShadowCasters(friend.group, SHADOW_MIN_R);
  // low tier (V3 1.4): nothing on the island casts into the sun's shadow map (its pass cost as many draws as
  // the island), soft discs instead. The sun itself keeps `castShadow`: flipping it changes every material's
  // lighting cache key, and the renderer kept one compiled copy per flip pinning a whole old stage (V3 6.1).
  const contact = new ContactShadows(12);
  contact.add(new Vector3(0, 0, 0), 1.8, 0.27);
  for (const p of portals.values()) contact.add(p.pos, 0.62, 0.31);
  contact.add(friend.group, 0.55, 0.27);
  root.add(contact.mesh);
  let lowShadows: boolean | null = null;
  let castAge = 0;
  /** Low: every caster stops casting (remembered in userData); back up a tier: they cast again. */
  const applyCast = (low: boolean) =>
    root.traverse((o) => {
      if (!(o as Mesh).isMesh) return;
      if (low && o.castShadow) {
        o.userData.hubCast = true;
        o.castShadow = false;
      } else if (!low && o.userData.hubCast) {
        o.castShadow = true;
        o.userData.hubCast = undefined;
      }
    });
  const shadowTier = (dt = 0) => {
    const low = world.governor.tier === 'low';
    castAge += dt;
    // decorations and friends added later are caught on the next sweep (once a second)
    if (low === lowShadows && !(low && castAge > 1)) return;
    castAge = 0;
    lowShadows = low;
    applyCast(low);
    contact.mesh.visible = low;
  };
  shadowTier();
  // swaying meadow over the lawn (V3 1.2): clear of the tree, portals, their stepping stones, houses, bushes
  // and (islands 2·3) the ring path round the portals
  const meadowRng = createRng(`meadow-${islandId}`);
  const bare = obstacles.map((ob) => ({ x: ob.x, z: ob.z, r: ob.r + 0.22 }));
  for (const id of ISLAND_STAGES[islandId]) {
    const a = (ANGLES[id] * Math.PI) / 180;
    for (let s = 1; s <= 3; s++)
      bare.push({ x: Math.cos(a) * (4.7 - s * 0.85), z: Math.sin(a) * (4.7 - s * 0.85), r: 0.38 });
  }
  const meadow = createMeadow({
    inner: 1.3,
    outer: 6.35,
    y: 0.25,
    tier: world.governor.tier,
    grass:
      islandId === 2
        ? ['#7fd8a8', '#9be6be', '#6ccb98']
        : islandId === 3
          ? ['#9fd884', '#b4e391']
          : ['#5fbf58', '#78cc62', '#52b04e'],
    flowers: ['#ffffff', '#ffd23f', '#ff9ec4', '#c49bff'],
    avoid: bare,
    ...(islandId === 1 ? {} : { bareRings: [{ r: 4.7, w: 0.36 }] }),
    rand: () => meadowRng.float(),
    still: opts.reducedMotion,
  });
  root.add(meadow.tufts, meadow.flowers);
  // ── festival outfit (V3 3.5): put on and taken off while the island is up; its code is fetched on first use
  let season: SeasonId | null = null;
  let dress: SeasonDress | null = null;
  let gone = false;
  const ownCrown = (leavesMesh as Mesh | null)?.geometry.getAttribute('color')?.array.slice() ?? null;
  const ownBush = bushes.instanceColor?.array.slice() ?? null;
  const ownBlade = meadow.tufts.instanceColor?.array.slice() ?? null;
  const undress = () => {
    if (!dress) return;
    for (const ob of dress.obstacles) obstacles.splice(obstacles.indexOf(ob), 1);
    releaseTree(dress.group);
    dress = null;
  };
  const wear = async (want: SeasonId | null) => {
    if (want === season) return;
    season = want;
    const mod = want ? await retryImport(() => import('./season')) : null;
    if (gone || season !== want) return; // left the island, or changed again while the code was coming
    undress();
    const l = mod && want ? mod.seasonLook(want, islandId) : null;
    delete grass.userData.fullMaterial;
    grass.material = lawnMaterial(l?.ground ?? look.grass);
    const c = new Color();
    const crownGeo = (leavesMesh as Mesh | null)?.geometry;
    const cc = crownGeo?.getAttribute('color');
    if (crownGeo && cc && ownCrown) {
      const up = crownGeo.getAttribute('normal');
      const base = new Color(look.crown);
      const to = new Color(l?.crown ?? look.crown);
      const snow = new Color('#ffffff');
      for (let i = 0; i < cc.count; i++) {
        // keep each leaf ball's own shade: only the colour under it changes
        c.fromArray(ownCrown as Float32Array, i * 3);
        if (l?.crown) {
          const k = (c.r + c.g + c.b) / (base.r + base.g + base.b);
          c.copy(to).multiplyScalar(k);
        } else if (l) c.lerp(snow, Math.min(1, Math.max(0, (up.getY(i) - 0.1) * 2.4)));
        cc.setXYZ(i, c.r, c.g, c.b);
      }
      cc.needsUpdate = true;
    }
    if (bushes.instanceColor && ownBush) {
      for (let i = 0; i < bushes.count; i++) {
        if (l) c.set(l.bush[i % l.bush.length] as string);
        else c.fromArray(ownBush as Float32Array, i * 3);
        bushes.setColorAt(i, c);
      }
      bushes.instanceColor.needsUpdate = true;
    }
    if (meadow.tufts.instanceColor && ownBlade) {
      const to = l && new Color(l.blade);
      for (let i = 0; i < meadow.tufts.count; i++) {
        c.fromArray(ownBlade as Float32Array, i * 3);
        if (to) c.lerp(to, 0.8);
        meadow.tufts.setColorAt(i, c);
      }
      meadow.tufts.instanceColor.needsUpdate = true;
    }
    if (mod && want) {
      const low = world.governor.tier === 'low';
      dress = mod.createSeasonDress({
        season: want,
        // …and the places of decorations still to come
        taken: [
          ...bare,
          ...obstacles,
          ...DECOR.slice((islandId - 1) * DECOR_PER_ISLAND, islandId * DECOR_PER_ISLAND).map((id) => {
            const [deg, r] = DECOR_SPOT[id];
            const a = (deg * Math.PI) / 180;
            return { x: Math.cos(a) * r, z: Math.sin(a) * r, r: DECOR_SIZE[id] };
          }),
        ],
        portalAngles,
        rng: createRng(`season-${islandId}-${want}`),
        low,
        calm: opts.reducedMotion,
      });
      root.add(dress.group);
      obstacles.push(...dress.obstacles);
      pruneShadowCasters(dress.group, SHADOW_MIN_R);
      if (mirror) mirrorBig(dress.group, MIRROR_MIN_R);
    }
    world.applyMaterialTier();
  };
  let fire: Fireworks | null = null;
  const strollWorld: WanderWorld = { obstacles, edge: 5.7, body: 0.5, focus: null };
  const strollRng = createRng('friend-stroll');
  const stroll = initWander(strollWorld, strollRng, 2.4, 3.2);
  let strollMode = stroll.mode;
  let walkPhase = 0;
  const gaze = new Vector3();
  if (opts.showcase) for (const p of portals.values()) p.ring.visible = false;
  else {
    friend.group.add(friendProxy);
    proxies.push(friendProxy);
  }
  const UP = new Vector3(0, 1, 0);
  /** Drag-to-turn: yaw added to the selected portal's view while a pointer drags (radians). */
  let dragYaw = 0;
  let drag: {
    x: number;
    moved: boolean;
    id: StageId | undefined;
    friend: boolean;
    boat: boolean;
    tree: boolean;
  } | null = null;
  /** The crown bounces when the tree is tapped. */
  const treeSpring = new Spring(0, 160, 10);
  const DRAG_START = 0.03; // NDC: less than this is a tap
  const TURN = 2.2; // radians per full screen width

  const target = () => {
    if (opts.showcase) {
      const a = opts.reducedMotion ? 0 : Math.sin(t * 0.12) * 0.18;
      wantPos.set(Math.sin(a) * 12.5, 5.2, Math.cos(a) * 12.5);
      wantLook.set(0, 1.1, 2.2);
      return;
    }
    const p = portals.get(selected)?.pos ?? new Vector3();
    const dir = p.clone().setY(0).normalize();
    // portrait (phones): the info card fills the lower half, so aim lower and come closer — the picked
    // portal then sits in the clear upper part of the screen
    const narrow = world.camera.aspect < 1;
    wantLook.set(p.x * 0.6, narrow ? -3.2 : 1.0, p.z * 0.6);
    wantPos.copy(dir.multiplyScalar(narrow ? 11.5 : 13)).setY(narrow ? 7.4 : 8.2);
    if (!opts.reducedMotion) wantPos.applyAxisAngle(UP, Math.sin(t * 0.1) * 0.05);
    // dragging turns the whole view round the island (released: it settles on the nearest portal)
    if (dragYaw !== 0) {
      wantPos.applyAxisAngle(UP, dragYaw);
      wantLook.applyAxisAngle(UP, dragYaw);
    }
  };
  target();
  camPos.copy(wantPos);
  camLook.copy(wantLook);

  return {
    select: (id) => applySelection(id),
    setGrowth: (stages) => growth.set(stages),
    setMeta(meta) {
      // each island shows its own ten: the first island DECOR[0..9], the rainbow island DECOR[10..19] (V2 R5)
      const from = (islandId - 1) * DECOR_PER_ISLAND;
      DECOR.slice(from, Math.min(from + DECOR_PER_ISLAND, Math.max(from, meta.decor))).forEach((id, k) => {
        const i = from + k;
        if (decor.has(id)) return;
        const d = decorModel(id);
        const [deg, r] = DECOR_SPOT[id];
        const a = (deg * Math.PI) / 180;
        if (id !== 'rainbow') {
          d.group.position.set(Math.cos(a) * r, 0.25, Math.sin(a) * r);
          d.group.lookAt(0, 0.25, 0);
          d.group.rotateY(Math.PI);
        }
        root.add(d.group);
        pruneShadowCasters(d.group, SHADOW_MIN_R);
        if (mirror) mirrorBig(d.group, MIRROR_MIN_R);
        decor.set(id, d);
        const dr = DECOR_SIZE[id];
        if (dr) obstacles.push({ x: d.group.position.x, z: d.group.position.z, r: dr, interesting: true });
        // only the ones opened after the first paint arrive with a cheer
        if (decorShown >= 0 && i >= decorShown)
          world.particles.emit('sparkle', d.group.position.clone().setY(1.5), 40);
      });
      decorShown = meta.decor;
      friendSize = [0.75, 0.98, 1.25][meta.friendStage] ?? 0.75;
      void wear(meta.season);
    },
    festival() {
      friend.cheer(true);
      world.particles.emit('sparkle', new Vector3(0, 3.1, 0), 40);
      if (opts.reducedMotion) return;
      void retryImport(() => import('./season')).then((mod) => {
        if (gone) return;
        if (fire) releaseTree(fire.mesh);
        fire = mod.createFireworks(camPos);
        root.add(fire.mesh);
      });
    },
    feed() {
      friend.cheer(true);
      world.particles.emit('sparkle', friend.group.position.clone().setY(1.6), 24);
    },
    portalScreenPos(stage) {
      const p = (portals.get(stage)?.pos ?? new Vector3()).clone().setY(1.6).project(world.camera);
      return { x: p.x, y: p.y };
    },
    update(dt: number, input: ActionSnapshot) {
      t += dt;
      shadowTier(dt);
      if (lowShadows) contact.update();
      void input; // navigation keys are handled immediately by the hub UI (no frame latency)
      target();
      const k = 1 - Math.exp(-dt * 3.2);
      // glide round the island (angle, distance and height each ease) instead of cutting straight across
      // it: a straight line to a portal on the far side would dive over the tree
      orbitLerp(camPos, wantPos, k);
      orbitLerp(camLook, wantLook, k);
      world.camera.position.copy(camPos);
      world.camera.lookAt(camLook);
      if (sight) {
        // the picked portal (or, in the showcase, the point looked at) and the tree must stay in clear view
        const tp = sightTargets[0] as Vector3;
        if (opts.showcase) tp.copy(camLook);
        else tp.copy(portals.get(selected)?.pos ?? camLook).setY(1.2);
        uiAge += dt;
        if (uiAge > 0.4) {
          uiAge = 0;
          readUi();
        }
        sight.update(dt, camPos, sightTargets, camLook);
      }
      for (const [sid, p] of portals) {
        const bob = sid === selected && !opts.reducedMotion ? Math.sin(t * 3) * 0.06 : 0;
        const s = 1 + p.spring.update(dt) * 0.05;
        p.group.position.y = 0.3 + bob;
        p.group.scale.setScalar(sid === selected ? 1.12 * s : s);
        if (!opts.reducedMotion) p.group.rotation.y += dt * (sid === selected ? 0.8 : 0.15);
      }
      crown.scale.setScalar(1 + Math.sin(t * 1.3) * 0.015 + treeSpring.update(dt) * 0.05);
      land?.update(dt);
      city?.update(dt);
      if (!opts.reducedMotion) dress?.update(t);
      if (fire && !fire.update(dt)) {
        releaseTree(fire.mesh);
        fire = null;
      }
      if (!opts.reducedMotion) {
        boat.position.y = -0.35 + Math.sin(t * 1.4) * 0.06;
        boat.rotation.x = Math.sin(t * 1.1) * 0.05;
        for (const f of floaters) f.o.position.y = f.y + Math.sin(t * 0.9 + f.ph) * 0.18;
      }
      // the rainbow island's friends go round (with reduced motion they stay put, facing along their path)
      for (const f of friends2) {
        const a = f.ph + (opts.reducedMotion ? 0 : t * f.speed);
        f.o.position.set(
          Math.cos(a) * f.r,
          f.y + (opts.reducedMotion ? 0 : Math.sin(t * 2 + f.ph) * 0.12),
          Math.sin(a) * f.r,
        );
        f.o.rotation.y = -a;
        // held up in a soft V, flapping round it (still under reduced motion, wings up)
        for (const w of f.flap)
          w.rotation.z =
            (WING_V + (opts.reducedMotion ? 0 : Math.sin(t * 12 + f.ph) * 0.55)) *
            (w.userData.side as number);
      }
      if (opts.showcase) {
        // keep the friend in the lower-right corner of the screen (beside the card) on any aspect ratio
        friendRay.setFromCamera(friendNdc.set(0.8, -0.6), world.camera);
        if (friendRay.ray.intersectPlane(friendGround, friendHit)) {
          const r = Math.hypot(friendHit.x, friendHit.z);
          if (r > 6.2) friendHit.multiplyScalar(6.2 / r);
          friend.group.position.lerp(friendHit.setY(0.25), 1 - Math.exp(-dt * 4));
        }
        friend.group.rotation.y = Math.atan2(
          world.camera.position.x - friend.group.position.x,
          world.camera.position.z - friend.group.position.z,
        );
      } else {
        // hub: the friend wanders the island on its own — picks somewhere to go (often a portal, a
        // decoration or the portal the child picked), plans a way round things, stops to look, and
        // never walks through anything (bigger when it has been fed)
        const sc = friend.group.scale.x + (friendSize - friend.group.scale.x) * (1 - Math.exp(-dt * 3));
        friend.group.scale.setScalar(sc);
        strollWorld.body = 0.6 * sc;
        const pick = portals.get(selected)?.pos;
        strollWorld.focus = pick ? { x: pick.x, z: pick.z } : null;
        if (opts.reducedMotion) {
          friend.group.position.set(stroll.x, 0.25, stroll.z);
          friend.group.rotation.y = Math.atan2(
            world.camera.position.x - stroll.x,
            world.camera.position.z - stroll.z,
          );
          friend.lookAt(world.camera.position);
        } else {
          stepWander(stroll, strollWorld, Math.min(dt, 1 / 20), strollRng);
          if (stroll.mode !== strollMode) {
            if (stroll.mode === 'startle') friend.surprise();
            strollMode = stroll.mode;
          }
          // a bouncy waddle while walking, still when it stops
          walkPhase += dt * (2 + stroll.speed * 9);
          const hop = Math.abs(Math.sin(walkPhase)) * 0.09 * Math.min(1, stroll.speed / 0.4);
          friend.group.position.set(stroll.x, 0.25 + hop, stroll.z);
          const turn = Math.atan2(
            Math.sin(stroll.heading - friend.group.rotation.y),
            Math.cos(stroll.heading - friend.group.rotation.y),
          );
          friend.group.rotation.y += turn * Math.min(1, dt * 8);
          friend.group.rotation.z = Math.sin(walkPhase) * 0.06 * Math.min(1, stroll.speed / 0.4);
          // eyes: on what it is looking at, else a little way down the path; now and then at the child
          if (stroll.lookX !== null && stroll.lookZ !== null) gaze.set(stroll.lookX, 0.9, stroll.lookZ);
          else if (stroll.mode === 'walk' && Math.sin(t * 0.37) > 0.9) gaze.copy(world.camera.position);
          else
            gaze.set(stroll.x + Math.sin(stroll.heading) * 2, 0.6, stroll.z + Math.cos(stroll.heading) * 2);
          friend.lookAt(gaze);
        }
      }
      friend.update(dt, t, opts.reducedMotion);
      for (const d of decor.values()) if (!opts.reducedMotion) d.update?.(t);
      // the rainbow always arches across the back of the view (seen edge-on it would look like a pole)
      const bow = decor.get('rainbow') ?? decorBow;
      if (bow) {
        const yaw = Math.atan2(camPos.x, camPos.z);
        bow.group.rotation.y = yaw;
        // small enough that the whole arch shows between the HUD band and the island's back edge (V3 1.3): at
        // full size its top hid behind the HUD and only two "poles" stood at the sides of the screen
        bow.group.scale.setScalar(BOW_SCALE);
        bow.group.position.set(-Math.sin(yaw) * BOW_BACK, 0.2, -Math.cos(yaw) * BOW_BACK);
      }
    },
    cheer(ok) {
      friend.cheer(ok);
      if (ok) world.particles.emit('sparkle', friend.group.position.clone().setY(1.8), 30);
    },
    pointer(p: PointerInfo) {
      if (opts.showcase) return;
      if (p.type === 'down') {
        const hit = p.raycaster.intersectObjects(proxies, false)[0];
        drag = {
          x: p.x,
          moved: false,
          id: hit?.object.userData.stage as StageId | undefined,
          friend: hit?.object.userData.friend === true,
          boat: hit?.object.userData.boat === true,
          tree: hit?.object.userData.tree === true,
        };
        return;
      }
      if (!drag) return;
      if (p.type === 'move') {
        const dx = p.x - drag.x;
        if (!drag.moved && Math.abs(dx) < DRAG_START) return;
        drag.moved = true;
        // the island follows the finger: dragging right brings the left side round
        dragYaw = -dx * TURN;
        return;
      }
      // up
      const { moved, id, friend: friendTap, boat: boatTap, tree: treeTap } = drag;
      drag = null;
      if (moved) {
        // settle on the portal the camera now faces
        const cam = Math.atan2(camPos.x, camPos.z);
        let best: StageId = selected;
        let bestD = Number.POSITIVE_INFINITY;
        for (const [sid, portal] of portals) {
          const a = Math.atan2(portal.pos.x, portal.pos.z);
          const d = Math.abs(Math.atan2(Math.sin(a - cam), Math.cos(a - cam)));
          if (d < bestD) {
            bestD = d;
            best = sid;
          }
        }
        dragYaw = 0;
        if (best !== selected) {
          applySelection(best);
          opts.onSelect(best);
        }
        return;
      }
      if (friendTap) {
        opts.onFriend?.();
        return;
      }
      if (boatTap) {
        opts.onBoat?.();
        return;
      }
      if (treeTap) {
        if (!opts.reducedMotion) treeSpring.impulse(9);
        world.particles.emit('sparkle', new Vector3(0, 3.1, 0), 24);
        opts.onTree?.();
        return;
      }
      // a plain tap: pick that portal, or enter the one already picked
      if (!id) return;
      if (id === selected) opts.onEnter(id);
      else {
        applySelection(id);
        opts.onSelect(id);
      }
    },
    dispose() {
      gone = true;
      if (world.currentGrade === grade) world.setGrade(null);
      land?.dispose();
      releaseTree(root);
      mirror?.dispose();
    },
  };
}
