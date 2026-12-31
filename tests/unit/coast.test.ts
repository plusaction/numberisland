/** The beach round a play top follows the top's own shape (v4.1, D156). */
import { type BufferGeometry, type Mesh, Vector3 } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { COAST, LAWN_EDGE } from '../../src/engine/geo/shore';
import { type GroundShape, mapDiorama, outlineOf } from '../../src/stages/_shared/diorama';

const SHAPES: GroundShape[] = ['round', 'square', 'hex', 'blob', 'flower'];
const at = new Vector3();

describe('coast', () => {
  for (const shape of SHAPES)
    it(`${shape}: the sand starts right at the edge of the play top`, () => {
      const g = mapDiorama(shape, '#8bd48f', 7.2, undefined, 'sea');
      g.updateMatrixWorld(true);
      // the top is the first thing in the diorama; its upper rim is what the child sees
      const top = g.children[0];
      const far = new Map<number, number>();
      top?.traverse((o) => {
        const geo = (o as Mesh).geometry as BufferGeometry | undefined;
        const p = geo?.getAttribute('position');
        for (let i = 0; p && i < p.count; i++) {
          at.fromBufferAttribute(p as never, i).applyMatrix4(o.matrixWorld);
          if (at.y < -0.2) continue;
          const r = Math.hypot(at.x, at.z);
          const a = Math.atan2(at.z, at.x);
          expect(r, `${shape} at ${a.toFixed(2)}`).toBeLessThan(outlineOf(shape, 7.2)(a) + 0.09);
          const k = Math.round((a / Math.PI) * 6);
          far.set(k, Math.max(far.get(k) ?? 0, r / outlineOf(shape, 7.2)(a)));
        }
      });
      // and nowhere a gap between the two (corners of a hexagon are 60° apart: only sectors with a corner count)
      const reach = [...far.values()].filter((v) => v > 0.9);
      expect(reach.length).toBeGreaterThanOrEqual(6);
      expect(Math.max(...reach)).toBeGreaterThan(0.97);
    });

  it('the hub: the lawn ends on the sand, the sand well before the boat', () => {
    for (let a = 0; a < Math.PI * 2; a += 0.05) {
      expect(LAWN_EDGE(a)).toBeGreaterThan(6.45);
      expect(LAWN_EDGE(a)).toBeLessThan(6.8);
      expect(COAST(a)).toBeGreaterThan(7.3);
      expect(COAST(a)).toBeLessThan(8.2);
    }
  });
});
