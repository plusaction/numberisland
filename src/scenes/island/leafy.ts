/**
 * Leaves on the crowns and bushes (v4.0, walking brings the child close to them): little flakes set on soft
 * balls, lifted at the tip, baked into the same mesh — a leafy edge and shade without one more draw.
 */
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three/webgpu';
import type { Rng } from '../../domain/rng/rng';
import { blob } from '../../engine/geo/shapes';

type Ball = readonly [number, number, number, number, ...number[]];

/** `n` flakes over the outside of the balls (none inside a neighbour, none underneath). */
export function leafFlakes(balls: readonly Ball[], n: number, size: number, rng: Rng): BufferGeometry {
  const pos: number[] = [];
  const nrm: number[] = [];
  const up = new Vector3();
  const along = new Vector3();
  const side = new Vector3();
  const v = new Vector3();
  const light = new Vector3();
  for (let i = 0, tries = 0; i < n && tries < n * 6; tries++) {
    const b = balls[tries % balls.length] as Ball;
    const y = 1 - rng.float() * 1.5;
    const a = rng.float() * Math.PI * 2;
    const h = Math.sqrt(1 - y * y);
    up.set(Math.cos(a) * h, y, Math.sin(a) * h);
    const c = [b[0] + up.x * b[3], b[1] + up.y * b[3], b[2] + up.z * b[3]] as const;
    if (balls.some((o) => o !== b && Math.hypot(c[0] - o[0], c[1] - o[1], c[2] - o[2]) < o[3] * 1.02))
      continue;
    // the leaf hangs down the ball with its tip out, turned a little to one side
    along.set(0, -1, 0).addScaledVector(up, y);
    if (along.lengthSq() < 0.01) along.set(1, 0, 0);
    along.normalize().applyAxisAngle(up, (rng.float() - 0.5) * 1.8);
    side.crossVectors(along, up);
    const s = size * (0.7 + rng.float() * 0.6);
    light
      .copy(up)
      .addScaledVector(along, -0.35 + rng.float() * 0.5)
      .normalize();
    const put = (f: number, w: number, lift: number) => {
      v.copy(up)
        .multiplyScalar(lift)
        .addScaledVector(along, f * s)
        .addScaledVector(side, w * s);
      pos.push(c[0] + v.x, c[1] + v.y, c[2] + v.z);
      nrm.push(light.x, light.y, light.z);
    };
    for (const w of [1, -1]) {
      const edge = () => put(0.1, w * 0.42, s * 0.12);
      const root = () => put(-0.6, 0, -s * 0.1);
      const tip = () => put(0.75, 0, s * 0.42);
      root();
      if (w > 0) {
        edge();
        tip();
      } else {
        tip();
        edge();
      }
    }
    i++;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nrm, 3));
  return g;
}

const BUSH: readonly Ball[] = [
  [0, 0, 0, 0.36],
  [0.26, -0.07, 0.08, 0.25],
  [-0.24, -0.05, 0.14, 0.27],
  [0.03, -0.08, -0.26, 0.26],
  [-0.05, 0.17, 0.03, 0.25],
];

/** A bush of five soft lumps with leaves on it. `first` is the lump the island's own rng made. */
export function bushGeometry(first: BufferGeometry, rng: Rng): BufferGeometry {
  const parts = BUSH.map(([x, y, z, r], i) => {
    const src = i ? blob(r, rng, 0.12, 2) : first;
    const g = src.index ? src.toNonIndexed() : src.clone();
    src.dispose();
    for (const name of Object.keys(g.attributes))
      if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    if (!i) g.scale(0.86, 0.86, 0.86);
    return g.translate(x, y, z);
  });
  parts.push(leafFlakes(BUSH, 64, 0.13, rng) as (typeof parts)[number]);
  const out = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  return out;
}
