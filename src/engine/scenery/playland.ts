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
import {
  type BufferGeometry,
  Color,
  type ColorRepresentation,
  ConeGeometry,
  Euler,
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
import { sandMaterial, toyMaterial } from '../tsl/materials';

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
  const plastic = toyMaterial('#ffffff');
  g.add(instances(new RoundedBoxGeometry(BLOCK, BLOCK, BLOCK, 2, 0.22), plastic, cubes, 'blocks'));
  g.add(
    instances(
      new RoundedBoxGeometry(BLOCK * 0.66, BLOCK * 0.66, BLOCK * 1.03, 2, 0.1),
      plastic,
      panels,
      'panels',
    ),
  );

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
  g.add(instances(disc(0.36, 3.5, 18), plastic, bodies, 'crayons'));
  g.add(instances(new ConeGeometry(0.3, 0.8, 18), plastic, tips, 'crayon-tips'));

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
  g.add(instances(ring(1, 0.36), plastic, rings, 'stack-rings'));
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
  g.add(instances(ball(1, 28), plastic, balls, 'balls'));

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
      color: back ? mix(green, '#ffffff', 0.28) : mix(green, '#2f9a63', (i % 4) * 0.06),
    });
    if (!back) {
      const s = 0.9 + ((i * 3) % 4) * 0.16;
      trunks.push({ at: [x, TABLE_Y + h - 0.2, z], scale: s, color: PALETTE.cocoa });
      crowns.push({ at: [x, TABLE_Y + h + s * 1.3, z], scale: s, color: mix(candy(i + 3), green, 0.25) });
    }
  }
  const matte = toyMaterial('#ffffff', { finish: 'matte' });
  g.add(instances(ball(1, 20), matte, hills, 'hills'));
  g.add(instances(disc(0.22, 1.4, 10), matte, trunks, 'trunks'));
  g.add(instances(ball(1, 14), matte, crowns, 'crowns'));

  // the shadows are one more draw; the group is static, so nothing here runs per frame
  g.add(shade.mesh);
  return g;
}

const DRY = new Set(['hills', 'trunks', 'crowns', 'balls']);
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
