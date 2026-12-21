/**
 * Monster-dex guests (V3 3.1) as plain shape data: a body, something on top, something at the sides and
 * something low down. The same 2D front view feeds the dex card (SVG) and the silhouette check (F2), so a
 * guest that looks different on the card is also measured as different. Pure, no DOM.
 *
 * Frame: x in [-1.6, 1.6] (0 = middle), y in [-0.1, 3.1] (0 = the ground), y grows upward: every part of
 * every guest (wide wings, tall ears) fits inside it.
 */

export const BODIES = ['ball', 'tall', 'wide', 'pear', 'drop', 'box'] as const;
export const TOPS = ['none', 'ears', 'pointy', 'bunny', 'antenna', 'horn', 'crest'] as const;
export const SIDES = ['none', 'arms', 'wings', 'fins'] as const;
export const LOWS = ['none', 'feet', 'tail'] as const;

export type Body = (typeof BODIES)[number];
export type Top = (typeof TOPS)[number];
export type Side = (typeof SIDES)[number];
export type Low = (typeof LOWS)[number];

export interface Look {
  body: Body;
  top: Top;
  side: Side;
  low: Low;
  /** 1, 2 or 3 eyes (inside the body: the card shows them, the silhouette does not). */
  eyes: 1 | 2 | 3;
}

/** What a shape paints on the card: the body colour, the accent colour, or a face part. */
export type Part = 'body' | 'accent' | 'eye' | 'pupil' | 'cheek' | 'mouth';

export type Shape =
  | { kind: 'ellipse'; part: Part; cx: number; cy: number; rx: number; ry: number; rot?: number }
  | { kind: 'poly'; part: Part; pts: readonly (readonly [number, number])[] };

export const FRAME = { x0: -1.6, x1: 1.6, y0: -0.1, y1: 3.1 } as const;

interface BodyFrame {
  shapes: Shape[];
  /** Height of the top of the head, half-width there, middle height and half-width at the middle. */
  top: number;
  topHalf: number;
  midY: number;
  midHalf: number;
  /** Where the face sits. */
  faceY: number;
}

function bodyFrame(b: Body): BodyFrame {
  const e = (cx: number, cy: number, rx: number, ry: number): Shape => ({
    kind: 'ellipse',
    part: 'body',
    cx,
    cy,
    rx,
    ry,
  });
  switch (b) {
    case 'ball':
      return {
        shapes: [e(0, 0.78, 0.72, 0.72)],
        top: 1.5,
        topHalf: 0.55,
        midY: 0.78,
        midHalf: 0.72,
        faceY: 0.92,
      };
    case 'tall':
      return {
        shapes: [e(0, 0.98, 0.5, 0.94)],
        top: 1.92,
        topHalf: 0.36,
        midY: 1.0,
        midHalf: 0.5,
        faceY: 1.3,
      };
    case 'wide':
      return {
        shapes: [e(0, 0.56, 0.98, 0.54)],
        top: 1.1,
        topHalf: 0.7,
        midY: 0.56,
        midHalf: 0.98,
        faceY: 0.66,
      };
    case 'pear':
      return {
        shapes: [e(0, 0.5, 0.8, 0.5), e(0, 1.12, 0.46, 0.44)],
        top: 1.56,
        topHalf: 0.34,
        midY: 0.5,
        midHalf: 0.8,
        faceY: 1.16,
      };
    case 'drop':
      return {
        shapes: [
          e(0, 0.62, 0.68, 0.62),
          {
            kind: 'poly',
            part: 'body',
            pts: [
              [-0.5, 0.92],
              [0.5, 0.92],
              [0.06, 1.8],
              [-0.06, 1.8],
            ],
          },
        ],
        top: 1.8,
        topHalf: 0.16,
        midY: 0.62,
        midHalf: 0.68,
        faceY: 0.72,
      };
    case 'box':
      return {
        shapes: [
          {
            kind: 'poly',
            part: 'body',
            pts: [
              [-0.56, 0.04],
              [0.56, 0.04],
              [0.7, 0.18],
              [0.7, 1.16],
              [0.56, 1.3],
              [-0.56, 1.3],
              [-0.7, 1.16],
              [-0.7, 0.18],
            ],
          },
        ],
        top: 1.3,
        topHalf: 0.6,
        midY: 0.66,
        midHalf: 0.7,
        faceY: 0.8,
      };
  }
}

const mirror = (s: Shape): Shape =>
  s.kind === 'ellipse'
    ? { ...s, cx: -s.cx, ...(s.rot !== undefined ? { rot: -s.rot } : {}) }
    : { ...s, pts: s.pts.map(([x, y]) => [-x, y] as const).reverse() };

const pair = (s: Shape): Shape[] => [s, mirror(s)];

function topShapes(t: Top, f: BodyFrame): Shape[] {
  const T = f.top;
  const w = Math.max(f.topHalf, 0.3);
  switch (t) {
    case 'none':
      return [];
    case 'ears':
      return pair({ kind: 'ellipse', part: 'body', cx: w * 0.72, cy: T - 0.06, rx: 0.22, ry: 0.22 });
    case 'pointy':
      return pair({
        kind: 'poly',
        part: 'body',
        pts: [
          [w * 0.2, T - 0.16],
          [w * 0.95, T - 0.2],
          [w * 0.75, T + 0.46],
        ],
      });
    case 'bunny':
      return pair({
        kind: 'ellipse',
        part: 'body',
        cx: w * 0.42,
        cy: T + 0.36,
        rx: 0.13,
        ry: 0.46,
        rot: -0.18,
      });
    case 'antenna':
      return [
        ...pair({
          kind: 'poly',
          part: 'accent',
          pts: [
            [0.14, T - 0.1],
            [0.2, T - 0.1],
            [0.46, T + 0.5],
            [0.4, T + 0.52],
          ],
        }),
        ...pair({ kind: 'ellipse', part: 'accent', cx: 0.44, cy: T + 0.56, rx: 0.12, ry: 0.12 }),
      ];
    case 'horn':
      return [
        {
          kind: 'poly',
          part: 'accent',
          pts: [
            [-0.17, T - 0.12],
            [0.17, T - 0.12],
            [0, T + 0.58],
          ],
        },
      ];
    case 'crest':
      return [-1, 0, 1].map(
        (i): Shape => ({
          kind: 'poly',
          part: 'accent',
          pts: [
            [i * 0.3 - 0.15, T - 0.14],
            [i * 0.3 + 0.15, T - 0.14],
            [i * 0.3, T + (i === 0 ? 0.42 : 0.3)],
          ],
        }),
      );
  }
}

