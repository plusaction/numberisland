/**
 * 구름 도시 — the third island's landscape (V2 7.3): a toy town on a cloud.
 *   • square road tiles in a ring linking the portals (yellow / white, like a toy play mat),
 *   • stacks of toy blocks as little buildings in the rim gaps (windows, cone roofs),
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
const BLOCKS = ['#ff8fa3', '#ffd166', '#7fd3f0', '#8ee6a8', '#c7b3ff', '#ffb38a'] as const;
const ROOFS = ['#ff6f91', '#4fc3ff', '#ffa94d', '#9f8cff'] as const;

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

  // ── toy-block buildings in the rim gaps
  for (let deg = 10; deg < 360; deg += 26) {
    const d = deg + (rng.float() - 0.5) * 6;
    if (nearPortal(d, 24) || angleGap(d, o.boatDeg) < 22) continue;
    const r = 5.85 + rng.float() * 0.4;
    const p = at(d, r);
    const b = new Group();
    b.position.set(p.x, 0.25, p.z);
    b.rotation.y = -p.a + (rng.float() - 0.5) * 0.4;
    const floors = 2 + rng.int(0, 2);
    const w = 0.62 + rng.float() * 0.2;
    let y = 0;
    for (let f = 0; f < floors; f++) {
      const h = 0.42 + rng.float() * 0.12;
      const block = new Mesh(
        roundedBox(w, h, w, 0.06),
        toyMaterial(rng.pick(BLOCKS), { finish: 'satin', rimStrength: 0.35 }),
      );
      block.position.y = y + h / 2;
      block.rotation.y = (rng.float() - 0.5) * 0.25;
      b.add(block);
      // two windows facing the island's middle
      for (const wx of [-w * 0.22, w * 0.22]) {
        const win = new Mesh(roundedBox(0.13, 0.15, 0.03, 0.02), toyMaterial('#ffffff', { finish: 'satin' }));
        win.position.set(wx, y + h / 2, -w / 2 - 0.005);
        b.add(win);
      }
      y += h;
    }
    const roof = new Mesh(new ConeGeometry(w * 0.72, 0.42, 4), toyMaterial(rng.pick(ROOFS)));
    roof.position.y = y + 0.21;
    roof.rotation.y = Math.PI / 4;
    b.add(roof);
    b.traverse((m) => {
      if (m instanceof Mesh) {
        // the roof's overhang would put the whole front in shade: only the blocks cast shadows
        m.castShadow = m !== roof;
        m.receiveShadow = m !== roof;
      }
    });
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
