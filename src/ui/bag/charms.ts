/**
 * The forty charms as plain shape data (V3 3.2): each is a few filled paths round (0, 0), about 34 units wide.
 * Every charm has its own outline — none is only a recolour of another (P9: shape first, colour second).
 */
import type { Keyring, KeyringGroup } from '../../domain/keyrings';
import { PLACE_COLORS } from '../../engine/palette';

export interface Bit {
  d: string;
  c: string;
  /** Drawn on top without the dark outline (seeds, facets, highlights). */
  top?: true;
}

const n1 = (v: number) => Math.round(v * 10) / 10;
/** An ellipse as a path. */
const oval = (x: number, y: number, rx: number, ry = rx) =>
  `M${n1(x - rx)} ${y}a${rx} ${ry} 0 1 0 ${n1(rx * 2)} 0a${rx} ${ry} 0 1 0 ${n1(-rx * 2)} 0z`;
type P = readonly [number, number];
const poly = (pts: readonly P[]) => `M${pts.map(([x, y]) => `${n1(x)} ${n1(y)}`).join('L')}z`;
/** Regular n-gon; with `r2` a star of n points. */
const ring = (n: number, r: number, r2?: number, turn = -90): P[] => {
  const k = r2 === undefined ? n : n * 2;
  return Array.from({ length: k }, (_, i) => {
    const a = ((turn + (i * 360) / k) * Math.PI) / 180;
    const q = r2 !== undefined && i % 2 ? r2 : r;
    return [Math.cos(a) * q, Math.sin(a) * q] as const;
  });
};

const LEAF = '#4fb56a';
const STEM = '#8a5a3c';
const leaf = (x: number, y: number): Bit => ({ d: `M${x} ${y}q3 -8 11 -7q-1 8 -11 7z`, c: LEAF });
const stem = (x: number, y: number, h = 6): Bit => ({
  d: `M${x - 1.2} ${y}l.6 ${-h}h2.2l-.4 ${h}z`,
  c: STEM,
});
const dots = (pts: readonly P[], r: number, c: string): Bit => ({
  d: pts.map(([x, y]) => oval(x, y, r, r * 1.4)).join(''),
  c,
  top: true,
});

const SHAPE: readonly (readonly Bit[])[] = [
  // star, heart, moon, water drop, flower
  [{ d: poly(ring(5, 17, 8)), c: '#ffc93c' }],
  [{ d: 'M0 15C-22 0 -17 -15 -8 -15Q-2 -15 0 -8Q2 -15 8 -15C17 -15 22 0 0 15z', c: '#ff6f91' }],
  [{ d: 'M5 -16A16.5 16.5 0 1 0 14 9A13.5 13.5 0 0 1 5 -16z', c: '#ffd97a' }],
  [{ d: 'M0 -17C5 -8 13 -1 13 5.500A13 12 0 0 1 -13 5.500C-13 -1 -5 -8 0 -17z', c: '#5cc4f2' }],
  [
    {
      d: ring(5, 9.5)
        .map(([x, y]) => oval(n1(x), n1(y), 7))
        .join(''),
      c: '#ff9ac1',
    },
    { d: oval(0, 0, 5.5), c: '#ffd166', top: true },
  ],
  // cloud, lightning, leaf, shell, bell
  [{ d: 'M-11 10A7.5 7.5 0 0 1 -12 -4A9 9 0 0 1 4 -9A8 8 0 0 1 13 -3A7 7 0 0 1 11 10z', c: '#dff1ff' }],
  [
    {
      d: poly([
        [4, -17],
        [-11, 3],
        [-2, 3],
        [-5, 17],
        [11, -4],
        [2, -4],
      ]),
      c: '#ffb703',
    },
  ],
  [
    { d: 'M-12 14C-18 -6 -2 -16 15 -15C16 4 6 18 -12 14z', c: '#6cc96f' },
    { d: 'M-12 14Q0 2 11 -11L12.5 -10Q2 4 -10 14.500z', c: '#d6f5c9', top: true },
  ],
  [
    { d: 'M-5 13C-18 6 -19 -7 -11 -11Q-7 -17 0 -15Q7 -17 11 -11C19 -7 18 6 5 13L6 16H-6z', c: '#ffb38a' },
    { d: 'M-1 12L-1 -11H1L1 12zM-4 12L-10 -7L-8 -8L-2 12zM4 12L10 -7L8 -8L2 12z', c: '#fff0e2', top: true },
  ],
  [
    { d: oval(0, 12.5, 4), c: '#e08a00' },
    { d: 'M-15 11C-9 6 -13 -14 0 -15C13 -14 9 6 15 11z', c: '#ffcf4a' },
  ],
];

