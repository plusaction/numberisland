/** Shared diorama pieces for stage scenes: table base, camera, hit proxies, disposal. */
import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicNodeMaterial,
  type Object3D,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
} from 'three/webgpu';
import { markStatic, mergeStatic } from '../../engine/geo/merge';
import { releaseTree } from '../../engine/geo/release';
import { disc, roundedBox, waterPlane, waterRing } from '../../engine/geo/shapes';
import { beach, type Outline, washStrip } from '../../engine/geo/shore';
import { PALETTE } from '../../engine/palette';
import { playland } from '../../engine/scenery/playland';
import {
  lawnMaterial,
  sandMaterial,
  tableMaterial,
  toyMaterial,
  waterMaterial,
  woodMaterial,
} from '../../engine/tsl/materials';
import { beachMaterial, washMaterial } from '../../engine/tsl/shore-materials';
import { WAVES_SEA } from '../../engine/water/waves';
import { capLightness, type RenderWorld } from '../../engine/world';

export function stageCamera(world: RenderWorld, dist = 12, height = 9, fov = 38, lookY = 0.4) {
  world.camera.fov = fov;
  world.camera.updateProjectionMatrix();
  world.camera.position.set(0, height, dist);
  world.camera.lookAt(0, lookY, 0);
  world.setGround(0, 7); // diorama top (bodies roll off the edge onto the table)
}

/** Screen room the HUD takes, as fractions of the screen height/width (top bar + goal box, bottom keys). */
export interface FitMargins {
  top: number;
  bottom: number;
  side: number;
}

const corner = new Vector3();
const center = new Vector3();
const dir = new Vector3();
const up = new Vector3();

/** The window's shape in a word: the play area is framed again whenever it changes. */
export const viewShape = (world: RenderWorld): string =>
  `${world.camera.aspect.toFixed(3)}|${world.camera.zoom.toFixed(3)}`;

type P3 = { x: number; y: number; z: number };

/** Corners of a box, for `fitCameraToPoints`. */
export function boxPoints(min: P3, max: P3): P3[] {
  return Array.from({ length: 8 }, (_, i) => ({
    x: i & 1 ? max.x : min.x,
    y: i & 2 ? max.y : min.y,
    z: i & 4 ? max.z : min.z,
  }));
}

/**
 * Point the camera so the play area fills the free part of the screen (D65): the points (corners of the
 * things that must show — pans, shelves, tags) are seen from `pitchDeg` above the horizon, as close as can be
 * while every point stays inside the margins, centred between the HUD bars. Runs only when the screen shape
 * changes (a few hundred projections).
 */
/** The points the camera was last framed on, per world (D68: floating decor keeps out of their sight lines). */
const framed = new WeakMap<RenderWorld, readonly P3[]>();
export function framedPoints(world: RenderWorld): readonly P3[] | undefined {
  return framed.get(world);
}

export function fitCameraToPoints(world: RenderWorld, pts: readonly P3[], pitchDeg: number, m: FitMargins) {
  framed.set(world, pts);
  const cam = world.camera;
  let lo = { x: Infinity, y: Infinity, z: Infinity };
  let hi = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const p of pts) {
    lo = { x: Math.min(lo.x, p.x), y: Math.min(lo.y, p.y), z: Math.min(lo.z, p.z) };
    hi = { x: Math.max(hi.x, p.x), y: Math.max(hi.y, p.y), z: Math.max(hi.z, p.z) };
  }
  center.set((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, (lo.z + hi.z) / 2);
  const a = (pitchDeg * Math.PI) / 180;
  dir.set(0, Math.sin(a), Math.cos(a));
  up.set(0, Math.cos(a), -Math.sin(a));
  const xLim = 1 - m.side * 2;
  const yHi = 1 - m.top * 2;
  const yLo = -1 + m.bottom * 2;
  let shift = 0;
  const extent = (d: number) => {
    cam.position.copy(center).addScaledVector(dir, d).addScaledVector(up, shift);
    cam.lookAt(corner.copy(center).addScaledVector(up, shift));
    cam.updateMatrixWorld(true);
    let x = 0;
    let yl = Infinity;
    let yh = -Infinity;
    for (const p of pts) {
      corner.set(p.x, p.y, p.z).project(cam);
      x = Math.max(x, Math.abs(corner.x));
      yl = Math.min(yl, corner.y);
      yh = Math.max(yh, corner.y);
    }
    return { x, lo: yl, hi: yh };
  };
  let d = 20;
  for (let pass = 0; pass < 3; pass++) {
    let near = 2;
    let far = 120;
    for (let i = 0; i < 28; i++) {
      d = (near + far) / 2;
      const e = extent(d);
      if (e.x <= xLim && e.hi - e.lo <= yHi - yLo) far = d;
      else near = d;
    }
    d = far;
    // slide the view so the area sits in the middle of the free band between the HUD bars
    const e = extent(d);
    const off = (e.lo + e.hi) / 2 - (yHi + yLo) / 2;
    const halfH = (Math.tan((cam.fov * Math.PI) / 360) * d) / Math.max(0.3, cam.zoom);
    shift += off * halfH;
  }
  extent(d);
}

