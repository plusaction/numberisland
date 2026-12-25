/** The building blocks of the portal models: one toy part, a pair of eyes (shared by every island's models). */
import { type Group, Mesh } from 'three/webgpu';
import { markStatic } from '../../engine/geo/merge';
import { ball } from '../../engine/geo/shapes';
import { PALETTE } from '../../engine/palette';
import { toyMaterial } from '../../engine/tsl/materials';

type Geo = ConstructorParameters<typeof Mesh>[0];
type Mat = ConstructorParameters<typeof Mesh>[1];
interface Put {
  at?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
  mat?: Mat;
}

export const INK = '#2b2f3a'; // eyes only
/** Trims, flags and checks: a bright toy blue, never dark ink (D63). */
export const TRIM = '#6f86c9';
export const GOLD = '#f2b632';

/** One toy part, placed and marked for merging. */
export function part(g: Group, geo: Geo, color: string, put: Put = {}): Mesh {
  const mesh = new Mesh(geo, put.mat ?? toyMaterial(color, { rimStrength: 0.35 }));
  if (put.at) mesh.position.set(...put.at);
  if (put.rot) mesh.rotation.set(...put.rot);
  if (put.scale) mesh.scale.set(...put.scale);
  mesh.castShadow = true;
  g.add(markStatic(mesh));
  return mesh;
}

/** Two round eyes with pupils and a glint, looking out along +Z. */
export function eyes(g: Group, y: number, z: number, gap = 0.1, size = 0.07) {
  for (const x of [-gap, gap]) {
    part(g, ball(size, 12), PALETTE.white, { at: [x, y, z] });
    part(g, ball(size * 0.55, 10), INK, { at: [x, y, z + size * 0.6] });
    part(g, ball(size * 0.2, 6), PALETTE.white, { at: [x + size * 0.25, y + size * 0.3, z + size * 1.05] });
  }
}