const FRUIT: readonly (readonly Bit[])[] = [
  // apple, tangerine, grapes, strawberry, watermelon slice
  [
    stem(0, -8, 7),
    leaf(2, -10),
    { d: 'M0 -9C6 -14 16 -10 15 1C14 11 7 17 0 14C-7 17 -14 11 -15 1C-16 -10 -6 -14 0 -9z', c: '#f0524f' },
  ],
  [
    { d: oval(0, 2, 15, 13), c: '#ff9f2e' },
    { d: poly(ring(5, 6, 2.5).map(([x, y]) => [x, y * 0.7 - 9] as const)), c: LEAF, top: true },
    dots(
      [
        [-7, 5],
        [-2, 9],
        [5, 7],
        [8, 1],
      ],
      0.8,
      '#e07d10',
    ),
  ],
  [
    stem(0, -11, 6),
    leaf(1, -11),
    {
      d: [
        [-9, -6],
        [0, -7],
        [9, -6],
        [-5, 1.5],
        [5, 1.5],
        [0, 9],
      ]
        .map(([x, y]) => oval(x as number, y as number, 6))
        .join(''),
      c: '#9b6be0',
    },
  ],
  [
    { d: 'M-13 -7Q0 -13 13 -7C15 3 6 14 0 17C-6 14 -15 3 -13 -7z', c: '#f2435f' },
    {
      d: poly([
        [-13, -8],
        [-6, -10],
        [-4, -16],
        [0, -11],
        [4, -16],
        [6, -10],
        [13, -8],
        [6, -5],
        [0, -2],
        [-6, -5],
      ]),
      c: LEAF,
    },
    dots(
      [
        [-7, 1],
        [0, 3],
        [7, 1],
        [-3, 9],
        [4, 9],
      ],
      1,
      '#ffe08a',
    ),
  ],
  [
    { d: 'M-17 -7H17A17 17 0 0 1 -17 -7z', c: '#3fae5a' },
    { d: 'M-13 -7H13A13 13 0 0 1 -13 -7z', c: '#ff5a6e', top: true },
    dots(
      [
        [-7, -3],
        [0, -3],
        [7, -3],
        [-3.5, 2],
        [3.5, 2],
      ],
      1.1,
      '#4a2b2b',
    ),
  ],
  // cherries, banana, pear, peach, lemon
  [
    { d: 'M-8 5Q-6 -8 4 -16L5.5 -15Q9 -7 9.5 6H7.500Q7 -5 4 -12Q-4 -5 -6 6z', c: '#5f9e4a' },
    leaf(4, -11),
    { d: oval(-8, 8, 7.5) + oval(8.5, 9, 7.5), c: '#e0304e' },
  ],
  [
    { d: 'M-2 -17H3Q4 -12 8 -6Q15 9 -5 17L-10 12.5Q3 6 0 -6Q-2 -12 -2 -17z', c: '#ffd83d' },
    { d: 'M-2 -17H3L3.6 -13.5L-1.6 -13zM-5 17L-10 12.5L-7 11L-2.5 15.5z', c: '#8a6a3c', top: true },
  ],
  [
    stem(0, -13, 5),
    { d: 'M0 -14C6 -14 6 -6 9 -2C18 8 9 17 0 17C-9 17 -18 8 -9 -2C-6 -6 -6 -14 0 -14z', c: '#c5d94a' },
  ],
  [
    { d: 'M0 -14C15 -14 19 2 12 10Q6 16 0 17Q-6 16 -12 10C-19 2 -15 -14 0 -14z', c: '#ffa98f' },
    { d: 'M0 -14Q7 -2 0 15L-1.5 15Q4 -2 -2 -14z', c: '#ee7a6a', top: true },
    { d: 'M0 -13Q8 -20 15 -14Q8 -8 0 -13z', c: LEAF },
  ],
  [
    {
      d: 'M-18 1Q-14 -1 -12 -5Q-6 -13 3 -12Q10 -11 13 -5Q15 -1 18 1Q15 3 13 6Q9 13 0 13Q-9 13 -13 6Q-15 3 -18 1z',
      c: '#ffe24a',
    },
  ],
];

/** A cut stone: its outline, a lighter table in the middle, and the facet lines between them. */
function gem(pts: readonly P[], c: string, table = 0.5, dy = 0): readonly Bit[] {
  const inner = pts.map(([x, y]) => [x * table, y * table + dy] as const);
  const w = 0.45;
  const lines = pts.map(([x, y], i) => {
    const [a, b] = inner[i] as P;
    const len = Math.hypot(x - a, y - b) || 1;
    const nx = (-(y - b) / len) * w;
    const ny = ((x - a) / len) * w;
    return poly([
      [x + nx, y + ny],
      [x - nx, y - ny],
      [a - nx, b - ny],
      [a + nx, b + ny],
    ]);
  });
  return [
    { d: poly(pts), c },
    { d: lines.join(''), c: '#ffffffb0', top: true },
    { d: poly(inner), c: '#ffffff70', top: true },
  ];
}
const curve = (rx: number, ry: number, n = 12, pow = 1): P[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [Math.sign(c) * Math.abs(c) ** pow * rx, s * ry] as const;
  });

