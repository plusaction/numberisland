/**
 * The first island's games stand on a big play table. This is what lies around them (D93): a round play mat
 * under the diorama, a child's toys left on the table (building blocks, crayons, stacking rings, balls), and
 * toy hills with little trees and puffy clouds where the table ends — so no game has an empty brown floor
 * and a bare sky behind it.
 *
 * Everything is far outside the play area, never casts a shadow, takes no taps and is instanced: the whole
 * scenery is about a dozen draw calls. The layout is fixed (no randomness), so a map looks the same each time.
 */
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  BufferGeometry,
  Color,
  type ColorRepresentation,
  ConeGeometry,
  Euler,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  type Object3D,
  Quaternion,
  Vector3,
} from 'three/webgpu';
import { ContactShadows } from '../fx/contact-shadows';
import { releaseTree } from '../geo/release';
import { ball, disc, ring } from '../geo/shapes';
import { PALETTE } from '../palette';
import { grassVertexMaterial, sandMaterial, toyMaterial, toyVertexMaterial } from '../tsl/materials';

/** Height of the table's top (see `mapDiorama`). */
const TABLE_Y = -1.15;
/** Softer than the pieces a child plays with: the scenery must never pull the eye from the numbers. */
const CANDY = ['#f7a3ad', '#f9d484', '#9ad8ea', '#a9dcac', '#c3b0f0', '#f8bd98'] as const;
/** Everything on the table keeps this much further out than its layout radius. */
const PUSH = 1.4;

interface Item {
  at: readonly [number, number, number];
  scale?: number | readonly [number, number, number];
  rot?: readonly [number, number, number];
  color: ColorRepresentation;
}

const pos = new Vector3();
const scl = new Vector3();
const quat = new Quaternion();
const eul = new Euler();
const mat4 = new Matrix4();
const tint = new Color();

function instances(geo: BufferGeometry, mat: Material, items: readonly Item[], name: string): InstancedMesh {
  const m = new InstancedMesh(geo, mat, items.length);
  m.name = name;
  items.forEach((it, i) => {
    const s = it.scale ?? 1;
    if (typeof s === 'number') scl.setScalar(s);
    else scl.set(...s);
    const [x, y, z] = it.rot ?? [0, 0, 0];
    m.setMatrixAt(i, mat4.compose(pos.set(...it.at), quat.setFromEuler(eul.set(x, y, z)), scl));
    m.setColorAt(i, tint.set(it.color));
  });
  return m;
}

/** Many shapes in many colours as one mesh (one draw): for what never moves and is never pressed. */
function baked(name: string, mat: Material, sets: readonly [BufferGeometry, readonly Item[]][]): Mesh {
  const parts: BufferGeometry[] = [];
  for (const [geo, items] of sets)
    for (const it of items) {
      const g = geo.clone();
      if (!g.index) g.setIndex(Array.from({ length: g.getAttribute('position').count }, (_, i) => i));
      for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
      const s = it.scale ?? 1;
      if (typeof s === 'number') scl.setScalar(s);
      else scl.set(...s);
      const [x, y, z] = it.rot ?? [0, 0, 0];
      g.applyMatrix4(mat4.compose(pos.set(...it.at), quat.setFromEuler(eul.set(x, y, z)), scl));
      tint.set(it.color);
      const n = g.getAttribute('position').count;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set([tint.r, tint.g, tint.b], i * 3);
      g.setAttribute('color', new Float32BufferAttribute(col, 3));
      parts.push(g);
    }
  const all = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  const m = new Mesh(all ?? new BufferGeometry(), mat);
  m.name = name;
  return m;
}

const candy = (i: number) => CANDY[i % CANDY.length] as string;
/** Degrees around the table: 0 = straight back, positive to the right. */
const around = (deg: number, r: number): [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [Math.sin(a) * r, -Math.cos(a) * r];
};