/**
 * Diorama on a polished wooden play table: felt-like top (grainy, coloured), wooden rim, and a glossy table
 * that reflects the toys (environment reflections everywhere, screen-space reflections on the ultra tier).
 * All parts are static and share cached geometry/materials.
 */
/**
 * What the diorama stands on: the first island's games sit on a wooden play table; the rainbow island's
 * games float in the same sea as their island (D67 — a big brown table filled the top of the screen there).
 */
/** The rainbow island's pink-white sand (its hub beach). */
const BEACH = '#ffe0ef';

/** 'cloud': the cloud city's games float on a soft cloud sea (V2 art review — the brown table read as dirt). */
/** 'reef': the coral village's games stand on the sea bed (V3 5.2); `reefStage` adds what lives round it. */
export type DioramaFloor = 'table' | 'sea' | 'cloud' | 'reef';

/** The sea bed: the coral village's own (a blue-green sand). */
const REEF_BED = '#a8d3cc';
const REEF_RIM = '#f6dfae';

const tint = new Color();
const hsl = { h: 0, s: 0, l: 0 };

/** The band under the play top: cloud, sea sand or wood. */
const rimMaterial = (floor: DioramaFloor, wood: string) =>
  floor === 'cloud'
    ? sandMaterial('#ffffff')
    : floor === 'reef'
      ? sandMaterial(REEF_RIM)
      : woodMaterial(wood);

function floorOf(floor: DioramaFloor, ground: string): Object3D[] {
  if (floor === 'table') {
    const table = new Mesh(disc(30, 0.3, 64), tableMaterial('#c4936a'));
    table.position.y = -1.3;
    table.receiveShadow = true;
    return [table, playland(ground)];
  }
  if (floor === 'cloud') {
    return []; // the cloud city's sky comes with `cloudTop` (cloud-sea.ts)
  }
  if (floor === 'reef') {
    const bed = new Mesh(disc(60, 0.3, 48), sandMaterial(REEF_BED));
    bed.position.y = -1.3;
    bed.receiveShadow = true;
    return [bed];
  }
  // the hub's sea (no live mirror here: one less full render per frame), flat to the horizon beyond r 22
  const mat = waterMaterial('#1a86b4', '#3cc4d6', 22, WAVES_SEA, true, undefined, 8.6);
  const sea = new Mesh(waterPlane(22, 64), mat);
  sea.position.y = SEA_Y;
  sea.receiveShadow = true;
  const far = new Mesh(waterRing(22, 140), mat);
  far.position.y = SEA_Y;
  return [sea, far];
}

/**
 * In the rainbow island's sea the play top is under a bright open sky: very pale pastels wash out to white
 * there, so they are deepened a little (D71).
 */
export const SEA_GROUND_MAX_L = 0.82;
/** …and given at least this much colour, so a near-grey pastel still reads as pink, mint or lilac. */
export const SEA_GROUND_MIN_SAT = 0.45;
/** …but not more than this, so a darkened near-white stays a candy pastel rather than a loud colour. */
export const SEA_GROUND_MAX_SAT = 0.58;
/** On the play table: pale felt under the lamp is no more than this bright, so the toys on it stand out (D156). */
export const TABLE_GROUND_MAX_L = 0.8;
export function groundTone(color: string, floor: DioramaFloor): string {
  if (floor === 'table') return capLightness(color, TABLE_GROUND_MAX_L, 0.45, 0.62);
  // sand and cream: under the blue sky a soft yellow turned khaki, so these lean to a warm, fuller gold (D93)
  tint.set(color).getHSL(hsl, SRGBColorSpace);
  const deg = hsl.h * 360;
  if (deg > 28 && deg < 68)
    return `#${tint.setHSL((deg - 7) / 360, 0.86, Math.min(hsl.l, SEA_GROUND_MAX_L), SRGBColorSpace).getHexString()}`;
  return capLightness(color, SEA_GROUND_MAX_L, SEA_GROUND_MIN_SAT, SEA_GROUND_MAX_SAT);
}