const GEM: readonly (readonly Bit[])[] = [
  // brilliant (side view), emerald cut, lozenge, hexagon, triangle
  [
    {
      d: poly([
        [-10, -13],
        [10, -13],
        [17, -4],
        [0, 16],
        [-17, -4],
      ]),
      c: '#63d2ff',
    },
    {
      d: poly([
        [-10, -13],
        [10, -13],
        [17, -4],
        [-17, -4],
      ]),
      c: '#ffffff80',
      top: true,
    },
    {
      d: poly([
        [-6, -4],
        [6, -4],
        [0, 16],
      ]),
      c: '#ffffff60',
      top: true,
    },
  ],
  gem(
    [
      [-7, -16],
      [7, -16],
      [12, -11],
      [12, 11],
      [7, 16],
      [-7, 16],
      [-12, 11],
      [-12, -11],
    ],
    '#35c98a',
    0.55,
  ),
  gem(
    [
      [0, -17],
      [14, 0],
      [0, 17],
      [-14, 0],
    ],
    '#ff6fa5',
  ),
  gem(ring(6, 16), '#ffb52e'),
  gem(
    [
      [0, -15],
      [17, 13],
      [-17, 13],
    ],
    '#ff7a5c',
    0.45,
    2,
  ),
  // marquise, oval, pentagon, tall crystal, crystal cluster
  gem(curve(9, 17, 12, 1.7), '#b07bf5'),
  gem(curve(17, 11.5), '#4a8df0', 0.55),
  gem(ring(5, 16.5), '#f0508c'),
  [
    {
      d: poly([
        [0, -17],
        [8, -9],
        [8, 12],
        [0, 17],
        [-8, 12],
        [-8, -9],
      ]),
      c: '#7fe0d0',
    },
    {
      d: poly([
        [0, -17],
        [2, -7],
        [2, 15.5],
        [0, 17],
        [-8, 12],
        [-8, -9],
      ]),
      c: '#ffffff70',
      top: true,
    },
  ],
  [
    {
      d: poly([
        [-12, -6],
        [-6, -1],
        [-3, 14],
        [-13, 14],
        [-17, 1],
      ]),
      c: '#8f8cf5',
    },
    {
      d: poly([
        [12, -9],
        [17, -1],
        [13, 14],
        [3, 14],
        [6, -3],
      ]),
      c: '#8f8cf5',
    },
    {
      d: poly([
        [0, -17],
        [7, -8],
        [6, 15],
        [-6, 15],
        [-7, -8],
      ]),
      c: '#b5a6ff',
    },
    {
      d: poly([
        [0, -17],
        [1, -6],
        [0, 15],
        [-6, 15],
        [-7, -8],
      ]),
      c: '#ffffff70',
      top: true,
    },
  ],
];

/** A toy block; its digit is drawn as text on top (the ones-place green, like every number in the game). */
const BLOCK: readonly Bit[] = [
  { d: 'M-15 -11Q-15 -16 -10 -16H10Q15 -16 15 -11V11Q15 16 10 16H-10Q-15 16 -15 11z', c: '#8fdc9f' },
  {
    d: 'M-11.5 -9Q-11.5 -12.5 -8 -12.5H8Q11.5 -12.5 11.5 -9V9Q11.5 12.5 8 12.5H-8Q-11.5 12.5 -11.5 9z',
    c: '#fffdf4',
    top: true,
  },
];
export const DIGIT_COLOR = PLACE_COLORS[0];

const SETS: Record<Exclude<KeyringGroup, 'num'>, readonly (readonly Bit[])[]> = {
  shape: SHAPE,
  fruit: FRUIT,
  gem: GEM,
};

export const charmBits = (r: Keyring): readonly Bit[] =>
  r.group === 'num' ? BLOCK : (SETS[r.group][r.n] ?? BLOCK);

/** Where the chain meets the charm (flat charms hang on a longer link). */
const HANG: Readonly<Record<string, number>> = {
  'fruit.1': -9,
  'fruit.4': -6,
  'fruit.9': -10,
  'shape.5': -8,
  'gem.0': -11,
  'gem.6': -9,
};
export const charmHang = (r: Keyring): number => HANG[r.id] ?? -14;
