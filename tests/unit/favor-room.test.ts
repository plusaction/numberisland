/**
 * A favour's thing goes up right where the child stands (v4.0): the friend may never be shut in between it, the
 * next friend and the shore. The real walker on the real ground of the four islands, all twenty favours.
 */
import { Group } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { FAVORS } from '../../src/domain/favors';
import { DECOR, DECOR_PER_ISLAND } from '../../src/domain/meta';
import { createRng } from '../../src/domain/rng/rng';
import { ISLAND_IDS, type IslandId } from '../../src/domain/stage/types';
import type { Action } from '../../src/infra/input/actions';
import type { ActionSnapshot } from '../../src/infra/input/input';
import type { Friend } from '../../src/scenes/island/friend';
import { createHero, type Hero, type Place, type PlaceId } from '../../src/scenes/island/hero';
import { landOf, loadLand } from '../../src/scenes/island/lands';
import { type Ground, type Obstacle, planPath, type Spot, shutIn } from '../../src/scenes/island/paths';
import { askerRoom, DECOR_SIZE, DECOR_SPOT, FAVOR_SPOT, thingRoom } from '../../src/scenes/island/spots';
import { besideFrom, besideSpot } from '../../src/scenes/island/walk';

const DOORS: Record<IslandId, number[]> = {
  1: [200, 230, 280, 315, 350, 50, 95, 140],
  2: [270, 315, 0, 45, 90, 135, 180, 225],
  3: [270, 0, 90, 180],
  4: [270, 0, 90, 180],
};
const BOAT: Record<IslandId, number> = { 1: 117, 2: 247.5, 3: 225, 4: 225 };
const EDGE = 6.9;
const at = (deg: number, r: number) => ({
  x: Math.cos((deg * Math.PI) / 180) * r,
  z: Math.sin((deg * Math.PI) / 180) * r,
});
const held = (...keys: Action[]) =>
  ({ pressed: new Set<Action>(), held: new Set(keys) }) as unknown as ActionSnapshot;

async function bare(i: IslandId): Promise<Obstacle[]> {
  const out: Obstacle[] = [{ x: 0, z: 0, r: 1.15, solid: 0.95 }];
  for (const d of DOORS[i]) out.push({ ...at(d, 4.7), r: 0.88, solid: 0.82 });
  if (i === 1)
    for (const [d, s] of [
      [20, 0.9],
      [-25, 0.75],
      [170, 0.7],
      [255, 0.8],
    ] as const)
      out.push({ ...at(d, 2.6), r: s * 0.72 });
  await loadLand(i);
  const land = landOf(i)?.build({
    portalDegs: DOORS[i],
    boatDeg: BOAT[i],
    low: true,
    calm: true,
    emit: () => {},
  } as never);
  return [...out, ...(land?.obstacles ?? [])];
}

/** The ground with `decor` things out and the first `k` favours done; `ask` = where friend k waits. */
function furnish(i: IslandId, ground: readonly Obstacle[], decor: number, k: number) {
  const all = [...ground];
  const put = (o: Obstacle | null) => o && all.push(o);
  const from = (i - 1) * DECOR_PER_ISLAND;
  for (const id of DECOR.slice(from, from + decor))
    if (id !== 'rainbow') put(thingRoom(i, [...DECOR_SPOT[id], DECOR_SIZE[id]]));
  const arrive = (n: number) => {
    const f = FAVORS[i][n];
    if (!f) return null;
    const room = askerRoom(i, f.id, all, EDGE);
    all.push(room);
    return room;
  };
  const build = (n: number) => {
    const f = FAVORS[i][n];
    if (f) put(thingRoom(i, FAVOR_SPOT[f.id]));
  };
  for (let n = 0; n < k; n++) {
    arrive(n);
    build(n);
  }
  const ask = arrive(k);
  return {
    all,
    ask,
    thank() {
      build(k);
      arrive(k + 1);
    },
  };
}

/** How far the friend walks from one spot to another (99 = no way). */
function wayOf(g: Ground, from: Spot, to: Spot): number {
  let way = 0;
  let last = from;
  const path = planPath(g, from.x, from.z, to.x, to.z);
  for (const p of path) {
    way += Math.hypot(p.x - last.x, p.z - last.z);
    last = p;
  }
  return path.length ? way : 99;
}

function walker(i: IslandId, all: Obstacle[], ask: Obstacle | null): Hero {
  const places = new Map<PlaceId, Place>(
    DOORS[i].map((d) => [`p${d}` as PlaceId, { ...at(d, 4.7), r: 0.82, reach: 2.3 }]),
  );
  if (ask) places.set('favor', { x: ask.x, z: ask.z, r: 0.4, reach: 1.5 });
  const friend = { group: new Group(), gait() {}, lookAt() {} } as unknown as Friend;
  return createHero({
    friend,
    ground: { obstacles: all, edge: EDGE, body: 0 },
    places,
    start: `p${DOORS[i][0]}` as PlaceId,
    calm: true,
    lawn: { r: 6.55, y: 0.25, sand: 0 },
    onPlace() {},
  });
}
const run = (h: Hero, seconds: number, keys: Action[] = []) => {
  for (let t = 0; t < seconds; t += 1 / 60) h.update(1 / 60, t, held(...keys));
};
const ALL: Action[] = ['up', 'down', 'left', 'right'];

