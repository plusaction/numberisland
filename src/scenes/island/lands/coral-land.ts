/**
 * 바닷속 산호 마을 — the fourth island's landscape (V3 5.1): a sandy plateau on the sea bed.
 *   • a light net from the surface wanders over the sand, shafts of light stand behind the village,
 *   • coral houses, tube and branch corals in the rim gaps, a conch-shell lighthouse,
 *   • seaweed ribbons that sway, bubbles rising from the sand,
 *   • small schools of fish and two jellyfish going round, a whale's shadow far away.
 * No sea surface and no mirror: the hub leaves them out for an underwater land.
 */

import { uniform } from 'three/tsl';
import {
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicNodeMaterial,
  type Object3D,
  TorusGeometry,
} from 'three/webgpu';
import { createRng } from '../../../domain/rng/rng';
import { markStatic } from '../../../engine/geo/merge';
import { ball, blob, disc, roundedBox } from '../../../engine/geo/shapes';
import { branchCoral, jellyfish, reefFish } from '../../../engine/life/sea';
import {
  lightNet,
  lightShafts,
  risingBubbles,
  seaweed,
  tubeCoral,
  WEED_GREENS,
} from '../../../engine/life/underwater';
import { sandMaterial, toyMaterial } from '../../../engine/tsl/materials';
import type { Obstacle } from '../paths';
import type { LandOptions, LandScene } from './land';

const PATH_R = 4.7;
const CORAL = ['#ff7f8f', '#ffa04d', '#c79bff', '#ff8fc4', '#ffd34d', '#5fd6c4'] as const;
const HOUSE = ['#ffb0a0', '#ffd68a', '#c9b3ff', '#8fe0d0'] as const;
/** The conch lighthouse stands here, clear of the portals (every 90°) and the submarine (225°). */
const CONCH_DEG = 135;

const at = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r, a };
};
const gap = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);