/** Block piles: where they stand and how high. The front (the camera's side) stays free. */
const PILES: readonly { deg: number; r: number; n: number; turn: number }[] = [
  { deg: -62, r: 13.5, n: 2, turn: 0.4 },
  { deg: -50, r: 14.6, n: 1, turn: -0.2 },
  { deg: -20, r: 15, n: 3, turn: 0.25 },
  { deg: -11, r: 14.6, n: 1, turn: 0.7 },
  { deg: 27, r: 14.8, n: 2, turn: -0.35 },
  { deg: 36, r: 14.2, n: 1, turn: 0.2 },
  { deg: 74, r: 13.6, n: 2, turn: 0.55 },
  { deg: 96, r: 14.5, n: 1, turn: 0.1 },
  { deg: -98, r: 14, n: 1, turn: -0.5 },
];
const BLOCK = 2.1;

const mix = (a: ColorRepresentation, b: ColorRepresentation, k: number) =>
  `#${new Color(a).lerp(new Color(b), k).getHexString()}`;

/** Height of a hill's skin over a point beside its middle (the hills are flattened balls, turned to face in). */
function onHill(h: Item, across: number, inward: number): [number, number, number] {
  const [sx, sy, sz] = h.scale as [number, number, number];
  const turn = h.rot?.[1] ?? 0;
  const x = h.at[0] + Math.cos(turn) * across + Math.sin(turn) * inward;
  const z = h.at[2] - Math.sin(turn) * across + Math.cos(turn) * inward;
  const k = Math.max(0, 1 - (across / sx) ** 2 - (inward / sz) ** 2);
  return [x, h.at[1] + sy * Math.sqrt(k), z];
}

/**
 * What stands on the hills (v4.1, D154): firs in twos and threes, a few cottages with lit doors, drifts of flowers,
 * and a third row of hills, pale with distance. Baked into two meshes, all far behind the play area.
 */
function countryside(
  hills: readonly Item[],
  crowns: readonly Item[],
  trunks: readonly Item[],
  green: string,
): Mesh[] {
  const firs: Item[] = [];
  const walls: Item[] = [];
  const roofs: Item[] = [];
  const doors: Item[] = [];
  const blooms: Item[] = [];
  const far: Item[] = [];
  hills.forEach((h, i) => {
    const back = i % 2 === 1;
    const turn = h.rot?.[1] ?? 0;
    if (back)
      for (let j = 0; j < 3; j++) {
        const [x, y, z] = onHill(h, -2.6 + j * 1.9 + ((i * 5) % 3) * 0.4, 0.4 + ((i + j) % 2) * 0.9);
        const s = 0.75 + ((i * 3 + j * 5) % 4) * 0.14;
        const c = mix(j % 2 ? '#3f9f7a' : '#58b487', green, 0.3);
        for (let k = 0; k < 3; k++)
          firs.push({
            at: [x, y + (0.5 + k * 0.62) * s, z],
            scale: [s * (1 - k * 0.24), s, s * (1 - k * 0.24)],
            color: c,
          });
      }
    else {
      if (i % 4 === 0) {
        const [x, y, z] = onHill(h, i % 8 ? 2.3 : -2.3, 1.6);
        const rot = [0, turn, 0] as const;
        walls.push({ at: [x, y + 0.35, z], rot, color: i % 8 ? '#fff3dc' : '#ffe6ea' });
        roofs.push({ at: [x, y + 1.32, z], rot: [0, turn + Math.PI / 4, 0], color: candy(i / 4) });
        doors.push({
          at: [x + Math.sin(turn) * 0.62, y + 0.2, z + Math.cos(turn) * 0.62],
          rot,
          color: '#ffc861',
        });
      }
      for (let j = 0; j < 9; j++) {
        const [x, y, z] = onHill(h, -3.4 + ((j * 7 + i) % 9) * 0.82, 1.4 + ((j * 5 + i) % 4) * 0.62);
        blooms.push({
          at: [x, y + 0.03, z],
          scale: 0.13 + (j % 3) * 0.035,
          color: j % 3 ? '#ffffff' : candy(i + j),
        });
      }
    }
  });
  for (let i = 0; i < 15; i++) {
    const [x, z] = around(i * 24 + 9, 47);
    far.push({
      at: [x, TABLE_Y - 1, z],
      scale: [11, 8.4 + ((i * 5) % 4) * 1.5, 6],
      rot: [0, -((i * 24 + 9) * Math.PI) / 180, 0],
      color: mix(mix(green, '#b7d7f6', 0.72), '#ffffff', 0.2),
    });
  }
  return [
    baked('hills', grassVertexMaterial(), [
      [ball(1, 28), hills],
      [ball(1, 14), crowns],
      [new ConeGeometry(0.72, 1.05, 10), firs],
    ]),
    baked('countryside', toyVertexMaterial('0.8|0'), [
      [disc(0.22, 1.4, 8), trunks],
      [new RoundedBoxGeometry(1.3, 1.1, 1.2, 1, 0.08), walls],
      [new ConeGeometry(1.22, 0.95, 4), roofs],
      [new RoundedBoxGeometry(0.36, 0.56, 0.08, 1, 0.04), doors],
      [ball(1, 6), blooms],
      [ball(1, 20), far],
    ]),
  ];
}

