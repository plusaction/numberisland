/**
 * Land with a coast (v4.1, D156): shapes made of rings round an outline, so one function gives the lawn with its
 * rolled edge, the beach that runs down into the sea and the strip of water the waves wash over.
 */
import { BufferGeometry, Float32BufferAttribute } from 'three/webgpu';
import { cached } from './shapes';

/** How far the edge lies from the middle, by the angle round it. */
export type Outline = (a: number) => number;

/** Where a hub's sea meets its sand: bays and little capes round a radius of 7.75. */
export const COAST: Outline = (a) =>
  7.75 + 0.2 * Math.sin(3 * a + 0.9) + 0.12 * Math.sin(5 * a + 2.3) + 0.06 * Math.sin(9 * a + 0.7);

/** The lawn's edge: never outside the round one it replaces (r 6.6), so nothing on it stands in the air. */
export const LAWN_EDGE: Outline = (a) =>
  6.62 + 0.05 * Math.sin(7 * a + 1.1) + 0.035 * Math.sin(12 * a + 0.4) + 0.025 * Math.sin(19 * a + 2);

/**
 * Rings from the inside out. `rings` gives each ring's radius for an angle and its height; `uv.x` runs from 0 at the
 * first ring to 1 at the last. `closed` fills the middle.
 */
export function ringLand(
  key: string,
  rings: readonly { r: Outline; y: number | Outline }[],
  { segments = 160, closed = false }: { segments?: number; closed?: boolean } = {},
): BufferGeometry {
  return cached(`land|${key}`, () => {
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const n = rings.length;
    rings.forEach(({ r, y }, i) => {
      for (let s = 0; s < segments; s++) {
        const a = (s / segments) * Math.PI * 2;
        const d = r(a);
        pos.push(Math.cos(a) * d, typeof y === 'number' ? y : y(a), Math.sin(a) * d);
        uv.push(i / (n - 1), s / segments);
      }
    });
    const at = (i: number, s: number) => i * segments + (s % segments);
    for (let i = 0; i + 1 < n; i++)
      for (let s = 0; s < segments; s++)
        idx.push(at(i, s), at(i, s + 1), at(i + 1, s + 1), at(i, s), at(i + 1, s + 1), at(i + 1, s));
    if (closed) {
      const mid = pos.length / 3;
      const y = rings[0]?.y ?? 0;
      pos.push(0, typeof y === 'number' ? y : y(0), 0);
      uv.push(0, 0);
      for (let s = 0; s < segments; s++) idx.push(mid, at(0, s + 1), at(0, s));
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
}

const grow =
  (o: Outline, by: number): Outline =>
  (a) =>
    o(a) + by;
/** Between two outlines. */
const between =
  (from: Outline, to: Outline, t: number): Outline =>
  (a) =>
    from(a) + (to(a) - from(a)) * t;

/** A lawn's top with a rolled edge, `h` high, its top at y = 0. */
export const rolledLawn = (key: string, edge: Outline, h: number, segments = 200) =>
  ringLand(
    `lawn|${key}|${h}`,
    [
      { r: () => 3, y: 0 },
      { r: () => 5.4, y: 0 },
      { r: grow(edge, -0.2), y: 0 },
      { r: grow(edge, -0.11), y: -0.012 },
      { r: grow(edge, -0.045), y: -0.05 },
      { r: grow(edge, -0.008), y: -0.11 },
      { r: edge, y: -0.17 },
      { r: grow(edge, -0.03), y: -h },
    ],
    { segments, closed: true },
  );

/** The sand's height down the beach: share of the way to the water line, share of the sea's depth. */
const SLOPE = [
  [-0.25, 0],
  [0, 0.02],
  [0.2, 0.1],
  [0.42, 0.28],
  [0.62, 0.52],
  [0.8, 0.76],
  [1, 1],
] as const;
function slopeAt(t: number): number {
  for (let i = 1; i < SLOPE.length; i++) {
    const [t0, y0] = SLOPE[i - 1] as readonly [number, number];
    const [t1, y1] = SLOPE[i] as readonly [number, number];
    if (t <= t1) return y0 + ((y1 - y0) * Math.max(0, t - t0)) / (t1 - t0);
  }
  return 1;
}

/**
 * A beach from the flat sand at `from` (y = 0) down through the water line `coast` (y = `sea`) to the shallows.
 * It is steepest just above the water, as sand is where the waves gnaw at it.
 */
export function beach(key: string, from: Outline, coast: Outline, sea: number, segments = 200) {
  return ringLand(
    `beach|${key}|${sea}`,
    [
      { r: (a) => from(a) - 1.6, y: 0 },
      ...SLOPE.map(([t, y]) => ({ r: between(from, coast, t), y: sea * y })),
      { r: grow(coast, 0.35), y: sea * 1.35 },
      { r: grow(coast, 1.1), y: sea * 1.9 },
    ],
    { segments },
  );
}

/** The strip the waves wash over, from just up the sand (uv.x 0) out into the sea (uv.x 1). */
export const WASH_IN = 0.34;
export const WASH_OUT = 1.5;
/** How far over the still water it lies: the calm swell by the beach stays under it. */
const WASH_LIFT = 0.05;
export const washStrip = (key: string, from: Outline, coast: Outline, sea: number, segments = 200) =>
  ringLand(
    `wash|${key}|${sea}`,
    Array.from({ length: 13 }, (_, i) => {
      const d = -WASH_IN + ((WASH_IN + WASH_OUT) * i) / 12;
      return {
        r: grow(coast, d),
        // up the beach it lies on the sand, past the water line on the water
        y: (a: number) =>
          Math.max(sea + WASH_LIFT, d < 0 ? sea * slopeAt(1 + d / (coast(a) - from(a))) + 0.014 : -9),
      };
    }),
    { segments },
  );
