/**
 * The little stage behind the result card (V3 4.3): the game just played stands on a round podium with the monster
 * friend beside it, on a hill in the colours of that game's island. The friend jumps once for every star; with no
 * star it still waves (P2: never sad). It fills whatever part of the screen the card leaves free.
 */
import { Box3, CylinderGeometry, Group, Mesh, Vector3 } from 'three/webgpu';
import type { IslandId, StageId } from '../../domain/stage/types';
import { islandOf } from '../../domain/stage/types';
import { Spring } from '../../engine/fx/juice';
import { bakeParts } from '../../engine/geo/merge';
import { releaseTree } from '../../engine/geo/release';
import { ball, disc, ring } from '../../engine/geo/shapes';
import { PALETTE } from '../../engine/palette';
import { toyMaterial } from '../../engine/tsl/materials';
import { type Grade, OPEN_SKY_GRADE, type RenderWorld } from '../../engine/world';
import type { SceneController } from '../common/controller';
import { createFriend } from '../island/friend';
import { portalModel } from '../island/portal-models';

interface Look {
  top: string;
  bottom: string;
  ground: string;
  /** Far hills, near to far. */
  hills: readonly [string, string, string];
  drum: string;
  trim: string;
}

const LOOKS: Readonly<Record<IslandId, Look>> = {
  1: {
    top: '#7cc8fb',
    bottom: '#dff4ff',
    ground: '#7cc653',
    hills: ['#63b04a', '#86cf6a', '#a9dcae'],
    drum: '#ff8f5e',
    trim: '#ffd35a',
  },
  2: {
    top: '#a9b4ff',
    bottom: '#ffe1f0',
    ground: '#8fdcb4',
    hills: ['#f59ac0', '#c3a4f2', '#a9dcf2'],
    drum: '#ff86b4',
    trim: '#ffe27a',
  },
  3: {
    top: '#6fb2f4',
    bottom: '#e6f5ff',
    ground: '#b9d3ea',
    hills: ['#93b8e0', '#b4cdec', '#d3e3f5'],
    drum: '#5f9bea',
    trim: '#ffd35a',
  },
  4: {
    top: '#a8ecf7',
    bottom: '#5fbfe0',
    ground: '#f3dca6',
    hills: ['#ff9fb0', '#ffc27a', '#a9b8f2'],
    drum: '#ff8f8a',
    trim: '#8fe6dc',
  },
};

/** The part of the screen left free by the card, as fractions from the top-left corner. */
export interface FreeArea {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Podium extends SceneController {
  setFree(area: FreeArea): void;
  /** The card is up: the friend starts to celebrate (with the stars landing one by one). */
  play(): void;
}

/** What must show: the podium with everything on it (world units), and how it is looked at. */
const WIDE = 6.4;
const TALL = 4.5;
const MID_Y = 1.75;
const FOV = 30;
const PITCH = 0.2;

function balloons(colors: readonly string[]): Group {
  const g = new Group();
  colors.forEach((c, i) => {
    const x = (i - 1) * 0.42;
    const y = 2.5 + (i === 1 ? 0.45 : 0);
    const b = new Mesh(ball(0.34, 20), toyMaterial(c));
    b.position.set(x, y, 0);
    b.scale.y = 1.15;
    const string = new Mesh(new CylinderGeometry(0.014, 0.014, y - 0.3, 5), toyMaterial(PALETTE.white));
    string.position.set(x / 2, y / 2 - 0.05, 0);
    string.rotation.z = -Math.atan2(x, y);
    g.add(b, string);
  });
  return bakeParts(g);
}

export function createPodium(
  world: RenderWorld,
  opts: { stage: StageId; stars: number; still: boolean },
): Podium {
  const look = LOOKS[islandOf(opts.stage)];
  const root = new Group();
  root.name = 'podium';
  world.scene.add(root);
  world.setGround(0, 7);
  const grade: Grade = { ...OPEN_SKY_GRADE, exposure: 1.14, sun: 1, hemi: 1 };
  world.setGrade(grade);
  world.setMood({ sky: { top: look.top, bottom: look.bottom }, fogNear: 30, fogFar: 90 });

  // the hill and the round tops behind it: one mesh
  const land = new Group();
  const floor = new Mesh(disc(80, 0.4), toyMaterial(look.ground, { finish: 'matte' }));
  floor.position.y = -0.2;
  land.add(floor);
  for (const [x, z, r, c] of [
    [-9, -11, 4.6, 0],
    [7.5, -12, 5.2, 0],
    [-1.5, -17, 6.2, 1],
    [15, -18, 7, 1],
    [-17, -19, 7.6, 1],
    [5, -25, 9, 2],
    [-9, -26, 8.4, 2],
  ] as const) {
    const hill = new Mesh(ball(r, 28), toyMaterial(look.hills[c], { finish: 'matte' }));
    hill.scale.y = 0.55;
    hill.position.set(x, -0.6, z);
    land.add(hill);
  }
  for (const m of land.children) m.receiveShadow = true;
  root.add(bakeParts(land));

  // the podium: a drum with a white top, a bright rim and a row of studs
  const drum = new Group();
  const base = new Mesh(disc(2.55, 0.34), toyMaterial(look.trim));
  base.position.y = 0.17;
  const side = new Mesh(disc(2.3, 0.4), toyMaterial(look.drum));
  side.position.y = 0.52;
  const top = new Mesh(disc(2.12, 0.1), toyMaterial('#fff8ec', { finish: 'satin' }));
  top.position.y = 0.76;
  const rim = new Mesh(ring(2.2, 0.08), toyMaterial(PALETTE.white));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.72;
  drum.add(base, side, top, rim);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const stud = new Mesh(ball(0.1, 10), toyMaterial(PALETTE.white));
    stud.position.set(Math.sin(a) * 2.3, 0.52, Math.cos(a) * 2.3);
    drum.add(stud);
  }
  for (const m of drum.children) {
    m.castShadow = true;
    m.receiveShadow = true;
  }
  root.add(bakeParts(drum));