describe('[G7] 부탁 물건이 생겨도 갇히지 않음', () => {
  it.each(ISLAND_IDS)(
    'island %i: from every place the card was up, a press takes it to a door',
    async (i) => {
      const ground = await bare(i);
      let hops = 0;
      for (let k = 0; k < 5; k++)
        for (const decor of [0, 3, 6, 10])
          for (let seed = 0; seed < 4; seed++) {
            const rng = createRng(`room-${i}-${k}-${decor}-${seed}`);
            const land = furnish(i, ground, decor, k);
            const h = walker(i, land.all, land.ask);
            h.goTo('favor');
            run(h, 8);
            expect(h.place, `${i}/${k}/${decor}`).toBe('favor');
            const ask = land.ask as Obstacle;
            expect(Math.hypot(h.state.x - ask.x, h.state.z - ask.z), 'really there').toBeLessThan(1.5);
            // shuffle about beside it with the keys: any spot with the card up will do
            for (let n = 0; n < 12; n++) {
              const before = { ...h.state };
              run(h, 0.15, [rng.pick(ALL), rng.pick(ALL)]);
              if (h.place !== 'favor')
                Object.assign(h.state, { x: before.x, z: before.z, speed: 0, path: [] });
            }
            land.thank();
            h.admire(0, 0);
            run(h, 0.05);
            const start = { x: h.state.x, z: h.state.z };
            run(h, 4);
            if (Math.hypot(h.state.x - start.x, h.state.z - start.z) > 0.2) hops++;
            const where = `${i}/${FAVORS[i][k]?.id}/${decor}/${seed} (${start.x.toFixed(2)}, ${start.z.toFixed(2)})`;
            expect(shutIn({ obstacles: land.all, edge: EDGE, body: 0.36 }, h.state.x, h.state.z), where).toBe(
              false,
            );
            const door = `p${DOORS[i][(seed * 3 + k) % DOORS[i].length]}` as PlaceId;
            h.goTo(door);
            run(h, 9);
            expect(h.place, `${where} → ${door}`).toBe(door);
            expect(h.state.path).toHaveLength(0);
            expect(
              h.cutOff().filter((p) => p !== 'favor'),
              where,
            ).toEqual([]);
          }
      console.log(`island ${i}: hopped out ${hops} times of 80`);
    },
  );

  it('no friend with a favour is a walk right round the island away, from any door', async () => {
    for (const i of ISLAND_IDS) {
      const ground = await bare(i);
      for (let k = 0; k < 5; k++)
        for (const decor of [0, 5, 10]) {
          const { all, ask } = furnish(i, ground, decor, k);
          if (!ask) continue;
          const g = { obstacles: all, edge: EDGE, body: 0.36 };
          for (const a of DOORS[i]) {
            const from = besideSpot(g, { ...at(a, 4.7), r: 0.82 });
            const to = besideFrom(g, { x: ask.x, z: ask.z, r: 0.4 }, from);
            const more = wayOf(g, from, to) - Math.hypot(ask.x - from.x, ask.z - from.z);
            expect(more, `${FAVORS[i][k]?.id}/${decor} from ${a}`).toBeLessThan(10.5);
          }
        }
    }
  });

  it('presses all over a full island always end at the door asked for', async () => {
    for (const i of ISLAND_IDS) {
      const land = furnish(i, await bare(i), 10, 5);
      const h = walker(i, land.all, null);
      const rng = createRng(`press-${i}`);
      for (let n = 0; n < 60; n++) {
        const a = rng.float() * Math.PI * 2;
        const r = 1.4 + rng.float() * 5.4;
        h.goToPoint(Math.cos(a) * r, Math.sin(a) * r);
        run(h, 5);
        const from = `(${h.state.x.toFixed(2)}, ${h.state.z.toFixed(2)})`;
        const door = `p${rng.pick(DOORS[i])}` as PlaceId;
        h.goTo(door);
        run(h, 9);
        expect(h.place, `${i} ${from} → ${door}`).toBe(door);
        expect(h.state.path, `${i} ${from} → ${door}`).toHaveLength(0);
      }
      // no thing shuts the way between two doors: nobody walks right round the island to the next one
      const g = { obstacles: land.all, edge: EDGE, body: 0.36 };
      for (const a of DOORS[i])
        for (const b of DOORS[i]) {
          if (a === b) continue;
          const from = besideSpot(g, { ...at(a, 4.7), r: 0.82 });
          const to = besideFrom(g, { ...at(b, 4.7), r: 0.82 }, from);
          expect(wayOf(g, from, to), `${i}: ${a} → ${b}`).toBeLessThan(21);
        }
    }
  });
});
