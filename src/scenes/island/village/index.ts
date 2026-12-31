/**
 * Everything on the island that came there because of the child (v4.0): the decorations its gems opened, the
 * friend with a favour to ask, the friends who stayed, and what their favours built. Fetched after the first
 * paint (it is not in the first download). Things and friends give a little bounce when the child's friend
 * walks by.
 */
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Color, Group, InstancedMesh, Matrix4, Mesh, type Object3D, Quaternion, Vector3 } from 'three/webgpu';
import { DEX } from '../../../domain/dex/dex';
import { FAVORS, FAVORS_PER_ISLAND } from '../../../domain/favors';
import { DECOR, DECOR_PER_ISLAND, type DecorId } from '../../../domain/meta';
import type { IslandId } from '../../../domain/stage/types';
import { Spring, squashScale } from '../../../engine/fx/juice';
import { markStatic, mergeStatic } from '../../../engine/geo/merge';
import { ball, capsule, ring } from '../../../engine/geo/shapes';
import { toyMaterial } from '../../../engine/tsl/materials';
import type { Place } from '../hero';
import type { Decor } from '../lands/land';
import type { Ground, Obstacle } from '../paths';
import { askerRoom, DECOR_SIZE, DECOR_SPOT, FAVOR_SPOT, THING_SCALE, thingRoom } from '../spots';
import { bakeDecor, decorModel } from './decor';
import { favorThing } from './favor-things';
import { createFootfall } from './footfall';
import { createGuest, type Guest } from './guest';
import { ONE_LOOK } from './parts';

export { decorModel };

export interface VillageOptions {
  root: Group;
  islandId: IslandId;
  calm: boolean;
  /** Low tier: everything that stands still for good is one mesh (V3 1.4 draw budget). */
  low: boolean;
  /** What the friend walks round: the village adds its own. */
  ground: Ground & { obstacles: Obstacle[] };
  emit(at: Vector3, n: number): void;
  /** A new model went on the island (shadows, mirror). */
  placed(o: Object3D): void;
  /** Where the friend with a favour stands now (null: all five are done). */
  onAsker(at: Place | null): void;
  /** A favour's thing just popped up here. */
  onBuilt(at: { x: number; z: number }): void;
}

export interface VillageState {
  /** How many of the island's ten decorations are open. */
  decor: number;
  /** Favours thanked for (0–5), and whether the current one waits for its thanks. */
  favors: number;
  ready: boolean;
}

export interface Village {
  set(s: VillageState): void;
  update(dt: number, t: number, hero: { x: number; z: number } | null): void;
  /** Over the head of the friend with a favour (world), or null. */
  asker(out: Vector3): Vector3 | null;
  /** The child's friend put a foot down here, on its way that way. */
  step(at: { x: number; y: number; z: number }, way: number): void;
  /** The child's friend came down from a jump here, so hard (0–1): friends near by jump along, things bounce. */
  jolt(x: number, z: number, hard: number): void;
  /** Everyone dances for a while (the fifth favour). */
  party(): void;
  dispose(): void;
}

/** A thing that stands there: it pops up when it is new and bounces when someone comes by. */
interface Stand {
  model: Decor;
  x: number;
  z: number;
  r: number;
  bounce: Spring;
  near: boolean;
}

const PARTY_TIME = 9;

/** A little lamp on a stalk. */
function lampGeometry() {
  const parts = [
    ball(0.1, 14).clone().translate(0, 0.42, 0),
    capsule(0.022, 0.32).clone().translate(0, 0.17, 0),
    ball(0.05, 10).clone().translate(0, 0.03, 0),
  ];
  const out = mergeGeometries(parts) ?? ball(0.1, 14).clone();
  for (const g of parts) if (g !== out) g.dispose();
  return out;
}

/** Only the biggest part of a thing throws a shadow: the little ones would each be drawn once more. */
function oneShadow(g: Group) {
  let big: Mesh | null = null;
  let most = 0;
  g.traverse((c) => {
    if (!(c instanceof Mesh)) return;
    c.castShadow = false;
    c.geometry.computeBoundingSphere();
    const r = (c.geometry.boundingSphere?.radius ?? 0) * c.scale.x;
    if (r > most) {
      most = r;
      big = c;
    }
  });
  if (big) (big as Mesh).castShadow = true;
}