/** The play top's surface: a green one is a lawn, any other colour felt or sand (v4.1). */
function topMaterial(color: string, floor: DioramaFloor) {
  const tone = groundTone(color, floor);
  tint.set(tone).getHSL(hsl, SRGBColorSpace);
  const deg = hsl.h * 360;
  return deg > 78 && deg < 150 && hsl.s > 0.2 ? lawnMaterial(tone) : sandMaterial(tone);
}

export function baseDiorama(color: string = PALETTE.sand, radius = 7, floor: DioramaFloor = 'table'): Group {
  const g = new Group();
  const base = new Mesh(disc(radius, 0.9, 96), topMaterial(color, floor));
  base.position.y = -0.45;
  base.receiveShadow = true;
  g.add(base);
  if (floor !== 'sea') {
    const rim = new Mesh(disc(radius + 0.25, 0.4, 96), rimMaterial(floor, '#9a6a48'));
    rim.position.y = -0.95;
    rim.castShadow = true;
    g.add(rim);
  }
  for (const o of floorOf(floor, color)) g.add(o); // (an empty `add()` complains)
  return g;
}

/** The sea lies this low; the beach starts a small step under the play top. */
const SEA_Y = -0.8;
const BEACH_Y = -0.1;
/** How far the edge of a play top lies from its middle, by the angle round it (its shape, see `mapDiorama`). */
export function outlineOf(shape: GroundShape, r: number): Outline {
  switch (shape) {
    case 'round':
      return () => r;
    case 'blob':
      return (a) => 1 / Math.hypot(Math.cos(a) / (r * 1.14), Math.sin(a) / (r * 0.9));
    case 'square':
      return (a) => {
        // the straight sides, their corners cut round
        const side = (r * 0.9) / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
        return Math.min(side, r * 0.9 * Math.SQRT2 - 0.3);
      };
    case 'hex':
      // corners at 0°, 60° … from the far side: the flat sides lie between
      return (a) => {
        const third = Math.PI / 3;
        const from = (((a - Math.PI / 2) % third) + third) % third;
        return (r * 1.06 * Math.cos(third / 2)) / Math.cos(from - third / 2);
      };
    case 'flower':
      return (a) => {
        let far = r * 0.82;
        for (let i = 0; i < 5; i++) {
          const off = a - ((i / 5) * Math.PI * 2 + Math.PI / 2);
          const side = r * 0.62 * Math.sin(off);
          const half = r * 0.42;
          if (Math.cos(off) > 0 && Math.abs(side) < half)
            far = Math.max(far, r * 0.62 * Math.cos(off) + Math.sqrt(half * half - side * side));
        }
        return far;
      };
  }
}

/** Round a play top in the sea: the beach that runs down into it and the waves that come in (v4.1, D156). */
function coastOf(shape: GroundShape, radius: number): Mesh[] {
  const key = `${shape}|${radius}`;
  const edge = outlineOf(shape, radius);
  const from: Outline = (a) => edge(a) + 0.08;
  const coast: Outline = (a) =>
    edge(a) + 0.86 + 0.09 * Math.sin(5 * a + 0.6) + 0.07 * Math.sin(8 * a + 2.1) + 0.04 * Math.sin(13 * a);
  const deep = SEA_Y - BEACH_Y;
  const sand = new Mesh(beach(key, from, coast, deep), beachMaterial(BEACH, deep));
  sand.position.y = BEACH_Y;
  sand.receiveShadow = true;
  const wash = new Mesh(washStrip(key, from, coast, deep), washMaterial('#a4ecea'));
  wash.position.y = BEACH_Y;
  wash.receiveShadow = true;
  wash.name = 'wash';
  return [sand, wash];
}

export type GroundShape = 'round' | 'square' | 'hex' | 'blob' | 'flower';

/**
 * A map's diorama (D62): the same play table, but the felt top takes the map's shape — round, rounded
 * square, hexagon, a soft blob or a five-petal flower — with a matching wooden rim underneath.
 */
