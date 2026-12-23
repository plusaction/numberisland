/** Lily leaves for the ponds (D97, D100): the frog's number line and the fishing pond's floating greens. */
import { BufferAttribute, BufferGeometry, Color, Mesh } from 'three/webgpu';
import { cached } from '../../engine/geo/shapes';
import { toyVertexMaterial } from '../../engine/tsl/materials';

/**
 * A lily leaf, 1 unit in radius: a notch, veins and a rim that curls up a little. Coloured per vertex, so all
 * leaves of one green share a geometry.
 */
function leafGeometry(hex: string): BufferGeometry {
  const SEG = 72;
  const RINGS = [0.16, 0.45, 0.75, 0.93, 1];
  const NOTCH = 0.34;
  const green = new Color(hex);
  const vein = green.clone().lerp(new Color('#f4ffd8'), 0.42);
  const edge = green.clone().multiplyScalar(0.78);
  const pos: number[] = [0, 0.03, 0];
  const col: number[] = [vein.r, vein.g, vein.b];
  const c = new Color();
  const ringOf = (k: number, y: (a: number) => number, tint: (a: number) => Color) => {
    for (let i = 0; i <= SEG; i++) {
      // the notch opens to the back right, away from the number
      const a = -0.9 + NOTCH / 2 + (i / SEG) * (Math.PI * 2 - NOTCH);
      const end = Math.min(i, SEG - i);
      const r = k * (end < 3 ? 1 - (3 - end) * 0.025 * k : 1);
      pos.push(Math.cos(a) * r, y(a), Math.sin(a) * r);
      const t = tint(a);
      col.push(t.r, t.g, t.b);
    }
  };
  for (const k of RINGS) {
    ringOf(
      k,
      (a) => 0.03 + 0.06 * k ** 5 + 0.012 * k * Math.cos(a * 9),
      (a) => {
        const ray = Math.max(0, Math.cos(a * 9)) ** 14 * (1 - k * 0.55);
        return c
          .copy(green)
          .lerp(vein, ray)
          .lerp(edge, k > 0.95 ? 0.7 : 0);
      },
    );
  }
  // the thick rim going down to the water
  ringOf(
    0.95,
    () => -0.045,
    () => c.copy(edge),
  );
  const idx: number[] = [];
  const at = (ring: number, i: number) => 1 + ring * (SEG + 1) + i;
  for (let i = 0; i < SEG; i++) idx.push(0, at(0, i + 1), at(0, i));
  for (let k = 0; k < RINGS.length; k++)
    for (let i = 0; i < SEG; i++)
      idx.push(at(k, i), at(k, i + 1), at(k + 1, i + 1), at(k, i), at(k + 1, i + 1), at(k + 1, i));
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A leaf 1 unit in radius; scale it to size. */
export function lilyLeaf(hex: string): Mesh {
  const m = new Mesh(
    cached(`lily|${hex}`, () => leafGeometry(hex)),
    toyVertexMaterial('0.42|0.25'),
  );
  m.receiveShadow = true;
  m.castShadow = true;
  return m;
}