export function createVillage(o: VillageOptions): Village {
  const group = new Group();
  group.name = 'village';
  o.root.add(group);
  const lump = new Group();
  group.add(lump);
  const stands: Stand[] = [];
  const decor = new Set<DecorId>();
  const guests: { guest: Guest; near: boolean }[] = [];
  const favors = FAVORS[o.islandId];
  /** null until the first `set`: what is there from before does not pop up. */
  let shown: VillageState | null = null;
  let builtFavors = 0;
  let dance = 0;
  let garland: InstancedMesh | null = null;
  const at = new Vector3();
  const feet = createFootfall({ root: group, islandId: o.islandId });

  const spot = (deg: number, r: number) => {
    const a = (deg * Math.PI) / 180;
    return { x: Math.cos(a) * r, z: Math.sin(a) * r };
  };
  const scale = THING_SCALE[o.islandId];
  const stand = (
    model: Decor,
    deg: number,
    dist: number,
    room: number,
    solid: number | undefined,
    fresh: boolean,
  ) => {
    const { x, z } = spot(deg, dist);
    const r = room * scale;
    const g = model.group;
    g.scale.setScalar(scale);
    g.position.set(x, 0.25, z);
    // the front looks out to the sea, where the view comes from
    g.rotation.y = Math.atan2(x, z);
    oneShadow(g);
    (o.low ? lump : group).add(g);
    if (!o.low) o.placed(g);
    const place = thingRoom(o.islandId, solid === undefined ? [deg, dist, room] : [deg, dist, room, solid]);
    if (place) o.ground.obstacles.push(place);
    if (o.low) {
      model.update?.(0.8);
      markStatic(g);
      if (fresh) o.emit(at.set(x, 1.3, z), 40);
      return;
    }
    const s: Stand = { model, x, z, r, bounce: new Spring(0, 150, 9), near: false };
    stands.push(s);
    if (fresh) {
      s.bounce.value = -0.75;
      o.emit(at.set(x, 1.3, z), 40);
    }
  };

  /** The marked place where the favour's thing will stand. */
  const plot = new Mesh(ring(0.5, 0.035), toyMaterial('#fff4e4', { finish: 'matte' }));
  plot.rotation.x = Math.PI / 2;
  plot.visible = false;
  group.add(plot);

  /** Friend `k` of the island comes and stands beside the place of its thing. */
  const arrive = (k: number, fresh: boolean) => {
    const f = favors[k];
    const entry = f && DEX.find((e) => e.stage === f.stage && e.k === f.guest);
    if (!f || !entry || guests[k]) return;
    const beside = askerRoom(o.islandId, f.id, o.ground.obstacles, o.ground.edge);
    const guest = createGuest(entry);
    guest.group.position.set(beside.x, 0.25, beside.z);
    guest.face(beside.x * 3, beside.z * 3);
    group.add(guest.group);
    o.placed(guest.group);
    o.ground.obstacles.push(beside);
    guests[k] = { guest, near: false };
    if (fresh) {
      guest.hop();
      o.emit(at.set(beside.x, 1.2, beside.z), 16);
    }
  };

  /** After the fifth: lights, flowers, stars or pearls all round the lawn's rim (one draw). */
  const hang = () => {
    if (garland) return;
    const n = 44;
    const colors = ['#ff7f9f', '#ffd84d', '#7ed98a', '#5fc3ef', '#b79bf2'];
    garland = new InstancedMesh(lampGeometry(), toyMaterial('#ffffff', { rimStrength: 0.9 }), n);
    const m = new Matrix4();
    const c = new Color();
    const size = new Vector3();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      at.set(Math.cos(a) * 6.5, 0.25, Math.sin(a) * 6.5);
      // no lamp where a friend stands: from outside the island it sat right on its face
      const taken = guests.some(({ guest: { group: g } }) => at.distanceTo(g.position) < 1.3);
      const tall = taken ? 0 : 0.85 + Math.abs(Math.sin(i * 1.1)) * 0.4;
      garland.setMatrixAt(i, m.compose(at, new Quaternion(), size.set(taken ? 0 : 1, tall, taken ? 0 : 1)));
      garland.setColorAt(i, c.set(colors[i % colors.length] as string));
    }
    garland.name = 'garland';
    garland.userData.noMirror = true;
    group.add(garland);
    o.placed(garland);
  };

  return {
    set(s) {
      const first = shown === null;
      const from = (o.islandId - 1) * DECOR_PER_ISLAND;
      for (const id of DECOR.slice(from, from + Math.min(DECOR_PER_ISLAND, s.decor))) {
        if (decor.has(id)) continue;
        decor.add(id);
        if (id === 'rainbow') continue; // the island keeps it turned to the camera itself
        stand(decorModel(id), ...DECOR_SPOT[id], DECOR_SIZE[id], undefined, !first);
      }
      for (; builtFavors < s.favors; builtFavors++) {
        const f = favors[builtFavors];
        if (!f) break;
        arrive(builtFavors, false);
        const [deg, dist, r, solid] = FAVOR_SPOT[f.id];
        stand(bakeDecor(favorThing(f.id)), deg, dist, r, solid, !first);
        guests[builtFavors]?.guest.hop();
        if (!first) o.onBuilt(spot(deg, dist));
      }
      if (o.low && lump.children.length > 2) {
        // the batches made before go in again: one mesh per look, however many things there are
        markStatic(lump);
        mergeStatic(lump, { colors: true, look: ONE_LOOK, wood: true });
        for (const c of [...lump.children]) if (!(c as Mesh).isMesh) c.removeFromParent();
        o.placed(lump);
      }
      if (s.favors >= FAVORS_PER_ISLAND) hang();
      if (first || s.favors !== shown?.favors) {
        arrive(s.favors, !first);
        const f = favors[s.favors];
        const g = guests[s.favors]?.guest.group.position;
        plot.visible = f !== undefined;
        if (f) {
          const p = spot(FAVOR_SPOT[f.id][0], FAVOR_SPOT[f.id][1]);
          plot.position.set(p.x, 0.27, p.z);
        }
        o.onAsker(f && g ? { x: g.x, z: g.z, r: 0.4, reach: 1.5 } : null);
      }
      if (s.ready && !shown?.ready) guests[s.favors]?.guest.hop();
      shown = { ...s };
    },
    step(p, way) {
      if (!o.calm) feet.step(p, way);
    },
    jolt(x, z, hard) {
      if (o.calm) return;
      for (const g of guests) {
        const p = g.guest.group.position;
        if (Math.hypot(p.x - x, p.z - z) < 3) g.guest.hop();
      }
      for (const s of stands) if (Math.hypot(s.x - x, s.z - z) - s.r < 1.4) s.bounce.impulse(3 * hard);
    },
    update(dt, t, hero) {
      feet.update(dt);
      dance = Math.max(0, dance - dt);
      for (const s of stands) {
        if (!o.calm) s.model.update?.(t);
        const d = hero ? Math.hypot(hero.x - s.x, hero.z - s.z) - s.r : 9;
        if (!s.near && d < 0.75) {
          s.near = true;
          if (!o.calm) s.bounce.impulse(2.6);
        } else if (d > 1.1) s.near = false;
        const k = squashScale(s.bounce.update(dt));
        s.model.group.scale.set(k.x * scale, k.y * scale, k.z * scale);
      }
      guests.forEach((g, k) => {
        const p = g.guest.group.position;
        const d = hero ? Math.hypot(hero.x - p.x, hero.z - p.z) : 9;
        if (hero && d < 2.6) g.guest.face(hero.x, hero.z);
        else g.guest.face(p.x * 3, p.z * 3);
        if (!g.near && d < 1.5) {
          g.near = true;
          if (!o.calm) g.guest.hop();
        } else if (d > 2.2) g.near = false;
        g.guest.update(dt, t, dance > 0 ? 2 : k === shown?.favors ? 1 : 0, o.calm);
      });
    },
    asker(out) {
      const g = shown && guests[shown.favors]?.guest;
      if (!g || !favors[shown?.favors ?? 9]) return null;
      return out.copy(g.group.position).setY(0.25 + g.tall + 0.25);
    },
    party() {
      dance = o.calm ? 0 : PARTY_TIME;
      for (const g of guests) o.emit(at.copy(g.guest.group.position).setY(1.4), 24);
    },
    dispose() {
      garland?.geometry.dispose();
      garland?.dispose();
    },
  };
}
