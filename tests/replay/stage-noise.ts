/** Shared by phase-table and no-softlock tests: every stage module and a child's random taps for each. */
import type { createRng } from '../../src/domain/rng/rng';
import { beeModule } from '../../src/stages/bee/index';
import { bombModule } from '../../src/stages/bomb/index';
import { bubbleModule } from '../../src/stages/bubble/index';
import { cardModule } from '../../src/stages/cardbattle/index';
import { castleModule } from '../../src/stages/castle/index';
import { coinsModule } from '../../src/stages/coins/index';
import { elevatorModule } from '../../src/stages/elevator/index';
import { escapeModule } from '../../src/stages/escape/index';
import { fishingModule } from '../../src/stages/fishing/index';
import { frogModule } from '../../src/stages/frog/index';
import { fruitModule } from '../../src/stages/fruit/index';
import { kangarooModule } from '../../src/stages/kangaroo/index';
import { octopusModule } from '../../src/stages/octopus/index';
import { parcelModule } from '../../src/stages/parcel/index';
import { pizzaModule } from '../../src/stages/pizza/index';
import { raceModule } from '../../src/stages/race/index';
import { rocketModule } from '../../src/stages/rocket/index';
import { scaleModule } from '../../src/stages/scale/index';
import { shellsModule } from '../../src/stages/shells/index';
import { shoalModule } from '../../src/stages/shoal/index';
import { slimeModule } from '../../src/stages/slime/index';
import { submarineModule } from '../../src/stages/submarine/index';
import { trainModule } from '../../src/stages/train/index';
import { zombieModule } from '../../src/stages/zombie/index';

