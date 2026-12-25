/**
 * 구름 도시 — the third island's landscape (V2 7.3): a toy town on a cloud.
 *   • square road tiles in a ring linking the portals (yellow / white, like a toy play mat),
 *   • plump pastel town houses in the rim gaps (lit windows, awnings, domes, a cloud on a roof),
 *   • a band of fat cloud puffs round the sand rim, so the island seems to sit on a cloud,
 *   • two cloud-bus clouds drifting slowly far out (never between the camera and a portal).
 * Static parts are merged per look by the hub's batch pass; only the far clouds move.
 */
import { ConeGeometry, Group, Mesh } from 'three/webgpu';
import { createRng } from '../../../domain/rng/rng';
import { markStatic } from '../../../engine/geo/merge';
import { ball, roundedBox } from '../../../engine/geo/shapes';
import { toyMaterial } from '../../../engine/tsl/materials';
import type { Obstacle } from '../wander';

const PATH_R = 4.7;
/** Wall and roof, a pair for each house in turn (sky pastels; the roof is the stronger one). */
const HOUSES = [
  ['#ffd9e2', '#ff7f9e'],
  ['#d6efff', '#4fb4f2'],
  ['#fff0c4', '#ffab4a'],
  ['#e5dcff', '#9a86f5'],
  ['#d8f6e0', '#4fc78d'],
] as const;

export interface CityIsland {
  group: Group;
  obstacles: Obstacle[];
  update(dt: number): void;
}

const at = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r, a };
};

function angleGap(a: number, b: number): number {
  return (
    Math.abs(Math.atan2(Math.sin(((a - b) * Math.PI) / 180), Math.cos(((a - b) * Math.PI) / 180))) *
    (180 / Math.PI)
  );
}

/**
 * A plump town house about 1.6–2 tall: soft corners, a white sill between the floors, lit windows on three sides,
 * a door under a striped awning, and a roof that takes turns — a dome with a ball, a hip roof, a flat top with a
 * cloud on it. (Before: crooked block stacks whose windows looked sideways — art review, V3 7.3.)
 */
