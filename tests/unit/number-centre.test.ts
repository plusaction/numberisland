import { Group, Object3D, PerspectiveCamera, Quaternion, Vector3 } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { plateOffset, screenTurn } from '../../src/engine/numbers/keep-readable';

/** A stand-in for NumberLabel (its glyph sprites need a canvas): only the fields the placement uses. */
class Tag extends Object3D {
  size = 0.6;
  out = 0.4;
}

describe('[D93] a number stands in the middle of its card, key or board', () => {
  it('the plate moves only along the line of sight, whatever the pitch, turn or scale', () => {
    const cam = new PerspectiveCamera(40, 16 / 9, 0.1, 100);
    for (const [y, z] of [
      [3, 14],
      [8.6, 12.6],
      [14, 5],
    ] as const) {
      cam.position.set(0, y, z);
      cam.lookAt(0, 0.5, 0);
      cam.updateMatrixWorld(true);
      for (const x of [-4, -1.6, 0, 2.4]) {
        const card = new Group();
        card.position.set(x, 0.4, 2);
        card.rotation.set(-0.4, 0.3, 0);
        card.scale.setScalar(1.3);
        const tag = new Tag();
        tag.position.set(0, 0.9, 0);
        card.add(tag);
        card.updateMatrixWorld(true);
        const middle = card.localToWorld(new Vector3(0, 0.9, 0));
        const plate = tag.localToWorld(plateOffset(tag, cam, 1.4, new Vector3()));
        const gap = middle.distanceTo(plate);
        expect(gap).toBeGreaterThan(0.5); // clear of the surface
        const a = middle.project(cam);
        const b = plate.project(cam);
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(1e-6);
      }
    }
  });

  it('its digits stand in one straight line on the screen, however the toy under it turns (V3 7.1)', () => {
    const cam = new PerspectiveCamera(42, 390 / 844, 0.1, 100);
    cam.position.set(0.9, 4.6, 12);
    cam.lookAt(0.9, 0.25, 1.2);
    cam.updateMatrixWorld(true);
    for (const turn of [0, 0.8, -Math.PI / 2 + 0.55, 2.6])
      for (const sway of [0, 0.12, -0.2]) {
        const toy = new Group();
        toy.position.set(1.5, 0.3, -1);
        toy.rotation.set(0, turn, sway);
        const tag = new Tag();
        tag.position.set(0.2, 3.1, 0);
        toy.add(tag);
        const fit = new Group(); // holds the digit sprites, side by side along x
        tag.add(fit);
        toy.updateMatrixWorld(true);
        screenTurn(tag, cam, fit.quaternion);
        fit.updateMatrixWorld(true);
        const [l, m, r] = [-0.2, 0, 0.2].map((x) => fit.localToWorld(new Vector3(x, 0, 0)).project(cam)) as [
          Vector3,
          Vector3,
          Vector3,
        ];
        // as far apart as on a label that faces the camera squarely, and level
        const flat = new Group();
        flat.position.copy(tag.getWorldPosition(new Vector3()));
        flat.quaternion.copy(cam.getWorldQuaternion(new Quaternion()));
        flat.updateMatrixWorld(true);
        const want = flat.localToWorld(new Vector3(0.2, 0, 0)).project(cam).x - m.x;
        expect(r.x - m.x).toBeCloseTo(want, 6);
        expect(m.x - l.x).toBeCloseTo(want, 6);
        expect(Math.abs(r.y - l.y)).toBeLessThan(1e-6);
      }
  });
});