export type Rand = ReturnType<typeof createRng>;
// biome-ignore lint/suspicious/noExplicitAny: heterogenous stage states
export type Any = any;
export const noise: Record<string, (s: Any, r: Rand, m: Any) => Any[]> = {
  fishing: (_s, r) => [
    r.chance(0.15) ? { t: 'reel' } : r.chance(0.2) ? { t: 'undo' } : { t: 'tap', id: r.int(0, 8) },
  ],
  bomb: (_s, r) => [r.chance(0.2) ? { t: 'undo' } : { t: 'cut', id: r.int(0, 5) }],
  slime: (_s, r) => [r.chance(0.2) ? { t: 'undo' } : { t: 'merge', from: r.int(0, 5), to: r.int(0, 5) }],
  escape: (_s, r) => [r.chance(0.5) ? { t: 'tap', id: r.int(0, 4) } : { t: 'pick', id: 100 + r.int(0, 2) }],
  cardbattle: (_s, r) => [
    { t: 'card', id: r.int(0, 2) },
    { t: 'op', op: r.chance(0.5) ? '+' : '-' },
    ...(r.chance(0.5) ? [{ t: 'play' }] : []),
  ],
  pizza: (_s, r) => [
    r.chance(0.5) ? { t: 'add' } : r.chance(0.3) ? { t: 'packed' } : { t: 'pick', id: 100 + r.int(0, 2) },
  ],
  race: (s, r, m) => {
    const c = m.hud(s).cross?.choices ?? [];
    if (r.chance(0.15)) return [{ t: 'mode', mode: r.chance(0.5) ? 'shield' : 'dash' }];
    return c.length ? [{ t: 'pick', value: c[r.int(0, c.length - 1)].value }] : [];
  },
  frog: (_s, r) => (r.chance(0.1) ? [{ t: 'hint' }] : [{ t: 'jump', id: r.int(0, 3) }]),
  scale: (_s, r) => (r.chance(0.1) ? [{ t: 'hint' }] : [{ t: 'put', id: r.int(0, 3) }]),
  fruit: (_s, r) => (r.chance(0.3) ? [{ t: 'pack' }] : [{ t: 'pick', id: r.int(0, 3) }]),
  bubble: (_s, r) =>
    r.chance(0.1) ? [{ t: 'hint' }] : r.chance(0.05) ? [{ t: 'retry' }] : [{ t: 'pick', id: r.int(0, 2) }],
  train: (_s, r) => (r.chance(0.1) ? [{ t: 'hint' }] : [{ t: 'hook', id: r.int(0, 2) }]),
  rocket: (_s, r) => (r.chance(0.1) ? [{ t: 'hint' }] : [{ t: 'card', id: r.int(0, 2) }]),
  castle: (_s, r) =>
    r.chance(0.15) ? [{ t: 'check' }] : r.chance(0.05) ? [{ t: 'hint' }] : [{ t: 'block', id: r.int(0, 3) }],
  bee: (_s, r) =>
    r.chance(0.1) ? [{ t: 'hint' }] : r.chance(0.1) ? [{ t: 'undo' }] : [{ t: 'tap', id: r.int(0, 5) }],
  // a child mashing the lift keys: a ▲/▼ key now and then the bell (ids 300.. and 399)
  elevator: (_s, r) =>
    r.chance(0.15)
      ? [{ t: 'press', id: 399 }]
      : r.chance(0.05)
        ? [{ t: 'hint' }]
        : [{ t: 'press', id: 300 + r.int(0, 7) }],
  // coin keys 500.. and paying now and then
  coins: (_s, r) =>
    r.chance(0.15)
      ? [{ t: 'pay' }]
      : r.chance(0.05)
        ? [{ t: 'hint' }]
        : [{ t: 'coin', id: 500 + r.int(0, 7) }],
  // hop keys 700.. and "여기!" now and then
  kangaroo: (_s, r) =>
    r.chance(0.15)
      ? [{ t: 'stop' }]
      : r.chance(0.05)
        ? [{ t: 'hint' }]
        : [{ t: 'hop', id: 700 + r.int(0, 7) }],
  // digit parcels, a box or a circle now and then, and "배달!"
  parcel: (_s, r) =>
    r.chance(0.12)
      ? [{ t: 'send' }]
      : r.chance(0.1)
        ? [{ t: 'box', i: r.int(0, 2) }]
        : r.chance(0.08)
          ? [{ t: 'mark', i: r.int(1, 2) }]
          : [{ t: 'digit', d: r.int(0, 9) }],
  // baskets 0-2 (the third is not ready in a take-away), plates 20.., putting the pair back
  octopus: (_s, r) =>
    r.chance(0.08)
      ? [{ t: 'undo' }]
      : r.chance(0.05)
        ? [{ t: 'hint' }]
        : [r.chance(0.5) ? { t: 'basket', id: r.int(0, 2) } : { t: 'plate', id: 20 + r.int(0, 2) }],
  // half the time a step towards the answer, else any lamp or key — and the light now and then, often too early
  submarine: (s, r, m) =>
    r.chance(0.05)
      ? [{ t: 'hint' }]
      : r.chance(0.2)
        ? [{ t: 'lamp', id: r.int(0, 2) }]
        : r.chance(0.15)
          ? [{ t: 'press', id: 399 }]
          : r.chance(0.6)
            ? m.solution(s).slice(0, 1)
            : [{ t: 'press', id: 300 + r.int(0, 3) }],
  shoal: (_s, r) => (r.chance(0.06) ? [{ t: 'hint' }] : [{ t: 'gate', id: r.int(0, 2) }]),
  shells: (_s, r) =>
    r.chance(0.08) ? [{ t: 'undo' }] : r.chance(0.05) ? [{ t: 'hint' }] : [{ t: 'pearl', id: r.int(0, 3) }],
  zombie: (_s, r) => [
    r.chance(0.25) ? { t: 'aim', who: r.chance(0.5) ? 1 : 0 } : { t: 'card', id: r.int(0, 3) },
  ],
};

export const MODULES = [
  fishingModule,
  bombModule,
  slimeModule,
  escapeModule,
  cardModule,
  pizzaModule,
  raceModule,
  zombieModule,
  frogModule,
  scaleModule,
  fruitModule,
  bubbleModule,
  trainModule,
  beeModule,
  castleModule,
  rocketModule,
  elevatorModule,
  coinsModule,
  kangarooModule,
  parcelModule,
  octopusModule,
  shellsModule,
  shoalModule,
  submarineModule,
] as const;
