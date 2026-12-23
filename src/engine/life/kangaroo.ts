import { Group, Mesh } from 'three/webgpu';
import { bakeParts } from '../geo/merge';
import { ball, capsule } from '../geo/shapes';
import { toyMaterial } from '../tsl/materials';
import { eyeDark, eyes } from './eyes';

/**
 * A toy kangaroo (V2 7.4) standing up, about 1 tall, facing +Z, with a baby peeking out of the pouch.
 * Its own file: the island's sign needs it on the first screen, the other animals come with their games.
 * `userData.joey` is the baby's head (the scene bobs it), `userData.legs` the feet group (squashes on landing).
 */
export function kangaroo(scale = 1, color = '#f0a868'): Group {
  const g = new Group();
  const fur = toyMaterial(color);
  const belly = toyMaterial('#ffe2bf');
  const body = new Mesh(ball(0.26, 16), fur);
  body.scale.set(0.95, 1.25, 0.9);
  body.position.y = 0.42;
  const tummy = new Mesh(ball(0.2, 14), belly);
  tummy.scale.set(0.85, 1.1, 0.6);
  tummy.position.set(0, 0.38, 0.13);
  const head = new Mesh(ball(0.17, 14), fur);
  head.position.set(0, 0.82, 0.04);
  const snout = new Mesh(ball(0.09, 12), belly);
  snout.scale.set(1, 0.8, 1.1);
  snout.position.set(0, 0.78, 0.18);
  const nose = new Mesh(ball(0.03, 8), eyeDark());
  nose.position.set(0, 0.81, 0.27);
  g.add(body, tummy, head, snout, nose);
  for (const sx of [-1, 1]) {
    const ear = new Mesh(capsule(0.045, 0.16), fur);
    ear.position.set(sx * 0.09, 1.0, 0.0);
    ear.rotation.z = -sx * 0.25;
    const arm = new Mesh(capsule(0.04, 0.12), fur);
    arm.position.set(sx * 0.15, 0.52, 0.17);
    arm.rotation.x = 0.9;
    g.add(ear, arm);
  }
  eyes(g, 0.87, 0.14, 0.065, 0.04);
  // big feet and the tail for balance
  const legs = new Group();
  for (const sx of [-1, 1]) {
    const foot = new Mesh(capsule(0.06, 0.2), fur);
    foot.rotation.x = Math.PI / 2;
    foot.position.set(sx * 0.12, 0.06, 0.08);
    legs.add(foot);
  }
  const tail = new Mesh(capsule(0.06, 0.45), fur);
  tail.rotation.x = 1.15;
  tail.position.set(0, 0.17, -0.3);
  g.add(legs, tail);
  // the baby in the pouch
  const joey = new Group();
  const jh = new Mesh(ball(0.075, 12), fur);
  const je = new Group();
  eyes(je, 0.02, 0.05, 0.03, 0.02);
  joey.add(jh, je);
  joey.position.set(0, 0.42, 0.24);
  g.add(joey);
  g.userData.joey = joey;
  g.userData.legs = legs;
  g.scale.setScalar(scale);
  return bakeParts(g);
}
