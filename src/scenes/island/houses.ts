/** The four toy houses of the first island, soft round roofs, their doors toward the shore. */
import { Group, LatheGeometry, Mesh, SphereGeometry, Vector2 } from 'three/webgpu';
import { markStatic } from '../../engine/geo/merge';
import { ball, cached, capsule, roundedBox } from '../../engine/geo/shapes';
import { PALETTE } from '../../engine/palette';
import { toyMaterial, woodMaterial } from '../../engine/tsl/materials';
import type { Obstacle } from './paths';

/** [angle°, colour, size] */
const HOUSES: readonly (readonly [number, string, number])[] = [
  [20, PALETTE.lavender, 0.9],
  [-25, PALETTE.peach, 0.75],
  [170, PALETTE.sky, 0.7],
  [255, PALETTE.mint, 0.8],
];

/** A little dome: a roof tile, a stud. */
export const tileGeo = (r = 0.115) =>
  cached(`dome|${r}`, () => new SphereGeometry(r, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2));
const roofGeo = () =>
  cached(
    'house-roof',
    () =>
      new LatheGeometry(
        [
          [0, -0.04],
          [0.7, -0.04],
          [0.76, 0],
          [0.75, 0.06],
          [0.62, 0.2],
          [0.42, 0.38],
          [0.2, 0.52],
          [0.06, 0.58],
          [0, 0.58],
        ].map(([x, y]) => new Vector2(x, y)),
        36,
      ),
  );

/** Builds them into `root`; returns what the friend has to walk round. */
export function toyHouses(root: Group): Obstacle[] {
  const obstacles: Obstacle[] = [];
  for (const [deg, color, size] of HOUSES) {
    const a = (deg * Math.PI) / 180;
    obstacles.push({ x: Math.cos(a) * 2.6, z: Math.sin(a) * 2.6, r: size * 0.72 });
    const house = new Group();
    house.position.set(Math.cos(a) * 2.6, 0.25, Math.sin(a) * 2.6);
    // the door looks out to the shore, where the child walks and the view comes from (v4.0)
    house.rotation.y = Math.PI / 2 - a;
    house.scale.setScalar(size);
    const add = (
      geo: ConstructorParameters<typeof Mesh>[0],
      mat: ConstructorParameters<typeof Mesh>[1],
      x: number,
      y: number,
      z: number,
      turn = 0,
    ) => {
      const m = new Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.y = turn;
      m.castShadow = true;
      m.receiveShadow = true;
      house.add(markStatic(m));
      return m;
    };
    const white = toyMaterial('#fff8ec', { finish: 'satin' });
    const wood = woodMaterial('#9a6a48');
    add(roundedBox(0.94, 0.82, 0.94, 0.16), toyMaterial(color, { finish: 'satin' }), 0, 0.42, 0);
    add(roundedBox(1.02, 0.12, 1.02, 0.05), white, 0, 0.07, 0);
    // a soft round roof with two rows of tiles
    const roof = toyMaterial(PALETTE.berry, { finish: 'satin' });
    const tile = toyMaterial('#ff9ab4', { finish: 'satin' });
    add(roofGeo(), roof, 0, 0.78, 0);
    for (const [r, y, n] of [
      [0.69, 0.86, 16],
      [0.48, 1.08, 12],
    ] as const)
      for (let i = 0; i < n; i++) {
        const b = ((i + (n === 12 ? 0.5 : 0)) / n) * Math.PI * 2;
        const t = add(tileGeo(), i % 2 ? tile : roof, Math.sin(b) * r, y, Math.cos(b) * r, b);
        t.rotation.order = 'YXZ';
        t.rotation.x = 0.75;
        t.scale.set(1, 0.4, 1.15);
      }
    add(ball(0.07, 12), toyMaterial(PALETTE.sun), 0, 1.36, 0);
    // the door: an arch in a white frame, a knob, a step
    for (const [w, mat, z] of [
      [0.19, white, 0.47],
      [0.145, wood, 0.49],
    ] as const) {
      add(capsule(w, 0.2), mat, 0, 0.3, z).scale.z = 0.25;
    }
    add(ball(0.026, 8), toyMaterial(PALETTE.sun), 0.08, 0.3, 0.535);
    add(roundedBox(0.44, 0.07, 0.24, 0.03), toyMaterial('#d8cfc4', { finish: 'matte' }), 0, 0.04, 0.58);
    // a round window at each side of the door and on the other three walls, flowers under it
    const glass = toyMaterial('#bfe9ff', { rimStrength: 0.6 });
    for (const [x, wall] of [
      [-0.31, 0],
      [0.31, 0],
      [0, 1],
      [0, 2],
      [0, 3],
    ] as const) {
      const turn = (wall * Math.PI) / 2;
      const at = (dx: number, y: number, dz: number) =>
        [
          (x + dx) * Math.cos(turn) + dz * Math.sin(turn),
          y,
          dz * Math.cos(turn) - (x + dx) * Math.sin(turn),
          turn,
        ] as const;
      const big = wall ? 1.45 : 1;
      add(ball(0.105 * big, 18), white, ...at(0, 0.55, 0.465)).scale.z = 0.25;
      add(ball(0.08 * big, 18), glass, ...at(0, 0.55, 0.48)).scale.z = 0.3;
      if (!wall) continue;
      add(roundedBox(0.36, 0.07, 0.1, 0.03), wood, ...at(0, 0.34, 0.5));
      for (const k of [-1, 0, 1])
        add(ball(0.05, 10), toyMaterial(k ? PALETTE.sun : '#ff8fb0'), ...at(k * 0.11, 0.41, 0.52));
    }
    add(roundedBox(0.16, 0.36, 0.16, 0.04), toyMaterial('#c8553d'), -0.3, 1.16, -0.16);
    add(roundedBox(0.21, 0.07, 0.21, 0.03), white, -0.3, 1.34, -0.16);
    root.add(house);
  }
  return obstacles;
}