function sideShapes(s: Side, f: BodyFrame): Shape[] {
  const x = f.midHalf;
  const y = f.midY;
  switch (s) {
    case 'none':
      return [];
    case 'arms':
      return pair({
        kind: 'ellipse',
        part: 'body',
        cx: x + 0.12,
        cy: y - 0.02,
        rx: 0.24,
        ry: 0.11,
        rot: -0.55,
      });
    case 'wings':
      return pair({
        kind: 'ellipse',
        part: 'accent',
        cx: x + 0.26,
        cy: y + 0.32,
        rx: 0.36,
        ry: 0.2,
        rot: 0.6,
      });
    case 'fins':
      return pair({
        kind: 'poly',
        part: 'accent',
        pts: [
          [x - 0.08, y + 0.14],
          [x + 0.42, y - 0.24],
          [x - 0.04, y - 0.22],
        ],
      });
  }
}

function lowShapes(l: Low, f: BodyFrame): Shape[] {
  switch (l) {
    case 'none':
      return [];
    case 'feet':
      return pair({
        kind: 'ellipse',
        part: 'body',
        cx: Math.min(0.46, f.midHalf * 0.6),
        cy: 0.08,
        rx: 0.24,
        ry: 0.11,
      });
    case 'tail':
      return [
        {
          kind: 'ellipse',
          part: 'accent',
          cx: f.midHalf + 0.12,
          cy: 0.3,
          rx: 0.34,
          ry: 0.12,
          rot: 0.7,
        },
      ];
  }
}

function faceShapes(look: Look, f: BodyFrame): Shape[] {
  const y = f.faceY;
  const xs = look.eyes === 1 ? [0] : look.eyes === 2 ? [-0.2, 0.2] : [-0.26, 0, 0.26];
  const r = look.eyes === 1 ? 0.17 : look.eyes === 2 ? 0.12 : 0.095;
  const out: Shape[] = [];
  for (const x of xs) {
    out.push({ kind: 'ellipse', part: 'eye', cx: x, cy: y, rx: r, ry: r * 1.12 });
    out.push({
      kind: 'ellipse',
      part: 'pupil',
      cx: x + r * 0.15,
      cy: y - r * 0.1,
      rx: r * 0.52,
      ry: r * 0.6,
    });
  }
  out.push(...pair({ kind: 'ellipse', part: 'cheek', cx: 0.3, cy: y - 0.2, rx: 0.08, ry: 0.05 }));
  out.push({ kind: 'ellipse', part: 'mouth', cx: 0, cy: y - 0.24, rx: 0.08, ry: 0.045 });
  return out;
}

/** Every shape of a guest, back to front (the face last). */
export function lookShapes(look: Look): Shape[] {
  const f = bodyFrame(look.body);
  return [
    ...lowShapes(look.low, f),
    ...sideShapes(look.side, f),
    ...topShapes(look.top, f),
    ...f.shapes,
    ...faceShapes(look, f),
  ];
}

/** Face parts sit inside the body: they never change the outline. */
const OUTLINE_PARTS: ReadonlySet<Part> = new Set(['body', 'accent']);

function inside(s: Shape, x: number, y: number): boolean {
  if (s.kind === 'ellipse') {
    const c = Math.cos(-(s.rot ?? 0));
    const sn = Math.sin(-(s.rot ?? 0));
    const dx = x - s.cx;
    const dy = y - s.cy;
    const u = (dx * c - dy * sn) / s.rx;
    const v = (dx * sn + dy * c) / s.ry;
    return u * u + v * v <= 1;
  }
  // even-odd ray test
  let hit = false;
  const p = s.pts;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i] as readonly [number, number];
    const [xj, yj] = p[j] as readonly [number, number];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** The black-and-white front silhouette as an n×n mask (1 = guest), row 0 at the top. */
export function silhouette(look: Look, n = 48): Uint8Array {
  const shapes = lookShapes(look).filter((s) => OUTLINE_PARTS.has(s.part));
  const out = new Uint8Array(n * n);
  for (let r = 0; r < n; r++) {
    const y = FRAME.y1 - ((r + 0.5) / n) * (FRAME.y1 - FRAME.y0);
    for (let c = 0; c < n; c++) {
      const x = FRAME.x0 + ((c + 0.5) / n) * (FRAME.x1 - FRAME.x0);
      if (shapes.some((s) => inside(s, x, y))) out[r * n + c] = 1;
    }
  }
  return out;
}

/** How different two silhouettes are: pixels in one but not the other, over pixels in either (0 = same). */
export function silhouetteDiff(a: Uint8Array, b: Uint8Array): number {
  let xor = 0;
  let union = 0;
  for (let i = 0; i < a.length; i++) {
    const p = a[i] ?? 0;
    const q = b[i] ?? 0;
    if (p || q) union++;
    if (p !== q) xor++;
  }
  return union === 0 ? 0 : xor / union;
}
