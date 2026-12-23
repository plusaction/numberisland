/** Two toy eyes, shared by every little animal. */
import { type Group, Mesh } from 'three/webgpu';
import { ball } from '../geo/shapes';
import { toyMaterial } from '../tsl/materials';

export const eyeWhite = () => toyMaterial('#ffffff', { finish: 'satin' });
export const eyeDark = () => toyMaterial('#2a2440', { finish: 'satin' });

export function eyes(g: Group, y: number, z: number, gap: number, r = 0.05) {
  for (const sx of [-1, 1]) {
    const w = new Mesh(ball(r, 10), eyeWhite());
    w.position.set(sx * gap, y, z);
    const p = new Mesh(ball(r * 0.55, 8), eyeDark());
    p.position.set(sx * gap, y, z + r * 0.6);
    g.add(w, p);
  }
}