export function coralLand(o: LandOptions): LandScene {
  const rng = createRng('coral-island-land');
  const group = new Group();
  group.name = 'coral-land';
  const statics = new Group();
  group.add(statics);
  const obstacles: Obstacle[] = [];
  const flow = uniform(0);
  const nearPortal = (deg: number, by: number) => o.portalDegs.some((p) => gap(deg, p) < by);
  const toy = (hex: string) => toyMaterial(hex, { finish: 'satin' });
  const put = (g: Object3D, x: number, y: number, z: number, yaw = 0, cast = true) => {
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    g.traverse((m) => {
      if (m instanceof Mesh) {
        m.castShadow = cast;
        m.receiveShadow = true;
      }
    });
    statics.add(g);
  };

  // ── the sea bed round the plateau, fading into the water's blue
  const bed = new Mesh(new CircleGeometry(75, 48), sandMaterial('#a8d3cc'));
  bed.geometry.rotateX(-Math.PI / 2);
  bed.position.y = -1.15;
  group.add(bed);

  // low dunes, so the bed reads as sand and not as a water's surface
  for (let k = 0; k < 11; k++) {
    const p = at(k * 137.5 + 40, 10.5 + (k % 4) * 3.4);
    const dune = new Mesh(ball(1, 20), toyMaterial(k % 2 ? '#9fcdc6' : '#b8dccb', { finish: 'matte' }));
    put(dune, p.x, -1.2, p.z, k, false);
    dune.scale.set(2.6 + (k % 3) * 0.6, 0.36, 1.5);
  }

  // ── a path of shells and pebbles linking the portals
  for (let deg = 0; deg < 360; deg += 5.2) {
    if (nearPortal(deg, 13)) continue;
    const p = at(deg + (rng.float() - 0.5) * 1.4, PATH_R + (rng.float() - 0.5) * 0.2);
    const stone = new Mesh(
      disc(0.13 + rng.float() * 0.06, 0.06, 12),
      toy(rng.pick(['#fff6e6', '#ffd9e2', '#d5f0ff'])),
    );
    put(stone, p.x, 0.27, p.z, rng.float() * 3, false);
    stone.scale.z = 0.76;
  }

  // ── coral houses in the rim gaps, their doors to the middle
  let n = 0;
  for (const deg of [22, 52, 112, 158, 202, 248, 308, 338]) {
    const p = at(deg, 5.75 + (n % 2) * 0.25);
    const hex = HOUSE[n % HOUSE.length] as string;
    const s = 0.62 + (n % 3) * 0.1;
    const h = new Group();
    const wall = new Mesh(new CylinderGeometry(s * 0.62, s * 0.8, s * 1.15, 20), toy(hex));
    wall.position.y = s * 0.57;
    const cap = new Mesh(ball(s * 0.78, 20), toy(CORAL[(n + 1) % CORAL.length] as string));
    cap.scale.y = 0.72;
    cap.position.y = s * 1.18;
    const door = new Mesh(roundedBox(s * 0.42, s * 0.62, 0.08, 0.04), toy('#ffffff'));
    door.position.set(0, s * 0.32, s * 0.72);
    const pane = new Mesh(roundedBox(s * 0.3, s * 0.5, 0.08, 0.04), toy('#5fb8d6'));
    pane.position.set(0, s * 0.3, s * 0.745);
    h.add(wall, cap, door, pane);
    for (const x of [-0.34, 0.34]) {
      const win = new Mesh(new TorusGeometry(s * 0.12, s * 0.035, 8, 18), toy('#ffffff'));
      win.position.set(x * s, s * 0.82, s * 0.6);
      h.add(win);
    }
    // white spots on the roof, like a sea urchin's shell
    for (let k = 0; k < 7; k++) {
      const a = k * 0.9;
      const dot = new Mesh(ball(s * 0.07, 8), toy('#ffffff'));
      const e = 0.35 + (k % 2) * 0.4;
      dot.position.set(
        Math.cos(a) * Math.cos(e) * s * 0.78,
        s * 1.18 + Math.sin(e) * s * 0.56,
        Math.sin(a) * Math.cos(e) * s * 0.78,
      );
      h.add(dot);
    }
    put(h, p.x, 0.25, p.z, Math.atan2(-p.x, -p.z));
    obstacles.push({ x: p.x, z: p.z, r: s * 0.82 });
    n++;
  }

  // ── the conch lighthouse: a shell wound up to a point, a warm lamp in its top
  {
    const p = at(CONCH_DEG, 5.8);
    const g = new Group();
    let y = 0;
    for (let k = 0; k < 7; k++) {
      const r = 0.58 * 0.82 ** k;
      const turn = new Mesh(ball(r, 18), toy(k % 2 ? '#ffe0c2' : '#ffab8f'));
      turn.scale.y = 0.62;
      turn.position.set(Math.cos(k * 1.1) * r * 0.16, y + r * 0.5, Math.sin(k * 1.1) * r * 0.16);
      g.add(turn);
      y += r * 0.78;
    }
    const lip = new Mesh(new TorusGeometry(0.3, 0.1, 10, 24), toy('#ff8fa0'));
    lip.scale.set(0.8, 1.15, 1);
    lip.position.set(0, 0.36, 0.42);
    const lamp = new Mesh(ball(0.15, 14), toyMaterial('#ffe27a', { rimStrength: 1 }));
    lamp.position.y = y + 0.08;
    g.add(lip, lamp);
    put(g, p.x, 0.25, p.z, Math.atan2(-p.x, -p.z));
    obstacles.push({ x: p.x, z: p.z, r: 0.62 });
  }

  // ── corals: small ones between the houses, bigger ones down on the bed all round
  for (let k = 0; k < 14; k++) {
    const deg = k * (360 / 14) + 9;
    if (nearPortal(deg, 15) || gap(deg, o.boatDeg) < 12 || gap(deg, CONCH_DEG) < 9) continue;
    const p = at(deg, 6.35);
    put(branchCoral(0.55 + rng.float() * 0.25, CORAL[k % CORAL.length], k), p.x, 0.2, p.z, rng.float() * 6);
  }
  for (let k = 0; k < (o.low ? 18 : 40); k++) {
    const deg = k * 137.5;
    if (gap(deg, o.boatDeg) < 16) continue;
    const p = at(deg, 8.3 + (k % 7) * 1.5 + rng.float());
    const hex = CORAL[(k * 5) % CORAL.length] as string;
    if (k % 3 === 0) put(branchCoral(1.1 + rng.float() * 0.7, hex, k), p.x, -1.2, p.z, 0, false);
    else if (k % 3 === 1) {
      put(tubeCoral(hex), p.x, -1.15, p.z, k, false);
    } else {
      const rock = new Mesh(blob(0.6 + rng.float() * 0.5, rng, 0.2, 3), toy(k % 2 ? '#8fb7c9' : '#a9c6b8'));
      rock.scale.y = 0.7;
      put(rock, p.x, -1.05, p.z, k, false);
    }
  }
  markStatic(statics);

  // ── seaweed: a small wood behind each house and clumps on the bed
  const weeds: { x: number; z: number; h: number; hex: string }[] = [];
  for (let k = 0; k < (o.low ? 10 : 20); k++) {
    const out = k % 2 === 1;
    const deg = k * 47 + 33;
    // the tall ones out on the bed stay well out of the way of the camera at a door
    if (nearPortal(deg, out ? 30 : 14) || gap(deg, o.boatDeg) < 14) continue;
    const c = at(deg, out ? 8.6 + (k % 3) : 6.55);
    for (let j = 0; j < 6; j++)
      weeds.push({
        x: c.x + (rng.float() - 0.5) * 0.9,
        z: c.z + (rng.float() - 0.5) * 0.9,
        h: (out ? 1.7 : 0.9) + rng.float() * 0.8,
        hex: rng.pick(WEED_GREENS),
      });
  }
  const weed = seaweed(weeds, flow);
  group.add(weed.mesh);

  // ── light
  const net = o.low ? null : lightNet(flow, { r: 6.6, y: 0.262 }, { from: 7.2, to: 24, y: -1.13 });
  if (net) group.add(net);
  const shafts = lightShafts();
  group.add(shafts);

  // ── bubbles from four springs in the sand
  const bubbles = risingBubbles([at(75, 3.3), at(195, 3.2), at(320, 3.4), at(15, 7.6)], o.low ? 16 : 32);
  group.add(bubbles.mesh);

  // ── swimmers: fish schools round the village, jellyfish higher up
  const inTheWay: Object3D[] = [];
  const swimmers: {
    o: Object3D;
    r: number;
    y: number;
    speed: number;
    ph: number;
    tail: Object3D[];
    jelly: boolean;
  }[] = [];
  const FISH = ['#ff9d4d', '#ffd23f', '#ff7fa8'] as const;
  for (let i = 0; i < (o.low ? 1 : 3); i++) {
    const school = new Group();
    const tails: Object3D[] = [];
    for (let k = 0; k < (o.low ? 2 : 3); k++) {
      const f = reefFish(0.72 - k * 0.07, FISH[i], i === 1 ? '#5fb8ff' : '#ffe27a');
      f.position.set(k === 1 ? 0.38 : k === 2 ? -0.32 : 0, k * 0.14 - 0.1, -k * 0.42);
      f.traverse((m) => {
        if (m instanceof Mesh) m.castShadow = false;
      });
      school.add(f);
      tails.push(f.userData.tail as Object3D);
    }
    group.add(school);
    inTheWay.push(school);
    swimmers.push({
      o: school,
      r: 6.9 + i * 0.7,
      y: 1.7 + i * 0.75,
      speed: i % 2 ? -0.16 : 0.2,
      ph: i * 2.3,
      tail: tails,
      jelly: false,
    });
  }
  for (let i = 0; i < (o.low ? 1 : 2); i++) {
    const j = jellyfish(1.1, i ? '#ffb3d6' : '#d9b8ff');
    j.traverse((m) => {
      if (m instanceof Mesh) m.castShadow = false;
    });
    group.add(j);
    inTheWay.push(j);
    swimmers.push({ o: j, r: 7.6, y: 3.0 + i * 0.5, speed: 0.035, ph: 1.2 + i * 3, tail: [], jelly: true });
  }

  // ── a whale's shadow, far off in the blue
  const whale = new Group();
  {
    const dark = new MeshBasicNodeMaterial({
      color: '#4aa3cc',
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    });
    const body = new Mesh(ball(1, 24), dark);
    body.scale.set(1.6, 1.5, 4.6);
    const tail = new Mesh(new ConeGeometry(0.9, 3.4, 16), dark);
    tail.rotation.x = -Math.PI / 2;
    tail.position.z = -4.6;
    whale.add(body, tail);
    for (const s of [-1, 1]) {
      const fluke = new Mesh(ball(0.8, 14), dark);
      fluke.scale.set(1.5, 0.2, 0.7);
      fluke.position.set(s * 1, 0, -6.2);
      fluke.rotation.y = s * 0.4;
      const fin = new Mesh(ball(0.7, 14), dark);
      fin.scale.set(1.6, 0.2, 0.7);
      fin.position.set(s * 1.9, -0.7, 1);
      fin.rotation.y = s * 0.6;
      whale.add(fluke, fin);
    }
    whale.traverse((m) => {
      if (m instanceof Mesh) m.userData.static = true;
    });
  }
  group.add(whale);

  let t = 0;
  const place = () => {
    for (const s of swimmers) {
      const a = s.ph + t * s.speed;
      s.o.position.set(
        Math.cos(a) * s.r,
        s.y + Math.sin(t * (s.jelly ? 1.1 : 0.8) + s.ph) * (s.jelly ? 0.3 : 0.12),
        Math.sin(a) * s.r,
      );
      s.o.rotation.y = s.jelly ? Math.PI / 2 - a : s.speed > 0 ? -a : Math.PI - a;
      s.tail.forEach((f, k) => {
        f.rotation.y = Math.sin(t * 7 + k * 1.4 + s.ph) * 0.45;
      });
      if (s.jelly) s.o.scale.setScalar(1.1 * (1 + Math.sin(t * 2.2 + s.ph) * 0.05));
    }
    const w = 2.2 + t * 0.012;
    whale.position.set(Math.cos(w) * 34, 7 + Math.sin(t * 0.2) * 0.8, Math.sin(w) * 34);
    whale.rotation.y = -w;
  };
  bubbles.place(0);
  place();
  return {
    group,
    obstacles,
    inTheWay,
    update(dt, yaw) {
      // the shafts always stand behind the village
      shafts.rotation.y = yaw;
      if (o.calm) return;
      t += dt;
      flow.value = t;
      bubbles.place(t);
      place();
    },
    dispose() {
      weed.low.dispose();
    },
  };
}