export function mapDiorama(
  shape: GroundShape,
  color: string,
  radius = 7,
  rimColor = '#9a6a48',
  floor: DioramaFloor = 'table',
): Group {
  if (shape === 'round') {
    const round = baseDiorama(color, radius, floor);
    if (floor === 'sea') round.add(...coastOf(shape, radius));
    return round;
  }
  const g = new Group();
  const top = (r: number, h: number, mat: ReturnType<typeof sandMaterial>): Object3D => {
    let m: Mesh;
    if (shape === 'square') m = new Mesh(roundedBox(r * 1.8, h, r * 1.8, 0.6), mat);
    else if (shape === 'hex') m = new Mesh(new CylinderGeometry(r * 1.06, r * 1.06, h, 6), mat);
    else if (shape === 'blob') {
      m = new Mesh(disc(r, h, 96), mat);
      m.scale.set(1.14, 1, 0.9);
    } else {
      // flower: a round middle and five round petals around it
      m = new Mesh(disc(r * 0.82, h, 64), mat);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
        const petal = new Mesh(disc(r * 0.42, h, 48), mat);
        // each petal a hair lower than the last: at one height their overlaps flickered (z-fighting)
        petal.position.set(Math.cos(a) * r * 0.62, -0.008 * (i + 1), Math.sin(a) * r * 0.62);
        m.add(petal);
      }
      // six discs of one stuff: drawn as one
      const whole = new Group();
      whole.add(markStatic(m));
      mergeStatic(whole);
      return whole;
    }
    return m;
  };
  const base = top(radius, 0.9, topMaterial(color, floor));
  base.position.y = -0.45;
  base.traverse((o) => {
    o.receiveShadow = true;
  });
  g.add(base);
  // in the sea there is a beach instead (`coastOf`); on the table the rim is wood
  if (floor !== 'sea') {
    const rim = top(radius + 0.25, 0.4, rimMaterial(floor, rimColor));
    rim.position.y = -0.95;
    rim.traverse((o) => {
      o.castShadow = true;
    });
    g.add(rim);
  }
  if (floor === 'sea') g.add(...coastOf(shape, radius));
  for (const o of floorOf(floor, color)) g.add(o); // (an empty `add()` complains)
  return g;
}

const proxyMat = new MeshBasicNodeMaterial({ transparent: true, opacity: 0, depthWrite: false });
proxyMat.userData.shared = true;
/**
 * Hit proxies live on their own layer: the camera never renders them (no invisible draw calls, no ghost
 * shapes in the depth/normal buffers used by contact shadows), but the pointer raycaster tests it.
 */
export const HIT_LAYER = 1;
/** Invisible generous tap target (≥ 64 px at 1080p). */
export function hitSphere(radius: number, id: number): Mesh {
  const m = new Mesh(new SphereGeometry(radius, 8, 6), proxyMat);
  m.layers.set(HIT_LAYER);
  m.userData.hit = id;
  return m;
}
export function hitCylinder(radius: number, height: number, id: number): Mesh {
  const m = new Mesh(new CylinderGeometry(radius, radius, height, 8), proxyMat);
  m.layers.set(HIT_LAYER);
  m.userData.hit = id;
  return m;
}
export function hitBox(w: number, h: number, d: number, id: number): Mesh {
  const m = new Mesh(new BoxGeometry(w, h, d), proxyMat);
  m.layers.set(HIT_LAYER);
  m.userData.hit = id;
  return m;
}

/** Is this object (and every parent) shown? Hidden things must not catch taps meant for others. */
export function shown(o: Object3D | null): boolean {
  for (let x = o; x; x = x.parent) if (!x.visible) return false;
  return true;
}

/**
 * The id under the pointer: nearest hit first, but hidden proxies (a caught fish, a cut wire, an opened
 * thing) are skipped, and so are ids `accept` refuses — those must never swallow a tap meant for something
 * behind them (user report: "one number per round can't be tapped").
 */
export function hitId(
  objects: Object3D[],
  raycaster: { intersectObjects(o: Object3D[], r: boolean): { object: Object3D }[] },
  accept?: (id: number) => boolean,
): number | null {
  for (const h of raycaster.intersectObjects(objects, false)) {
    const id = h.object.userData.hit;
    if (typeof id !== 'number' || !shown(h.object)) continue;
    if (accept && !accept(id)) continue;
    return id;
  }
  return null;
}

/**
 * Screen-space pick (for small things that move and crowd together, like fish): the candidate whose
 * on-screen points (body, number badge) are nearest the finger, within `reach` (fraction of screen height).
 */
export function nearestOnScreen(
  px: number,
  py: number,
  aspect: number,
  candidates: { id: number; points: { x: number; y: number }[] }[],
  reach = 0.17,
): number | null {
  let best: number | null = null;
  let bestD = reach * 2; // NDC spans 2 units of height
  for (const c of candidates)
    for (const p of c.points) {
      const d = Math.hypot((p.x - px) * aspect, p.y - py);
      if (d < bestD) {
        bestD = d;
        best = c.id;
      }
    }
  return best;
}

export function disposeTree(root: Object3D) {
  releaseTree(root);
}