/** The scenery for a map whose diorama top is `ground` (the mat's border and the hills take its colour). */
export function playland(ground: string): Group {
  const g = new Group();
  g.name = 'playland';
  const shade = new ContactShadows(24, 0.42);
  const spot = (x: number, z: number, r: number) => shade.add(new Vector3(x, 0, z), r, TABLE_Y + 0.05);

  // the play mat: a cream round with a border in the map's colour and a ring of dots
  const border = new Mesh(disc(11.2, 0.06, 72), sandMaterial(mix(ground, PALETTE.lavender, 0.25)));
  border.position.y = TABLE_Y;
  const inner = new Mesh(disc(10.4, 0.06, 72), sandMaterial(PALETTE.cream));
  inner.position.y = TABLE_Y + 0.02;
  border.receiveShadow = true;
  inner.receiveShadow = true;
  g.add(border, inner);
  g.add(
    instances(
      disc(0.34, 0.06, 20),
      toyMaterial('#ffffff', { finish: 'matte' }),
      Array.from({ length: 30 }, (_, i) => {
        const [x, z] = around(i * 12, 9.6);
        return { at: [x, TABLE_Y + 0.035, z] as const, color: candy(i) };
      }),
      'mat-dots',
    ),
  );

  // building blocks: a coloured cube with paler panels showing on its faces
  const cubes: Item[] = [];
  const panels: Item[] = [];
  let k = 0;
  for (const p of PILES) {
    const [x, z] = around(p.deg, p.r + PUSH);
    spot(x, z, BLOCK * 1.05);
    for (let i = 0; i < p.n; i++) {
      const rot = [0, p.turn + i * 0.35, 0] as const;
      const at = [x, TABLE_Y + BLOCK * (i + 0.5), z] as const;
      const c = candy(k++);
      cubes.push({ at, rot, color: c });
      const pale = mix(c, '#ffffff', 0.6);
      panels.push({ at, rot, color: pale });
      panels.push({ at, rot: [0, rot[1] + Math.PI / 2, 0], color: pale });
    }
  }
  // crayons lying about: a body and a paler pointed tip
  const bodies: Item[] = [];
  const tips: Item[] = [];
  const CRAYONS: readonly [number, number, number][] = [
    [-36, 13.6, 0.5],
    [-32, 15.2, 0.15],
    [8, 14.2, 1.2],
    [16, 15.6, 1.45],
    [55, 13.8, -0.5],
    [61, 15.4, -0.9],
  ];
  CRAYONS.forEach(([deg, r, turn], i) => {
    const [x, z] = around(deg, r + PUSH);
    const c = candy(i * 2 + 1);
    const dir = [Math.cos(turn), -Math.sin(turn)] as const;
    bodies.push({ at: [x, TABLE_Y + 0.36, z], rot: [0, turn, Math.PI / 2], color: c });
    tips.push({
      at: [x - dir[0] * 2.15, TABLE_Y + 0.36, z - dir[1] * 2.15],
      rot: [0, turn, Math.PI / 2],
      color: mix(c, '#ffffff', 0.25),
    });
    spot(x, z, 1.5);
  });

  // two stacking-ring towers and a few balls
  const rings: Item[] = [];
  for (const [deg, r] of [
    [-78, 13.2],
    [46, 15],
  ] as const) {
    const [x, z] = around(deg, r + PUSH);
    spot(x, z, 1.9);
    for (let i = 0; i < 5; i++)
      rings.push({
        at: [x, TABLE_Y + 0.34 + i * 0.6, z],
        rot: [Math.PI / 2, 0, 0],
        scale: [1.25 - i * 0.17, 1.25 - i * 0.17, 1],
        color: candy(i),
      });
  }
  g.add(
    baked('table-toys', toyVertexMaterial('0.3|0'), [
      [new RoundedBoxGeometry(BLOCK, BLOCK, BLOCK, 2, 0.22), cubes],
      [new RoundedBoxGeometry(BLOCK * 0.66, BLOCK * 0.66, BLOCK * 1.03, 2, 0.1), panels],
      [disc(0.36, 3.5, 18), bodies],
      [new ConeGeometry(0.3, 0.8, 18), tips],
      [ring(1, 0.36), rings],
    ]),
  );
  const balls: Item[] = (
    [
      [-3, 16, 1.3],
      [-44, 17.5, 1],
      [66, 16.8, 1.5],
      [20, 13, 0.7],
      [-70, 17, 1.5],
    ] as const
  ).map(([deg, r, s], i) => {
    const [x, z] = around(deg, r + PUSH);
    spot(x, z, s * 1.15);
    return { at: [x, TABLE_Y + s, z] as const, scale: s, color: candy(i * 5 + 2) };
  });
  g.add(instances(ball(1, 28), toyMaterial('#ffffff'), balls, 'balls'));

  // toy hills hide the table's far edge; two rows, the back one paler and bigger
  const green = mix(PALETTE.leaf, ground, 0.35);
  const hills: Item[] = [];
  const crowns: Item[] = [];
  const trunks: Item[] = [];
  for (let i = 0; i < 26; i++) {
    const back = i % 2 === 1;
    const [x, z] = around((i / 26) * 360, back ? 33 : 28.5);
    const h = (back ? 5 : 2.9) + ((i * 7) % 5) * 0.35;
    hills.push({
      at: [x, TABLE_Y - 0.4, z],
      scale: [5.6, h, 4.6],
      rot: [0, -(i / 26) * Math.PI * 2, 0],
      color: back ? mix(green, '#e6f6ff', 0.3) : mix(green, '#2f9a63', (i % 4) * 0.06),
    });
    if (!back) {
      const s = 0.9 + ((i * 3) % 4) * 0.16;
      trunks.push({ at: [x, TABLE_Y + h - 0.2, z], scale: s, color: PALETTE.cocoa });
      crowns.push({ at: [x, TABLE_Y + h + s * 1.3, z], scale: s, color: mix(candy(i + 3), green, 0.25) });
    }
  }
  for (const m of countryside(hills, crowns, trunks, green)) g.add(m);

  // the shadows are one more draw; the group is static, so nothing here runs per frame
  g.add(shade.mesh);
  return g;
}

const DRY = new Set(['hills', 'countryside', 'balls']);
/**
 * A map with the sea all round (pirate ship, beach): the mat, blocks and crayons stood half sunk in the water,
 * so only the hills on the horizon and the balls (they float) stay.
 */
export function floodPlayland(root: Object3D) {
  const land = root.getObjectByName('playland');
  if (!land) return;
  for (const c of [...land.children]) {
    if (DRY.has(c.name)) continue;
    land.remove(c);
    releaseTree(c);
  }
}