function townHouse(n: number, w: number, floors: number): Group {
  const [wall, roofHex] = HOUSES[n % HOUSES.length] as readonly [string, string];
  const g = new Group();
  const add = (m: Mesh, x: number, y: number, z: number, shade = false) => {
    m.position.set(x, y, z);
    m.castShadow = shade;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  const white = toyMaterial('#ffffff', { finish: 'satin' });
  const lit = toyMaterial('#ffe08a', { finish: 'satin' });
  const roofMat = toyMaterial(roofHex, { finish: 'satin' });
  const H = 0.56;
  const h = floors * H + 0.08;
  const half = w / 2;
  add(new Mesh(roundedBox(w, h, w * 0.9, 0.13), toyMaterial(wall, { finish: 'satin' })), 0, h / 2, 0, true);
  const front = w * 0.45;
  for (let f = 0; f < floors; f++) {
    const y = f * H + 0.34;
    if (f > 0) add(new Mesh(roundedBox(w + 0.07, 0.06, w * 0.9 + 0.07, 0.03), white), 0, f * H + 0.04, 0);
    for (const x of f === 0 ? [half * 0.5] : [-half * 0.45, half * 0.45]) {
      add(new Mesh(roundedBox(0.23, 0.26, 0.05, 0.05), white), x, y, front);
      add(new Mesh(roundedBox(0.16, 0.19, 0.05, 0.04), lit), x, y, front + 0.018);
    }
    for (const s of [-1, 1]) {
      add(new Mesh(roundedBox(0.05, 0.26, 0.23, 0.05), white), s * half, y, 0);
      add(new Mesh(roundedBox(0.05, 0.19, 0.16, 0.04), lit), s * (half + 0.018), y, 0);
    }
  }
  // the door, its knob and an awning in the roof's colour
  add(new Mesh(roundedBox(0.24, 0.36, 0.06, 0.09), roofMat), -half * 0.45, 0.2, front + 0.01);
  add(new Mesh(ball(0.022, 8), lit), -half * 0.45 + 0.07, 0.2, front + 0.05);
  const awning = add(new Mesh(roundedBox(0.36, 0.05, 0.2, 0.025), white), -half * 0.45, 0.44, front + 0.09);
  awning.rotation.x = 0.35;
  if (n % 3 === 0) {
    const dome = add(new Mesh(ball(half * 0.98, 22), roofMat), 0, h - 0.04, 0);
    dome.scale.set(1, 0.8, 0.92);
    add(new Mesh(ball(0.075, 12), lit), 0, h + half * 0.78 + 0.02, 0);
  } else if (n % 3 === 1) {
    const hip = add(new Mesh(new ConeGeometry(w * 0.84, 0.5, 4), roofMat), 0, h + 0.23, 0);
    hip.rotation.y = Math.PI / 4;
    hip.scale.z = 0.94;
    add(new Mesh(roundedBox(w * 1.16, 0.08, w * 1.08, 0.04), white), 0, h, 0);
    add(new Mesh(roundedBox(0.13, 0.32, 0.13, 0.04), white), half * 0.5, h + 0.3, -0.06);
  } else {
    add(new Mesh(roundedBox(w + 0.12, 0.13, w * 0.9 + 0.12, 0.06), roofMat), 0, h + 0.02, 0);
    for (const [x, y, r] of [
      [-0.19, 0.17, 0.15],
      [0.02, 0.23, 0.2],
      [0.22, 0.17, 0.14],
    ] as const)
      add(new Mesh(ball(r, 14), white), x, h + y, 0);
  }
  return g;
}

export function cityIsland(o: { portalDegs: readonly number[]; boatDeg: number; calm: boolean }): CityIsland {
  const rng = createRng('city-island-land');
  const group = new Group();
  group.name = 'city-land';
  const statics = new Group();
  group.add(statics);
  const obstacles: Obstacle[] = [];
  const nearPortal = (deg: number, gap: number) => o.portalDegs.some((p) => angleGap(deg, p) < gap);

  // ── road tiles round the ring (skip the pedestals)
  let k = 0;
  for (let deg = 0; deg < 360; deg += 5) {
    if (nearPortal(deg, 13)) continue;
    const p = at(deg, PATH_R);
    const tile = new Mesh(
      roundedBox(0.34, 0.06, 0.34, 0.03),
      toyMaterial(k++ % 2 ? '#fff4c2' : '#ffd84d', { finish: 'satin' }),
    );
    tile.position.set(p.x, 0.27, p.z);
    tile.rotation.y = -p.a;
    statics.add(tile);
  }

  // ── little town houses in the rim gaps, their fronts to the middle
  let n = 0;
  for (let deg = 10; deg < 360; deg += 26) {
    const d = deg + (rng.float() - 0.5) * 6;
    if (nearPortal(d, 24) || angleGap(d, o.boatDeg) < 22) continue;
    const p = at(d, 5.85 + rng.float() * 0.4);
    const w = 0.78 + rng.float() * 0.16;
    const b = townHouse(n++, w, 2 + (rng.int(0, 2) % 2));
    b.position.set(p.x, 0.25, p.z);
    b.rotation.y = -Math.PI / 2 - p.a + (rng.float() - 0.5) * 0.3; // local +Z looks at the middle
    statics.add(b);
    obstacles.push({ x: p.x, z: p.z, r: w * 0.75 });
  }

  // ── the cloud the island sits on: fat puffs round the sand rim, just above the water
  const puffMat = toyMaterial('#ffffff', { finish: 'matte' });
  for (let i = 0; i < 26; i++) {
    const deg = (i / 26) * 360 + (rng.float() - 0.5) * 6;
    const p = at(deg, 7.35 + rng.float() * 0.3);
    const puff = new Mesh(ball(0.55 + rng.float() * 0.25, 14), puffMat);
    puff.scale.set(1.2, 0.7, 1);
    puff.position.set(p.x, -0.45 + rng.float() * 0.15, p.z);
    statics.add(puff);
  }
  markStatic(statics);

  // ── two slow cloud buses far out (far beyond the camera's orbit)
  const buses: { g: Group; r: number; y: number; ph: number }[] = [];
  for (let i = 0; i < 2; i++) {
    const g = new Group();
    for (let j = 0; j < 4; j++) {
      const c = new Mesh(ball(0.5 - (j % 2) * 0.1, 12), puffMat);
      c.position.set(j * 0.55 - 0.8, j === 1 || j === 2 ? 0.25 : 0, 0);
      g.add(c);
    }
    const body = new Mesh(roundedBox(1.2, 0.5, 0.6, 0.15), toyMaterial('#ffd84d'));
    body.position.y = 0.55;
    g.add(body);
    g.scale.setScalar(3);
    group.add(g);
    buses.push({ g, r: 30 + i * 6, y: 5 + i * 2, ph: i * Math.PI });
  }
  let t = 0;
  const place = () => {
    for (const b of buses) {
      const a = b.ph + t * 0.02;
      b.g.position.set(Math.cos(a) * b.r, b.y, Math.sin(a) * b.r);
      b.g.rotation.y = -a;
    }
  };
  place();
  return {
    group,
    obstacles,
    update(dt) {
      if (o.calm) return;
      t += dt;
      place();
    },
  };
}