  const toy = new Group();
  toy.position.set(-0.55, 0.81, -0.35);
  toy.rotation.y = 0.18;
  const model = portalModel(opts.stage);
  model.traverse((o) => {
    o.castShadow = true;
  });
  // tall castles and flat ponds alike fill the same place
  const size = new Box3().setFromObject(model).getSize(new Vector3());
  model.scale.setScalar(Math.min(2.2, 2.7 / Math.max(size.x, size.z), 2.5 / size.y));
  toy.add(model);
  root.add(toy);

  const friend = createFriend();
  const holder = new Group();
  holder.position.set(1.2, 0.81, 0.85);
  holder.rotation.y = -0.12;
  holder.scale.setScalar(1.05);
  holder.add(friend.group);
  root.add(holder);

  const bunches = [
    balloons([PALETTE.berry, PALETTE.sun, PALETTE.sky]),
    balloons([PALETTE.sky, PALETTE.berry, PALETTE.mint]),
  ];
  bunches.forEach((b, i) => {
    b.position.set(i ? 2.35 : -2.35, 0.3, -1.1);
    root.add(b);
  });

  let free: FreeArea = { x0: 0, y0: 0, x1: 1, y1: 1 };
  let framedFor = '';
  const cam = world.camera;
  const frame = () => {
    const key = `${cam.aspect.toFixed(3)}|${free.x0}|${free.y0}|${free.x1}|${free.y1}`;
    if (key === framedFor) return;
    framedFor = key;
    // a card that leaves almost nothing free: keep a sensible size behind it
    const w = Math.max(0.25, free.x1 - free.x0);
    const h = Math.max(0.22, free.y1 - free.y0);
    const tan = Math.tan((FOV * Math.PI) / 360);
    const d = Math.max(TALL / (2 * tan * h), WIDE / (2 * tan * cam.aspect * w)) * 1.04;
    cam.fov = FOV;
    cam.position.set(0, MID_Y + Math.sin(PITCH) * d, Math.cos(PITCH) * d);
    cam.lookAt(0, MID_Y, 0);
    const a = cam.aspect;
    cam.setViewOffset(a, 1, (0.5 - (free.x0 + free.x1) / 2) * a, 0.5 - (free.y0 + free.y1) / 2, a, 1);
    const fog = world.scene.fog as { near: number; far: number } | null;
    if (fog) {
      fog.near = d + 14;
      fog.far = d + 70;
    }
  };

  const pop = new Spring(opts.still ? 1 : 0.6, 150, 11);
  pop.target = 1;
  let t = 0;
  /** Seconds since the card came up (null: not yet). */
  let since: number | null = null;
  let hops = 0;
  let papers = 0;
  frame();
  world.applyMaterialTier();
  const update = (dt: number) => {
    frame();
    if (opts.still) {
      friend.lookAt(cam.position);
      friend.update(0, 0, true);
      return;
    }
    t += dt;
    if (since !== null) {
      since += dt;
      // one jump per star as it lands on the card, then a happy hop now and then
      const next = hops < opts.stars ? 0.45 + hops * 0.45 : 3.4 + (hops - opts.stars) * 3.2;
      if (since > next) {
        hops++;
        if (opts.stars > 0) friend.cheer(true);
        else friend.surprise();
        pop.impulse(opts.stars > 0 ? 1.1 : 0.4);
      }
      if (opts.stars === 3 && papers < 4 && since > 1.5 + papers * 0.35) {
        const side = papers % 2 ? 1 : -1;
        world.particles.emit('confetti', { x: side * 1.7, y: 3.4, z: 0.4 }, world.tier === 'low' ? 14 : 34);
        papers++;
      }
    }
    const s = 1 + (pop.update(dt) - 1) * 0.5;
    toy.scale.set(2 - s, s, 2 - s);
    toy.rotation.y = 0.18 + Math.sin(t * 0.7) * 0.16;
    // it rocks from side to side like a wave of the whole body (it has no arms)
    holder.rotation.z = Math.sin(t * 2.6) * 0.07;
    bunches.forEach((b, i) => {
      b.rotation.z = Math.sin(t * 1.1 + i * 2) * 0.05;
      b.rotation.x = Math.cos(t * 0.9 + i) * 0.03;
    });
    friend.lookAt(cam.position);
    friend.update(dt, t, false);
  };

  return {
    free: true,
    setFree(area) {
      free = area;
    },
    play() {
      since ??= 0;
    },
    update,
    dispose() {
      cam.clearViewOffset();
      if (world.currentGrade === grade) world.setGrade(null);
      world.clearMood();
      releaseTree(root);
    },
  };
}
