/**
 * Hub scene (SPEC §10): round toy island, 8 stage portals in 3 zones, growth tree, buildings.
 * Selection by tap/click (big hit proxies), arrow keys, or gamepad; camera dollies to the selection.
 */

import { reflector } from 'three/tsl';
import {
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicNodeMaterial,
  type Object3D,
  Plane,
  Quaternion,
  Raycaster,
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
import { mirrorBig, pruneShadowCasters } from '../../engine/geo/budget';
import { createMeadow } from '../../engine/geo/meadow';
import { markStatic, mergeStatic } from '../../engine/geo/merge';
import { releaseTree } from '../../engine/geo/release';
import { ball, blob, disc, ring } from '../../engine/geo/shapes';
import { PALETTE } from '../../engine/palette';
import { grassMaterial, lawnMaterial, sandMaterial, toyMaterial } from '../../engine/tsl/materials';
import { type Grade, OPEN_SKY_GRADE, type RenderWorld, SKIES, UNDERWATER_GRADE } from '../../engine/world';
import type { ActionSnapshot } from '../../infra/input/input';
import { retryImport } from '../../infra/platform/chunk';
import type { PointerInfo, SceneController } from '../common/controller';
import { DECOR_SIZE, DECOR_SPOT, decorModel } from './decor';
import { createFriend } from './friend';
import { createGrowthTree } from './growth-tree';
import { toyHouses } from './houses';
import { landOf } from './lands';
import type { Decor } from './lands/land';
import { portalModel } from './portal-models';
import { openSea, sailBoat } from './sea';
import type { Fireworks, SeasonDress } from './season';
import { numberTree } from './tree';
import { initWander, type Obstacle, stepWander, type WanderWorld } from './wander';

const ZONE_COLOR = {
  block: PALETTE.peach,
  collect: PALETTE.sky,
  together: PALETTE.lavender,
  rainbow: '#ffc4e1',
  city: '#ffe08a',
  coral: '#ffb3a8',
} as const;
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
  // 바닷속 산호 마을 (V3 5.1): the same four places
  octopus: 270,
  shells: 0,
  shoal: 90,
  submarine: 180,
};
/** Where the boat waits in the sea, per island (between portals, so it never hides one). */
const BOAT_ANGLE: Record<IslandId, number> = { 1: 117, 2: 247.5, 3: 225, 4: 225 };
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
/** Draw budget (V3 1.4): the least size (world radius) that still casts a shadow / shows in the sea mirror. */
const SHADOW_MIN_R = 0.45;
const MIRROR_MIN_R = 1.0;
/** The rainbow over the island: its size and how far behind the island's centre it stands. */
const BOW_SCALE = 0.62;
const BOW_BACK = 4.4;
/** The hub's UI boxes that floating friends hide behind (V3 1.3), and the margin round them in CSS px. */
const UI_PANELS = '.hub-overlay .pill, .hub-overlay .card, .hub-overlay button';
const UI_PAD_PX = 28;
/** How far out the boat waits: the sand rim is r 7.2, the hull is ±0.55 wide (side-on). */
const BOAT_R = 8.15;
/** Each island's own look: sand, grass, the tree's crown. */
const LOOK: Record<IslandId, { sand: string; grass: string; crown: string; houses: boolean }> = {
  1: { sand: PALETTE.sand, grass: '#7cc96f', crown: '#5fb86c', houses: true },
  2: { sand: '#ffe0ef', grass: '#9fe3c4', crown: '#ffb3d1', houses: false },
  3: { sand: '#f3f0ff', grass: '#bfe6a8', crown: '#ffd27a', houses: false },
  4: { sand: '#f6dfae', grass: '#ffe9bd', crown: '#ff9fb8', houses: false },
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
  const land = landOf(islandId);
  const rng = createRng(islandId === 1 ? 'island' : `island-${islandId}`);
  const root = new Group();
  root.name = 'island';
  world.scene.add(root);
  world.setGround(0.25, 6.6);
  const hour = new Date().getHours();
  if (land?.underwater) world.setMood(land.underwater);
  else world.setSky(hour >= 19 || hour < 6 ? SKIES.night : hour >= 17 ? SKIES.sunset : SKIES.day);
  // the pastel islands (rainbow, cloud city) take the open-sky look their stages have (V3 4.6), so they do not
  // wash out to white; an own copy, so leaving takes off only this hub's grade, never a stage's
  // (D93: under the new tone curve all three hubs looked a stop duller than the games, so each is lifted)
  const grade: Grade = land?.underwater
    ? { ...UNDERWATER_GRADE }
    : islandId === 1
      ? { exposure: 1.18, sun: 1.12, hemi: 1.15, env: 1.05, fog: 1, sky: 0 }
      : { ...OPEN_SKY_GRADE, exposure: 1.22, sun: 1.04, hemi: 1.05, env: 0.9 };
  world.setGrade(grade, true);

  // ground
  // sea: Gerstner swell + sky reflection + sun glints; shallow turquoise near the beach
  // high tiers: a live mirror of the island in the swell (renders the scene once more at low resolution)
  const rich = world.governor.tier === 'high' || world.governor.tier === 'ultra';
  const mirror = rich && !land?.underwater ? reflector({ resolutionScale: 0.4, bounces: false }) : undefined;
  if (!land?.underwater) root.add(...openSea(world, mirror));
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
    const zone = land?.pedestals?.[ISLAND_STAGES[islandId].indexOf(id)] ?? ZONE_COLOR[STAGE_GROUP[id]];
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
  const { tree, crown, leaves: leavesMesh } = numberTree(look.crown, islandId, rng, land?.trunk);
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

  // everything the friend has to walk round (its little brain gets this list — see wander.ts)
  const obstacles: Obstacle[] = [{ x: 0, z: 0, r: 1.15, interesting: true }];
  for (const p of portals.values()) obstacles.push({ x: p.pos.x, z: p.pos.z, r: 0.88, interesting: true });
  if (look.houses) obstacles.push(...toyHouses(root));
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
  const boatY = land?.underwater ? 0.5 : -0.35;
  const boat = land?.boat?.() ?? sailBoat(islandId);
  {
    const ba = (BOAT_ANGLE[islandId] * Math.PI) / 180;
    // side-on to the beach and clear of the sand rim (r 7.2): the hull no longer pokes into the island
    boat.position.set(Math.cos(ba) * BOAT_R, boatY, Math.sin(ba) * BOAT_R);
    // the submarine's nose is along +Z, the hull along X: both lie side-on
    boat.rotation.y = land?.boat ? -ba : -ba + Math.PI / 2;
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
  /** Balloons, sheep and birds that drift into the view toward a portal turn see-through (D68). */
  const inTheWay: Object3D[] = [];
  // the other islands bring their own landscape (V2 4.2, 7.3; V3 5.1)
  const scenery =
    land?.build({
      portalDegs: ISLAND_STAGES[islandId].map((id) => ANGLES[id]),
      boatDeg: BOAT_ANGLE[islandId],
      low: world.governor.tier === 'low',
      calm: opts.reducedMotion,
      emit: (at, n) => world.particles.emit('sparkle', new Vector3(at.x, at.y, at.z), n),
    }) ?? null;
  if (scenery) {
    root.add(scenery.group);
    obstacles.push(...scenery.obstacles);
    inTheWay.push(...(scenery.inTheWay ?? []));
  }
  if (islandId === 2) {
    // the rainbow island has its rainbow from the start
    decorBow = decorModel('rainbow');
    root.add(decorBow.group);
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
    grass: land?.grass ?? ['#5fbf58', '#78cc62', '#52b04e'],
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
  const ownCrown = leavesMesh?.geometry.getAttribute('color')?.array.slice() ?? null;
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
    const crownGeo = leavesMesh?.geometry;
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
      scenery?.update(dt, Math.atan2(camPos.x, camPos.z));
      if (!opts.reducedMotion) dress?.update(t);
      if (fire && !fire.update(dt)) {
        releaseTree(fire.mesh);
        fire = null;
      }
      if (!opts.reducedMotion) {
        boat.position.y = boatY + Math.sin(t * 1.4) * 0.06;
        boat.rotation.x = Math.sin(t * 1.1) * 0.05;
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
      if (land?.underwater) world.clearMood();
      scenery?.dispose?.();
      releaseTree(root);
      mirror?.dispose();
    },
  };
}
