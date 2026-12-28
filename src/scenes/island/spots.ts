/** Where things stand on the islands (degrees round it, distance from the middle) — data only, no models. */
import type { FavorId } from '../../domain/favors';
import type { DecorId } from '../../domain/meta';
import type { IslandId } from '../../domain/stage/types';
import type { Obstacle } from './paths';
import { besideSpot } from './walk';

/**
 * How big the things are on each island: the first two have eight doors, so theirs are a little smaller.
 * (All spots were searched for by a program: nothing touches, and the friend can walk to every door and every
 * friend when all fifteen things of an island stand — `tests/e2e/favor.spec.ts` keeps it so.)
 */
export const THING_SCALE = { 1: 0.85, 2: 0.85, 3: 1, 4: 1 } as const;

/** Where each one stands: [angle°, radius]. */
export const DECOR_SPOT: Record<DecorId, readonly [number, number]> = {
  flags: [24, 4.2],
  lanterns: [247, 4.4],
  balloons: [151, 3.3],
  bench: [54, 2.8],
  windmill: [164, 5.4],
  swing: [119, 3.3],
  fountain: [288, 2.1],
  kite: [305, 6.1],
  lighthouse: [273, 6.1],
  rainbow: [0, 0],
  lollipops: [39, 3.2],
  seesaw: [66, 3.1],
  bubbler: [265, 3.1],
  flowerArch: [237, 2.5],
  drum: [148, 3.5],
  slide: [192, 2.8],
  starLamp: [345, 3.4],
  carousel: [66, 6],
  skyBalloon: [160, 5.2],
  ferris: [22, 5.2],
  // the cloud city and the coral village (v4.0): four portals, so there is room inside the ring too
  lampPosts: [81, 2.5],
  flowerBus: [18, 5.9],
  iceStand: [333, 4.4],
  robot: [162, 2.8],
  pinwheel: [249, 2.7],
  cloudSofa: [351, 2.5],
  gumball: [153, 4.5],
  plane: [210, 5.9],
  miniRocket: [342, 6.0],
  starBench: [246, 5.0],
  coralArch: [38, 4.8],
  treasure: [2, 2.4],
  seahorse: [189, 2.5],
  crab: [155, 4.3],
  turtle: [297, 4.3],
  jellyLamp: [280, 2.5],
  whaleFountain: [63, 4.4],
  bubbleMachine: [18, 3.2],
  littleBoat: [324, 5],
  pearlFountain: [117, 4.4],
};

/** How much room each one takes on the ground (for the friend's stroll); 0 = out of reach / in the sky. */
export const DECOR_SIZE: Record<DecorId, number> = {
  flags: 0.95,
  lanterns: 0.4,
  balloons: 0.45,
  bench: 0.7,
  windmill: 0.7,
  swing: 0.85,
  fountain: 0.75,
  kite: 0.3,
  lighthouse: 0.6,
  rainbow: 0,
  lollipops: 0.6,
  seesaw: 0.8,
  bubbler: 0.5,
  flowerArch: 0.8,
  drum: 0.5,
  slide: 0.8,
  starLamp: 0.35,
  carousel: 0.95,
  skyBalloon: 0,
  ferris: 0.9,
  lampPosts: 0.45,
  flowerBus: 0.6,
  iceStand: 0.6,
  robot: 0.45,
  pinwheel: 0.45,
  cloudSofa: 0.55,
  gumball: 0.45,
  plane: 0.6,
  miniRocket: 0.5,
  starBench: 0.6,
  coralArch: 0.6,
  treasure: 0.5,
  seahorse: 0.4,
  crab: 0.5,
  turtle: 0.6,
  jellyLamp: 0.4,
  whaleFountain: 0.6,
  bubbleMachine: 0.5,
  littleBoat: 0.6,
  pearlFountain: 0.55,
};

/** The things the friends' favours put there: angle, distance, room, and how far it is solid (0 = walk over it). */
export const FAVOR_SPOT: Record<FavorId, readonly [number, number, number, number?]> = {
  ducks: [85, 3.1, 0.62],
  picnic: [225, 6.2, 0.7, 0.42],
  trampoline: [115, 5.3, 0.62],
  podium: [30, 5.45, 0.6],
  stage: [331, 5.6, 0.75],
  signal: [214, 3.3, 0.45],
  leafUmbrella: [247, 5.8, 0.55, 0.3],
  honeyJar: [289, 4.5, 0.5],
  fruitCart: [342, 4.7, 0.6],
  blockTower: [245, 4.05, 0.55],
  telescope: [225, 4.3, 0.75],
  piggy: [45, 3.3, 0.65],
  hopscotch: [129, 3.2, 0.9, 0],
  postbox: [201, 2.7, 0.45],
  clockTower: [312, 3.3, 0.6],
  pearl: [42, 3.3, 0.7],
  xylophone: [321, 3.3, 0.75],
  bubbleHoops: [129, 3.2, 0.7],
  lampBuoy: [225, 3.5, 0.5],
  coralHarp: [81, 2.5, 0.5],
};

const spotAt = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r };
};

/** A thing on the ground, as the walking friend meets it (null: out of reach). */
export function thingRoom(
  island: IslandId,
  [deg, dist, room, solid]: readonly [number, number, number, number?],
): Obstacle | null {
  const scale = THING_SCALE[island];
  const r = room * scale;
  return r ? { ...spotAt(deg, dist), r, solid: solid === undefined ? r * 0.75 : solid * scale } : null;
}

/** Where the friend who asks waits: beside the place of its thing. */
export function askerRoom(
  island: IslandId,
  id: FavorId,
  obstacles: readonly Obstacle[],
  edge: number,
): Obstacle {
  const [deg, dist, r] = FAVOR_SPOT[id];
  const thing = { ...spotAt(deg, dist), r: r * THING_SCALE[island] * 0.85 };
  return { ...besideSpot({ obstacles, edge, body: 0.42 }, thing, 0.08), r: 0.4, solid: 0.25 };
}
