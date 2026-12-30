/** The number tree in the middle of the island: trunk, branches and a crown of soft leaf balls (D66). */
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  type BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
} from 'three/webgpu';
import { createRng, type Rng } from '../../domain/rng/rng';
import type { IslandId } from '../../domain/stage/types';
import { markStatic } from '../../engine/geo/merge';
import { blob } from '../../engine/geo/shapes';
import { grassVertexMaterial, toyMaterial, woodMaterial } from '../../engine/tsl/materials';
import { CROWN_BALLS } from './growth-tree';
import { leafFlakes } from './leafy';

export interface NumberTree {
  tree: Group;
  /** Holds the leaves and whatever grew on them; it breathes. */
  crown: Group;
  leaves: Mesh | null;
}

/** `rng` is the island's own stream (the first leaf ball draws from it, so the island stays as it was). */
export function numberTree(
  crownColor: string,
  islandId: IslandId,
  rng: Rng,
  trunkColor?: string,
): NumberTree {
  const tree = new Group();
  {
    // a gently tapered, slightly leaning trunk with root flares and two branches up into the crown (D66)
    const tg = new CylinderGeometry(0.2, 0.34, 1.7, 20, 8);
    const tp = tg.getAttribute('position');
    for (let i = 0; i < tp.count; i++) {
      const k = (tp.getY(i) + 0.85) / 1.7; // 0 at the foot → 1 at the top
      tp.setX(i, tp.getX(i) + Math.sin(k * Math.PI * 0.9) * 0.07);
      tp.setZ(i, tp.getZ(i) - k * k * 0.05);
    }
    tg.computeVertexNormals();
    const bark = trunkColor ? toyMaterial(trunkColor, { finish: 'satin' }) : woodMaterial('#8a5a3c');
    const trunk = new Mesh(tg, bark);
    trunk.position.y = 1.0;
    trunk.castShadow = true;
    tree.add(markStatic(trunk));
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + 0.4;
      const flare = new Mesh(new CylinderGeometry(0.04, 0.13, 0.55, 10), bark);
      flare.position.set(Math.cos(a) * 0.3, 0.3, Math.sin(a) * 0.3);
      flare.rotation.set(Math.sin(a) * 1.05, 0, -Math.cos(a) * 1.05);
      flare.castShadow = true;
      tree.add(markStatic(flare));
    }
    for (const [a, tilt, len] of [
      [0.6, 0.75, 0.8],
      [3.6, 0.65, 0.7],
    ] as const) {
      const br = new Mesh(new CylinderGeometry(0.06, 0.11, len, 10), bark);
      br.position.set(Math.cos(a) * len * 0.3, 1.65 + len * 0.35, Math.sin(a) * len * 0.3);
      br.rotation.set(Math.sin(a) * tilt, 0, -Math.cos(a) * tilt);
      br.castShadow = true;
      tree.add(markStatic(br));
    }
  }
  let leavesMesh: Mesh | null = null;
  // the crown: a cluster of soft leaf balls in three close shades, not one lump (D66)
  const crown = new Group();
  crown.position.y = 2.25;
  {
    const treeRng = createRng(islandId === 1 ? 'island-tree' : `island-${islandId}-tree`);
    const shade = (dl: number) => `#${new Color(crownColor).offsetHSL(0, 0, dl).getHexString()}`;
    // all leaf balls are one vertex-coloured mesh: one draw (and one shadow, one mirror draw) instead of seven
    // (V3 1.4)
    const parts: BufferGeometry[] = [];
    const c = new Color();
    CROWN_BALLS.forEach(([x, y, z, r, dl], i) => {
      // the first ball keeps the island's own random stream, so the rest of the island stays where it was
      const src = i === 0 ? blob(r, rng, 0.15) : blob(r, treeRng, 0.16, 3);
      const geo = (src.index ? src.toNonIndexed() : src.clone()) as BufferGeometry;
      src.dispose();
      for (const name of Object.keys(geo.attributes))
        if (name !== 'position' && name !== 'normal') geo.deleteAttribute(name);
      geo.translate(x, y, z);
      c.set(shade(dl));
      const n = geo.getAttribute('position').count;
      const col = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) col.set([c.r, c.g, c.b], k * 3);
      geo.setAttribute('color', new Float32BufferAttribute(col, 3));
      parts.push(geo);
    });
    // leaves on the crown, a shade lighter and darker than the ball they sit on
    for (const [k, dl] of [0.05, -0.05].entries()) {
      const flakes = leafFlakes(CROWN_BALLS, 260, 0.25, createRng(`leaves-${islandId}-${k}`));
      c.set(shade(dl));
      const n = flakes.getAttribute('position').count;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
      flakes.setAttribute('color', new Float32BufferAttribute(col, 3));
      parts.push(flakes);
    }
    const leaves = mergeGeometries(parts, false);
    for (const g of parts) g.dispose();
    if (leaves) {
      const m = new Mesh(leaves, grassVertexMaterial());
      m.castShadow = true;
      m.receiveShadow = true;
      crown.add(m);
      leavesMesh = m;
    }
  }
  tree.add(crown);
  return { tree, crown, leaves: leavesMesh };
}
