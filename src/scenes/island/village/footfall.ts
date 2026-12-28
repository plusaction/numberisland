/**
 * What the friend's feet leave behind (v4.0): prints in the sand that fade, a puff of grass bits, cloud or sand at
 * every step, drops at the water's edge. Two pools, two draws while something is there and none when it is still.
 */
import {
  CircleGeometry,
  Color,
  DynamicDrawUsage,
  type Group,
  InstancedMesh,
  Matrix4,
  MeshBasicNodeMaterial,
  Quaternion,
  Vector3,
} from 'three/webgpu';
import type { IslandId } from '../../../domain/stage/types';
import { ball } from '../../../engine/geo/shapes';
import { toyMaterial } from '../../../engine/tsl/materials';

const PRINTS = 18;
const PRINT_LIFE = 7;
const PUFFS = 24;
const PUFF_LIFE = 0.55;
/** Beyond this the sand is wet. */
const WET = 6.62;

const LAWN: Record<IslandId, readonly string[]> = {
  1: ['#b9ec8f', '#8fdc7a', '#ffe58a'],
  2: ['#bff0d4', '#ffd0e4', '#fff0a8'],
  3: ['#ffffff', '#eef2ff', '#dfe6ff'],
  4: ['#fbe9bf', '#f3dba4', '#ffffff'],
};
const DROPS = ['#dff6ff', '#a9e4f7', '#ffffff'];

interface Bit {
  age: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
}

export interface Footfall {
  /** A foot came down here (`way` = the heading). */
  step(at: { x: number; y: number; z: number }, way: number): void;
  update(dt: number): void;
}

export function createFootfall(o: { root: Group; islandId: IslandId }): Footfall {
  const ink = new MeshBasicNodeMaterial({ color: '#8a6a3c', transparent: true, opacity: 0.32 });
  ink.depthWrite = false;
  const prints = new InstancedMesh(new CircleGeometry(0.13, 16).rotateX(-Math.PI / 2), ink, PRINTS);
  const puffs = new InstancedMesh(ball(0.08, 10), toyMaterial('#ffffff', { finish: 'matte' }), PUFFS);
  for (const m of [prints, puffs]) {
    m.instanceMatrix.setUsage(DynamicDrawUsage);
    m.frustumCulled = false;
    m.visible = false;
    o.root.add(m);
  }
  prints.name = 'footprints';
  puffs.name = 'foot-puffs';
  const marks = Array.from({ length: PRINTS }, () => ({ age: PRINT_LIFE, x: 0, y: 0, z: 0, way: 0 }));
  const bits: Bit[] = Array.from({ length: PUFFS }, () => ({
    age: PUFF_LIFE,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    size: 1,
  }));
  let nextMark = 0;
  let nextBit = 0;
  const m = new Matrix4();
  const at = new Vector3();
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const size = new Vector3();
  const c = new Color();
  for (let i = 0; i < PUFFS; i++) puffs.setColorAt(i, c.set('#ffffff'));

  return {
    step(p, way) {
      const r = Math.hypot(p.x, p.z);
      const rim = r > 6.5;
      const wet = r > WET && o.islandId < 3;
      if (o.islandId === 4 || (rim && o.islandId < 3)) {
        Object.assign(marks[nextMark] as object, { age: 0, x: p.x, y: p.y + 0.02, z: p.z, way });
        nextMark = (nextMark + 1) % PRINTS;
      }
      const colors = wet ? DROPS : rim && o.islandId < 3 ? LAWN[4] : LAWN[o.islandId];
      for (let i = 0; i < 3; i++) {
        const a = way + Math.PI + (i - 1) * 1.1;
        const b = bits[nextBit] as Bit;
        const v = 0.5 + 0.2 * ((nextBit * 7) % 5) * 0.25;
        b.age = 0;
        b.x = p.x;
        b.y = p.y + 0.06;
        b.z = p.z;
        b.vx = Math.sin(a) * v;
        b.vz = Math.cos(a) * v;
        b.vy = wet ? 1.5 : 0.85;
        b.size = (o.islandId === 3 ? 1.5 : 1) * (0.75 + 0.25 * (i % 2));
        puffs.setColorAt(nextBit, c.set(colors[(nextBit + i) % colors.length] as string));
        nextBit = (nextBit + 1) % PUFFS;
      }
      if (puffs.instanceColor) puffs.instanceColor.needsUpdate = true;
    },
    update(dt) {
      let any = false;
      marks.forEach((k, i) => {
        if (k.age >= PRINT_LIFE && !prints.visible) return;
        k.age += dt;
        const left = Math.max(0, Math.min(1, (PRINT_LIFE - k.age) / 2.5));
        any ||= left > 0;
        prints.setMatrixAt(
          i,
          m.compose(at.set(k.x, k.y, k.z), q.setFromAxisAngle(up, k.way), size.set(left, 1, left * 1.35)),
        );
      });
      if (any || prints.visible) prints.instanceMatrix.needsUpdate = true;
      prints.visible = any;
      any = false;
      bits.forEach((b, i) => {
        if (b.age >= PUFF_LIFE && !puffs.visible) return;
        b.age += dt;
        b.vy -= dt * 3.4;
        b.x += b.vx * dt;
        b.y = Math.max(b.y + b.vy * dt, 0.03);
        b.z += b.vz * dt;
        const k = b.age / PUFF_LIFE;
        const s = k < 1 ? b.size * Math.sin(Math.PI * Math.min(1, 0.25 + k * 0.75)) : 0;
        any ||= k < 1;
        puffs.setMatrixAt(i, m.compose(at.set(b.x, b.y, b.z), q.identity(), size.setScalar(s)));
      });
      if (any || puffs.visible) puffs.instanceMatrix.needsUpdate = true;
      puffs.visible = any;
    },
  };
}
