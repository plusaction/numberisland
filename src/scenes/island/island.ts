/**
 * Hub scene (SPEC §10): round toy island, 8 stage portals in 3 zones, growth tree, buildings.
 * The child walks the monster friend round it (v4.0, `hero.ts`): keys, or a press on the ground, a game, the tree or
 * the boat; the camera follows, and what the friend stands beside is told to the island screen.
 */

import { reflector } from 'three/tsl';
import {
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  LatheGeometry,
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
import { FAVORS } from '../../domain/favors';
import type { SeasonId } from '../../domain/festival';
import { DECOR, DECOR_PER_ISLAND } from '../../domain/meta';
import { createRng } from '../../domain/rng/rng';
import { ISLAND_STAGES, type IslandId, STAGE_GROUP, type StageId } from '../../domain/stage/types';
import { ContactShadows } from '../../engine/fx/contact-shadows';
import { Spring } from '../../engine/fx/juice';
import { SightFade } from '../../engine/fx/occlusion';
import { mirrorBig, pruneShadowCasters, shadowOfBiggest } from '../../engine/geo/budget';
import { createMeadow } from '../../engine/geo/meadow';
import { markStatic, mergeStatic } from '../../engine/geo/merge';
import { releaseTree } from '../../engine/geo/release';
import { ball, blob, cached, disc, ring } from '../../engine/geo/shapes';
import { beach, COAST, LAWN_EDGE, rolledLawn } from '../../engine/geo/shore';
import { PALETTE } from '../../engine/palette';
import {
  grassMaterial,
  lawnMaterial,
  meadowFoot,
  sandMaterial,
  toyMaterial,
} from '../../engine/tsl/materials';
import { beachMaterial } from '../../engine/tsl/shore-materials';
import { type Grade, OPEN_SKY_GRADE, type RenderWorld, SKIES, UNDERWATER_GRADE } from '../../engine/world';
import type { ActionSnapshot } from '../../infra/input/input';
import { retryImport } from '../../infra/platform/chunk';
import type { PointerInfo, SceneController } from '../common/controller';

import { createFriend } from './friend';
import { createGrowthTree } from './growth-tree';
import { createHero, type Place, type PlaceId } from './hero';
import { tileGeo, toyHouses } from './houses';
import { landOf } from './lands';
import type { Decor } from './lands/land';
import { bushGeometry } from './leafy';
import type { Obstacle } from './paths';
import { portalModel } from './portal-models';
import { openSea, SAND_FROM, SEA_Y, sailBoat } from './sea';
import type { Fireworks, SeasonDress } from './season';
import { DECOR_SIZE, DECOR_SPOT, FAVOR_SPOT } from './spots';
import type { Treats } from './treats';
import { numberTree } from './tree';
import type { Village } from './village';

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
/** How far out the friend walks: over the lawn's rim (r 6.6) onto the sand. */
const WALK_EDGE = 6.9;
/** Draw budget (V3 1.4): the least size (world radius) that still casts a shadow / shows in the sea mirror. */
const SHADOW_MIN_R = 0.45;
const MIRROR_MIN_R = 1.0;
/** The rainbow over the island: its size and how far behind the island's centre it stands. */
const BOW_SCALE = 0.62;
const BOW_BACK = 4.4;
/** The hub's UI boxes that floating friends hide behind (V3 1.3), and the margin round them in CSS px. */
const UI_PANELS = '.hub-overlay .pill, .hub-overlay .card, .hub-overlay button';
const UI_PAD_PX = 28;
/** How far out the boat waits: the waves meet the sand at about r 7.75 (`COAST`), the hull is ±0.55 wide (side-on). */
const BOAT_R = 8.65;
/** The stand under a game: a soft step at the foot and a round lip. */
const pedestalGeo = () =>
  cached(
    'pedestal',
    () =>
      new LatheGeometry(
        [
          [0.95, 0],
          [0.95, 0.045],
          [0.92, 0.07],
          [0.87, 0.085],
          [0.86, 0.23],
          [0.84, 0.275],
          [0.8, 0.298],
          [0.75, 0.302],
          [0, 0.302],
        ].map(([x, y]) => new Vector2(x, y)),
        56,
      ),
  );
/** Each island's own look: sand, grass, the tree's crown. */
const LOOK: Record<IslandId, { sand: string; grass: string; crown: string; houses: boolean }> = {
  1: { sand: PALETTE.sand, grass: '#7cc96f', crown: '#5fb86c', houses: true },
  2: { sand: '#ffe0ef', grass: '#9fe3c4', crown: '#ffb3d1', houses: false },
  3: { sand: '#f3f0ff', grass: '#bfe6a8', crown: '#ffd27a', houses: false },
  4: { sand: '#fbe3b4', grass: '#f3cf8a', crown: '#ff9fb8', houses: false },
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
  /** The friend stands beside this (or is on its way there); null: out for a walk. */
  onPlace?(place: PlaceId | null): void;
  /** Something is open over the island: keys and presses are not for the friend now. */
  busy?(): boolean;
  /** The friend jumped or landed. */
  onJump?(landed: boolean): void;
  /** The friend took a bite of its snack (`last`: down it went). */
  onBite?(last: boolean): void;
  onEnter(stage: StageId): void;
  /** The monster friend was tapped (hub: feed it). */
  onFriend?(): void;
  /** The number tree was tapped (hub: open it). */
  onTree?(): void;
}

/** What the child has earned so far, as the island shows it. */
export interface IslandMeta {
  /** Best stars per stage → pennants beside its portal. */
  stars: Partial<Record<StageId, number>>;
  /** How many of this island's ten decorations are open. */
  decor: number;
  /** How many snacks the friend ate: its size, colour and what it wears follow from it. */
  fed: number;
  /** The festival outfit the island wears (V3 3.5), or null for its own look. */
  season: SeasonId | null;
  /** The friends' favours: how many were thanked for, and whether the current one waits for its thanks (v4.0). */
  favors: number;
  ready: boolean;
}

export interface IslandController extends SceneController {
  /** Showcase only: the monster friend reacts to an answer. */
  cheer(ok: boolean): void;
  select(stage: StageId): void;
  /** Walk to a place (nothing happens when it is not there). */
  goTo(place: PlaceId): void;
  /** The view goes to something for a moment. */
  admire(x: number, z: number): void;
  setGrowth(stages: readonly number[]): void;
  /** Hub: show earned stars, decorations and the friend's size (new decorations pop in with sparkles). */
  setMeta(meta: IslandMeta): void;
  /** Hub: the friend eats the snack that makes it this many. */
  feed(fed: number): void;
  /** Hub: fireworks over the island (a number festival opens, V3 3.5). */
  festival(): void;
  /** The island's fifth favour is done: the view goes up, everyone dances, fireworks (v4.0). */
  party(): void;
  /** Where the friend with a favour is on the screen (NDC, over its head), or null. */
  asker(): { x: number; y: number; behind: boolean } | null;
  portalScreenPos(stage: StageId): { x: number; y: number };
  /** Where the friend is and what it stands beside (tests). */
  hero(): {
    /** How big it is, and its colour (they follow what it ate). */
    size: number;
    coat: string;
    x: number;
    z: number;
    place: PlaceId | null;
    walking: boolean;
    cutOff: PlaceId[];
    /** Height over the ground in a jump. */
    air: number;
    things: readonly Obstacle[];
  } | null;
}

export function createIsland(world: RenderWorld, opts: IslandOptions): IslandController {
  const islandId: IslandId = opts.island ?? 1;
  /** The rainbow island's own rainbow (the first island earns its rainbow as a decoration). */
  /** The big rainbow behind the island: the rainbow island's own, or the first island's last decoration. */
  let bow: Decor | null = null;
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
    ? { ...UNDERWATER_GRADE, exposure: 1.1, hemi: 0.95 } // near the ground the pale sand fills the picture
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
  // the sand runs down into the sea in bays and capes, dark where the waves wet it (v4.1, D156)
  const base = new Mesh(
    beach('hub', SAND_FROM, COAST, land?.underwater ? -1.12 : SEA_Y),
    land?.underwater ? sandMaterial(look.sand) : beachMaterial(look.sand, SEA_Y),
  );
  base.receiveShadow = true;
  root.add(markStatic(base));
  const grass = new Mesh(rolledLawn('hub', LAWN_EDGE, 0.3), lawnMaterial(look.grass));
  grass.position.y = 0.25;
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
    const pedestal = new Mesh(pedestalGeo(), toyMaterial(zone));
    // a lighter top with a ring of studs round the side: a toy stand, not a plain disc
    const pale = `#${new Color(zone).lerp(new Color('#ffffff'), 0.42).getHexString()}`;
    const top = new Mesh(disc(0.72, 0.02), toyMaterial(pale));
    top.position.y = 0.3;
    top.receiveShadow = true;
    g.add(markStatic(top));
    for (let k = 0; k < 14; k++) {
      const stud = new Mesh(tileGeo(0.05), toyMaterial(pale));
      const b = (k / 14) * Math.PI * 2;
      stud.position.set(Math.cos(b) * 0.86, 0.155, Math.sin(b) * 0.86);
      stud.rotation.set(0, -b, -Math.PI / 2);
      g.add(markStatic(stud));
    }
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

  // everything the friend has to walk round (`paths.ts`)
  const obstacles: Obstacle[] = [{ x: 0, z: 0, r: 1.15, solid: 0.95 }];
  for (const p of portals.values()) obstacles.push({ x: p.pos.x, z: p.pos.z, r: 0.88, solid: 0.82 });
  if (look.houses) obstacles.push(...toyHouses(root));
  const portalAngles = ISLAND_STAGES[islandId].map((id) => (ANGLES[id] * Math.PI) / 180);
  // bushes: one shared lumpy geometry, instanced with seeded scale/rotation/tint (1 draw call)
  const bushGeo = bushGeometry(blob(0.42, rng, 0.2), createRng(`bush-${islandId}`));
  const tmp = new Matrix4();
  const leafy: { at: Vector3; q: Quaternion; sc: number; spring: Spring; in: boolean; busy: boolean }[] = [];
  const bushes = new InstancedMesh(bushGeo, grassMaterial('#ffffff'), 14);
  bushes.castShadow = true;
  bushes.receiveShadow = true;
  const q = new Quaternion();
  const tint = new Color();
  const shoreThings = FAVORS[islandId]
    .map((f) => FAVOR_SPOT[f.id])
    .flatMap(([deg, dist]) => (dist > 5 ? [(deg * Math.PI) / 180] : []));
  for (let i = 0; i < bushes.count; i++) {
    // never straight in front of a portal (the camera looks at each portal from outside it): a bush that
    // would land within 14° of one is nudged to 16° beside it (no extra rng draw, so the rest is unchanged)
    const a = clearOfPortals(rng.float() * Math.PI * 2, portalAngles);
    const r = 5.6 + rng.float() * 0.8;
    // a low one in front of what a favour puts by the shore
    const front = shoreThings.some((t) => Math.abs(Math.atan2(Math.sin(a - t), Math.cos(a - t))) < 0.26);
    const sc = (0.75 + rng.float() * 0.55) * (front ? 0.55 : 1);
    q.setFromAxisAngle(new Vector3(0, 1, 0), rng.float() * Math.PI * 2);
    const at = new Vector3(Math.cos(a) * r, 0.4, Math.sin(a) * r);
    bushes.setMatrixAt(i, tmp.compose(at, q, new Vector3(sc, sc * 0.85, sc)));
    leafy.push({ at, q: q.clone(), sc, spring: new Spring(0, 130, 5), in: false, busy: false });
    obstacles.push({ x: at.x, z: at.z, r: 0.42 * sc, solid: 0 });
    bushes.setColorAt(i, tint.set(i % 3 ? '#86d49a' : '#a8ebd8'));
  }
  root.add(bushes);
  /** A bush the friend pushes through rustles: it is pressed aside and springs back. */
  const rustle = (dt: number, x: number, z: number) => {
    leafy.forEach((b, i) => {
      const d = Math.hypot(b.at.x - x, b.at.z - z);
      const inside = d < 0.42 * b.sc + 0.3;
      if (inside !== b.in) {
        b.in = inside;
        b.spring.impulse(inside ? 3.4 : -2.4);
        b.busy = true;
        for (let j = 0; inside && j < 3; j++) village?.step({ x: b.at.x, y: 0.6, z: b.at.z }, j * 2.1);
      }
      if (!b.busy) return;
      const k = b.spring.update(dt);
      b.busy = inside || Math.abs(k) + Math.abs(b.spring.velocity) > 0.01;
      const wide = b.sc * (1 + k * 0.45);
      bushes.setMatrixAt(i, tmp.compose(b.at, b.q, new Vector3(wide, b.sc * 0.85 * (1 - k * 0.6), wide)));
      bushes.instanceMatrix.needsUpdate = true;
    });
  };

  // the boat between the islands (D64): bobbing in the sea by the beach, tap it to sail
  const boatY = land?.underwater ? 0.5 : -0.35;
  const boat = land?.boat?.() ?? sailBoat(islandId);
  {
    const ba = (BOAT_ANGLE[islandId] * Math.PI) / 180;
    // side-on to the beach and clear of the sand (`COAST`): the hull no longer pokes into the island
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
  // on the low tier every toy surface is drawn flat anyway, so they all go into one mesh
  const flat = toyMaterial('#ffffff', { finish: 'satin' }).userData.toyLook as string;
  const batch = mergeStatic(root, {
    colors: true,
    ...(world.governor.tier === 'low' ? { look: flat } : {}),
  });
  root.userData.batch = batch;
  // draw budget (V3 1.4): small props cast no shadow, the sea mirror sees only big shapes
  pruneShadowCasters(root, SHADOW_MIN_R);
  for (const p of portals.values()) shadowOfBiggest(p.group);
  if (mirror) mirrorBig(root, MIRROR_MIN_R);
  // every portal and the tree stay in clear view; anything floating in the near foreground fades too (D69)
  // …and so does anything that drifts behind a HUD pill, a button or the stage card on screen (V3 1.3): a bird
  // over the rank bar or a balloon on the card's corner read as part of the UI. Fully hidden, not a ghost.
  const uiRects: { l: number; t: number; r: number; b: number }[] = [];
  let uiAge = 1;
  let cv = { left: 0, top: 0, width: 1, height: 1 };
  const ndc = new Vector3();
  const behindUi = (p: Vector3) => {
    if (!uiRects.length) return 0;
    ndc.copy(p).project(world.camera);
    if (ndc.z > 1) return 0;
    const x = cv.left + ((ndc.x + 1) / 2) * cv.width;
    const y = cv.top + ((1 - ndc.y) / 2) * cv.height;
    const pad = UI_PAD_PX;
    return uiRects.some((r) => x > r.l - pad && x < r.r + pad && y > r.t - pad && y < r.b + pad) ? 1 : 0;
  };
  const readUi = () => {
    uiRects.length = 0;
    if (typeof document === 'undefined') return;
    cv = world.renderer.domElement.getBoundingClientRect();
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
  // what the child's play has put on the island: decorations, friends and their favours (its own download)
  let village: Village | null = null;
  const friend = createFriend();
  // hub: a tap target on the roaming friend
  const friendProxy = new Mesh(
    new CylinderGeometry(0.9, 0.9, 1.8, 10),
    new MeshBasicNodeMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  friendProxy.position.y = 0.8;
  friendProxy.layers.set(1);
  friendProxy.userData.friend = true;
  const friendRay = new Raycaster();
  const friendNdc = new Vector2();
  const friendGround = new Plane(new Vector3(0, 1, 0), -0.3);
  const friendHit = new Vector3();
  friend.group.position.set(3.9, 0.25, 5.0);
  root.add(friend.group);
  if (!opts.showcase) root.add(friend.ghost);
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
  /** Kept clear for the things the friends' favours bring. */
  const favorSpots = FAVORS[islandId].map(({ id }) => {
    const [deg, r, size] = FAVOR_SPOT[id];
    const a = (deg * Math.PI) / 180;
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, r: size };
  });
  const bare = [...favorSpots, ...obstacles].map((ob) => ({ x: ob.x, z: ob.z, r: ob.r + 0.22 }));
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
          ...favorSpots,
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
      void world.prepare(dress.group);
      obstacles.push(...dress.obstacles);
      pruneShadowCasters(dress.group, SHADOW_MIN_R);
      if (mirror) mirrorBig(dress.group, MIRROR_MIN_R);
    }
    world.applyMaterialTier();
  };
  let fire: Fireworks | null = null;
  let lastMeta: IslandMeta | null = null;
  let askedVillage = false;
  let treats: Treats | null = null;
  let askedTreats: Promise<void> | null = null;
  /** Fetched parts that belong in the first picture. */
  const arriving: Promise<unknown>[] = [];
  const askerAt = new Vector3();
  let addBow = () => {};
  // a press on the friend with a favour: walk there
  const askerProxy = new Mesh(new CylinderGeometry(0.7, 0.7, 1.9, 10), friendProxy.material);
  askerProxy.position.y = -50;
  askerProxy.layers.set(1);
  askerProxy.userData.asker = true;
  if (!opts.showcase) {
    root.add(askerProxy);
    proxies.push(askerProxy);
  }
  // ── the child's walker (v4.0)
  const places = new Map<PlaceId, Place>();
  for (const [id, p] of portals) places.set(id, { x: p.pos.x, z: p.pos.z, r: 0.82, reach: 2.3 });
  places.set('tree', { x: 0, z: 0, r: 0.95, reach: 1.85 });
  places.set('boat', { x: boat.position.x, z: boat.position.z, r: 0.9, reach: 2.1 });
  const hero = opts.showcase
    ? null
    : createHero({
        friend,
        ground: { obstacles, edge: WALK_EDGE, body: 0 },
        places,
        start: selected,
        calm: opts.reducedMotion,
        lawn: { r: 6.55, y: 0.25, sand: 0 },
        onStep: (at, way) => village?.step(at, way),
        onJump(at, down) {
          opts.onJump?.(down > 0);
          if (opts.reducedMotion || !down) return;
          // a ring of dust, and what stands near gives a little hop with it
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            village?.step({ x: at.x + Math.cos(a) * 0.42, y: at.y, z: at.z + Math.sin(a) * 0.42 }, a);
          }
          for (const p of portals.values())
            if (Math.hypot(p.pos.x - at.x, p.pos.z - at.z) < 2.2) p.spring.impulse(26 * down);
          for (const b of leafy)
            if (Math.hypot(b.at.x - at.x, b.at.z - at.z) < 1.6) {
              b.spring.impulse(4 * down);
              b.busy = true;
            }
          village?.jolt(at.x, at.z, down);
          if (Math.hypot(at.x, at.z) < 2.4) treeSpring.impulse(5 * down);
        },
        onPlace(id) {
          if (id && portals.has(id as StageId)) applySelection(id as StageId);
          else for (const p of portals.values()) p.ring.visible = false;
          opts.onPlace?.(id);
        },
      });
  const groundPlane = new Plane(new Vector3(0, 1, 0), -0.25);
  const groundHit = new Vector3();
  if (opts.showcase) for (const p of portals.values()) p.ring.visible = false;
  else {
    friend.group.add(friendProxy);
    proxies.push(friendProxy);
  }
  let drag: {
    x: number;
    moved: boolean;
    id: StageId | undefined;
    friend: boolean;
    boat: boolean;
    tree: boolean;
    asker: boolean;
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
    hero?.camera(wantPos, wantLook);
  };
  target();
  camPos.copy(wantPos);
  camLook.copy(wantLook);

  return {
    free: true,
    get arriving() {
      return arriving.length ? Promise.all(arriving) : null;
    },
    calm: () => !hero || hero.state.still > 0.8,
    select(id) {
      applySelection(id);
      if (hero && hero.place !== id && portals.has(id)) hero.goTo(id);
    },
    goTo: (id) => hero?.goTo(id),
    admire: (x, z) => hero?.admire(x, z),
    hero: () =>
      hero && {
        x: hero.state.x,
        z: hero.state.z,
        place: hero.place,
        view: hero.view,
        walking: hero.state.path.length > 0 || hero.state.speed > 0.1,
        cutOff: hero.cutOff(),
        air: hero.air,
        size: friend.group.scale.x,
        coat: friend.look.skin.getHexString(),
        things: obstacles,
      },
    setGrowth: (stages) => growth.set(stages),
    setMeta(meta) {
      lastMeta = meta;
      village?.set(meta);
      addBow();
      if (!askedVillage) {
        askedVillage = true;
        arriving.push(
          retryImport(() => import('./village')).then((mod) => {
            if (gone) return;
            village = mod.createVillage({
              root,
              islandId,
              calm: opts.reducedMotion,
              low: world.governor.tier === 'low',
              ground: { obstacles, edge: WALK_EDGE, body: 0 },
              emit: (at, n) => world.particles.emit('sparkle', at.clone(), n),
              placed(o) {
                // little things on the lawn: the island's rim hides them from the water, so none is mirrored
                pruneShadowCasters(o, SHADOW_MIN_R);
                void world.prepare(o);
                castAge = 9; // low tier: the newcomers get no shadow either, from the next frame on
              },
              onBuilt: (at) => hero?.admire(at.x, at.z),
              onAsker(at) {
                if (at) places.set('favor', at);
                else places.delete('favor');
                askerProxy.position.set(at?.x ?? 0, at ? 0.9 : -50, at?.z ?? 0);
              },
            });
            if (lastMeta) village.set(lastMeta);
            addBow = () => {
              if (bow || !(islandId === 2 || (islandId === 1 && (lastMeta?.decor ?? 0) >= DECOR_PER_ISLAND)))
                return;
              bow = mod.decorModel('rainbow');
              root.add(bow.group);
              void world.prepare(bow.group);
              pruneShadowCasters(bow.group, SHADOW_MIN_R);
            };
            addBow();
            world.applyMaterialTier();
          }),
        );
      }
      if (treats) treats.set(meta.fed);
      else if (hero) {
        askedTreats ??= retryImport(() => import('./treats')).then((mod) => {
          if (gone) return;
          treats = mod.createTreats({
            friend,
            calm: opts.reducedMotion,
            prepare: (g) => void world.prepare(g),
            bite: (last) => opts.onBite?.(last),
            sparkle: (high, n) =>
              world.particles.emit('sparkle', friend.group.position.clone().setY(high + 0.4), n),
          });
          treats.set(lastMeta?.fed ?? 0);
          hero.size(treats.size());
        });
        arriving.push(askedTreats);
      }
      arriving.push(wear(meta.season));
    },
    party() {
      village?.party();
      hero?.show(opts.reducedMotion ? 3 : 7);
      this.festival();
    },
    asker() {
      const at = village?.asker(askerAt);
      if (!at) return null;
      at.project(world.camera);
      return { x: at.x, y: at.y, behind: at.z > 1 };
    },
    festival() {
      friend.cheer(true);
      world.particles.emit('sparkle', new Vector3(0, 3.1, 0), 40);
      if (opts.reducedMotion) return;
      void retryImport(() => import('./season')).then((mod) => {
        if (gone) return;
        if (fire) releaseTree(fire.mesh);
        fire = null;
        const next = mod.createFireworks(camPos);
        root.add(next.mesh);
        // the first rocket goes up when it can be seen
        void world.prepare(next.mesh).then(() => {
          if (gone || fire) releaseTree(next.mesh);
          else fire = next;
        });
      });
    },
    feed(fed) {
      treats?.feed(fed);
    },
    portalScreenPos(stage) {
      const p = (portals.get(stage)?.pos ?? new Vector3()).clone().setY(1.6).project(world.camera);
      return { x: p.x, y: p.y };
    },
    update(dt: number, input: ActionSnapshot) {
      t += dt;
      shadowTier(dt);
      if (lowShadows) contact.update();
      hero?.update(dt, t, opts.busy?.() ? null : input);
      target();
      // the friend's own view glides already; the title's slow sway is eased here
      const k = hero ? 1 : 1 - Math.exp(-dt * 3.2);
      camPos.lerp(wantPos, k);
      camLook.lerp(wantLook, k);
      world.camera.position.copy(camPos);
      world.camera.lookAt(camLook);
      if (sight) {
        // the friend (or, in the showcase, the point looked at) and the tree must stay in clear view
        const tp = sightTargets[0] as Vector3;
        if (opts.showcase) tp.copy(camLook);
        else tp.copy(friend.group.position).setY(1.0);
        uiAge += dt;
        if (uiAge > 0.4) {
          uiAge = 0;
          readUi();
        }
        sight.update(dt, camPos, sightTargets, camLook);
      }
      for (const [sid, p] of portals) {
        const bob = sid === selected && !opts.reducedMotion ? 0.05 + Math.sin(t * 3) * 0.05 : 0;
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
      }
      if (treats && hero) {
        treats.update(dt);
        hero.size(treats.size());
        // while it eats it turns to the child, unless it walks off with its mouth full
        const turn = treats.facing * (hero.state.speed > 0.1 ? 0 : 1);
        const g = friend.group;
        const to = Math.atan2(camPos.x - g.position.x, camPos.z - g.position.z) - g.rotation.y;
        g.rotation.y += Math.atan2(Math.sin(to), Math.cos(to)) * turn;
      }
      friend.update(dt, t, opts.reducedMotion);
      if (hero) {
        // a little nearer to the camera, so grass blades and its own stand do not count as "in front"
        const from = friend.group.position;
        const g = friend.ghost;
        g.position.copy(from).setY(from.y + 0.6 * friend.group.scale.x);
        const d = g.position.distanceTo(world.camera.position);
        const k = Math.max(0.2, (d - 0.75) / d);
        g.position.lerp(world.camera.position, 1 - k);
        g.scale.setScalar(friend.group.scale.x * k * 0.96);
        g.rotation.y = friend.group.rotation.y;
      }
      if (hero && !opts.reducedMotion) rustle(dt, hero.state.x, hero.state.z);
      meadowFoot.value.set(friend.group.position.x, friend.group.position.z, hero ? 0.85 : 0);
      village?.update(dt, t, hero?.state ?? null);
      // the rainbow always arches across the back of the view (seen edge-on it would look like a pole)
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
        const hits = p.raycaster.intersectObjects(proxies, false);
        // the friend's press area is wider than its body: beside the body, the game behind it is what was meant
        const besideFriend =
          hits[0]?.object.userData.friend === true &&
          p.raycaster.ray.distanceToPoint(friendProxy.getWorldPosition(new Vector3())) >
            0.62 * friend.group.scale.x;
        const hit = (besideFriend ? hits.find((h) => h.object.userData.stage) : undefined) ?? hits[0];
        drag = {
          x: p.x,
          moved: false,
          id: hit?.object.userData.stage as StageId | undefined,
          friend: hit?.object.userData.friend === true,
          boat: hit?.object.userData.boat === true,
          tree: hit?.object.userData.tree === true,
          asker: hit?.object.userData.asker === true,
        };
        return;
      }
      if (!drag) return;
      if (p.type === 'move') {
        const dx = p.x - drag.x;
        if (!drag.moved && Math.abs(dx) < DRAG_START) return;
        drag.moved = true;
        // the island follows the finger: dragging right brings the left side round
        hero?.turn(-dx * TURN);
        return;
      }
      // up
      const { moved, id, friend: friendTap, boat: boatTap, tree: treeTap, asker } = drag;
      drag = null;
      if (moved) {
        hero?.release();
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
      if (asker) {
        hero?.goTo('favor');
        return;
      }
      // a press on a game: go there; a second press (or one on the game beside the friend) goes in
      if (id) {
        if (id === hero?.place) opts.onEnter(id);
        else hero?.goTo(id);
        return;
      }
      // a press on the ground: go there
      if (!hero || !p.raycaster.ray.intersectPlane(groundPlane, groundHit)) return;
      if (Math.hypot(groundHit.x, groundHit.z) > WALK_EDGE + 0.6) return;
      const to = hero.goToPoint(groundHit.x, groundHit.z);
      world.particles.emit('sparkle', new Vector3(to.x, 0.35, to.z), 8);
    },
    dispose() {
      meadowFoot.value.set(0, 0, 0);
      gone = true;
      if (world.currentGrade === grade) world.setGrade(null);
      if (land?.underwater) world.clearMood();
      scenery?.dispose?.();
      releaseTree(root);
      mirror?.dispose();
    },
  };
}
