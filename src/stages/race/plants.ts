/**
 * What grows beside the road, as three instanced parts that share one matrix each (the scene places them):
 * `low` round the tree's middle, `top` 1.15 above it and `trunk` 1.5 below it; the ground is 2.05 below.
 * Pines grew in the desert and on the beach too, so those tracks have cacti and palms (D93).
 */

import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type BufferGeometry, ConeGeometry, CylinderGeometry } from 'three/webgpu';
import { ball, capsule } from '../../engine/geo/shapes';

export type PlantKind = 'pine' | 'palm' | 'cactus';
export interface PlantParts {
  low: BufferGeometry;
  top: BufferGeometry;
  trunk: BufferGeometry;
}

function join(parts: BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return g;
}

/** A ring of long leaves that arch up a little and hang down at the tips. */
function fronds(n: number, y: number, length: number, droop: number, turn: number): BufferGeometry {
  return join(
    Array.from({ length: n }, (_, i) => {
      const leaf = ball(1, 10).clone();
      leaf.scale(length / 2, 0.05, 0.24);
      leaf.translate(length / 2, 0, 0);
      const p = leaf.getAttribute('position');
      for (let k = 0; k < p.count; k++) {
        const u = p.getX(k) / length;
        p.setY(k, p.getY(k) + 0.45 * u - droop * u * u);
      }
      leaf.computeVertexNormals();
      leaf.rotateY((i / n) * Math.PI * 2 + turn);
      leaf.translate(0, y, 0);
      return leaf;
    }),
  );
}

export function plantParts(kind: PlantKind): PlantParts {
  if (kind === 'palm')
    return {
      low: fronds(7, 1.35, 1.9, 1.35, 0),
      top: fronds(5, 0.3, 1.45, 0.7, 0.4),
      trunk: new CylinderGeometry(0.13, 0.24, 3.4, 10).translate(0, 1.15, 0),
    };
  if (kind === 'cactus') {
    const arm = (side: number, y: number, h: number) => [
      capsule(0.2, 0.5)
        .clone()
        .rotateZ(Math.PI / 2)
        .translate(side * 0.55, y, 0),
      capsule(0.2, h)
        .clone()
        .translate(side * 0.86, y + h / 2, 0),
    ];
    return {
      low: join([
        capsule(0.4, 2.2).clone().translate(0, -0.75, 0),
        ...arm(-1, -0.75, 0.75),
        ...arm(1, -0.35, 0.6),
      ]),
      top: ball(0.24, 12).clone().scale(1, 0.7, 1).translate(0, -0.3, 0),
      trunk: new CylinderGeometry(0.2, 0.26, 1.1, 8),
    };
  }
  return {
    low: new ConeGeometry(0.9, 2.6, 10),
    top: new ConeGeometry(0.65, 1.8, 10),
    trunk: new CylinderGeometry(0.2, 0.26, 1.1, 8),
  };
}
