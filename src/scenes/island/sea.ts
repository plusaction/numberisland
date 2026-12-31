/** What lies round the island: the sea (with its mirror on high tiers) and the boat that waits in it. */
import type { reflector } from 'three/tsl';
import { type Camera, CylinderGeometry, ExtrudeGeometry, Group, Mesh, Shape } from 'three/webgpu';
import type { IslandId } from '../../domain/stage/types';
import { MIRROR_LAYER } from '../../engine/geo/budget';
import { bakeParts } from '../../engine/geo/merge';
import { capsule, roundedBox, waterPlane, waterRing } from '../../engine/geo/shapes';
import { COAST, type Outline, washStrip } from '../../engine/geo/shore';
import { PALETTE } from '../../engine/palette';
import { toyMaterial, waterMaterial, woodMaterial } from '../../engine/tsl/materials';
import { washMaterial } from '../../engine/tsl/shore-materials';
import { WAVES_SEA } from '../../engine/water/waves';
import type { RenderWorld } from '../../engine/world';

/** How low the sea lies under the flat sand, and where the beach starts to run down into it. */
export const SEA_Y = -0.55;
export const SAND_FROM: Outline = () => 6.95;

/** The sea round an island: the near swell (with a mirror on high tiers) and the flat far ring. */
export function openSea(world: RenderWorld, mirror: ReturnType<typeof reflector> | undefined): Mesh[] {
  const sea = new Mesh(
    waterPlane(22, 96),
    waterMaterial('#0b5f86', '#2fb4cc', 22, WAVES_SEA, true, mirror, 8.3),
  );
  if (mirror) {
    // the mirror only sees the island's big shapes (V3 1.4): at 0.4 resolution under the swell small props do
    // not show, and each one cost a draw in the mirror pass. Its camera is a clone of the main one made on the
    // first frame; it is put on the mirror layer, and the lights join that layer so it is still lit.
    const base = mirror.reflector as unknown as {
      getVirtualCamera(c: Camera): Camera;
      updateBefore(frame: unknown): unknown;
    };
    const getCam = base.getVirtualCamera.bind(base);
    base.getVirtualCamera = (c) => {
      const v = getCam(c);
      v.layers.set(MIRROR_LAYER);
      return v;
    };
    // the sun's shadow map is drawn once per camera per frame: the mirror's camera would draw it all again.
    // It reuses the map the main view draws (the mirror is blurry and wavy; nobody sees a frame's lag).
    const renderMirror = base.updateBefore.bind(base);
    base.updateBefore = (frame) => {
      const sh = world.sun.shadow;
      const auto = sh.autoUpdate;
      sh.autoUpdate = false;
      try {
        return renderMirror(frame);
      } finally {
        sh.autoUpdate = auto;
      }
    };
    world.sun.layers.enable(MIRROR_LAYER);
    world.hemi.layers.enable(MIRROR_LAYER);
    // the mirror plane is the target's XY plane: lay it flat on the water
    mirror.target.rotateX(-Math.PI / 2);
    sea.add(mirror.target);
  }
  sea.position.y = SEA_Y;
  sea.receiveShadow = true;
  sea.userData.noMirror = true; // the mirror is the water: it never shows the water itself
  // far sea to the horizon: same material (flat beyond the wave radius), 1/40 of the vertices
  const farSea = new Mesh(waterRing(22, 140), sea.material);
  farSea.position.y = sea.position.y;
  farSea.userData.noMirror = true;
  // the waves that come in over the beach (v4.1, D156)
  const wash = new Mesh(washStrip('hub', SAND_FROM, COAST, SEA_Y), washMaterial('#8fe3e0'));
  wash.name = 'wash';
  wash.receiveShadow = true;
  wash.userData.noMirror = true;
  return [sea, farSea, wash];
}

/** The toy sailing boat between the islands (D64), its flag in the island's colour. */
export function sailBoat(islandId: IslandId): Group {
  const boat = new Group();
  const hull = new Mesh(capsule(0.42, 1.3), toyMaterial('#ff8a5c', { finish: 'satin' }));
  hull.rotation.z = Math.PI / 2;
  hull.scale.set(0.75, 1, 1.25);
  const deck = new Mesh(roundedBox(1.5, 0.12, 0.62, 0.05), woodMaterial('#e8b07a'));
  deck.position.y = 0.28;
  const mast = new Mesh(new CylinderGeometry(0.04, 0.05, 1.5, 8), woodMaterial('#a0643c'));
  mast.position.y = 1.0;
  // a real triangle sail whose straight edge hangs on the mast (it used to float beside it)
  const sailShape = new Shape();
  sailShape.moveTo(0.05, 0.42);
  sailShape.lineTo(0.05, 1.62);
  sailShape.quadraticCurveTo(0.42, 0.95, 0.78, 0.46);
  sailShape.lineTo(0.05, 0.42);
  const sailGeo = new ExtrudeGeometry(sailShape, {
    depth: 0.03,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
    curveSegments: 10,
  });
  sailGeo.translate(0, 0, -0.015);
  const sail = new Mesh(sailGeo, toyMaterial(PALETTE.white, { finish: 'satin' }));
  const flag = new Mesh(
    roundedBox(0.3, 0.18, 0.02, 0.01),
    toyMaterial(islandId === 1 ? '#ff7fa8' : islandId === 2 ? '#4fc3ff' : '#ffd84d', { finish: 'satin' }),
  );
  flag.position.set(0.17, 1.66, 0);
  for (const m of [hull, deck, mast, sail, flag]) {
    m.castShadow = true;
    boat.add(m);
  }
  // a rainbow stripe on the hull: this boat goes to the rainbow island
  ['#ff5f7e', '#ffd23f', '#4fc3ff'].forEach((c, i) => {
    const band = new Mesh(roundedBox(1.62, 0.05, 0.9, 0.02), toyMaterial(c, { finish: 'satin' }));
    band.position.y = 0.05 - i * 0.07;
    boat.add(band);
  });
  // hull, sail, flag and stripes share one satin look; deck and mast are wood: 8 draws → 3 (V3 1.6)
  bakeParts(boat);
  return boat;
}
