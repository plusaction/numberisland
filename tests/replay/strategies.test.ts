import { describe, expect, it } from 'vitest';
import type { NumberStep } from '../../src/domain/edu/steps';
import { STAGE_STEP_CAP } from '../../src/domain/stage/types';
import { askedFirst } from '../../src/stages/_shared/ways';
import { beeModule } from '../../src/stages/bee/index';
import { solveBee } from '../../src/stages/bee/rules';
import { bombModule } from '../../src/stages/bomb/index';
import { solveBomb } from '../../src/stages/bomb/rules';
import { castleModule } from '../../src/stages/castle/index';
import { ADD_ONE, ADD_TEN, solveCastle, TAKE_ONE, TAKE_TEN } from '../../src/stages/castle/rules';
import { coinsModule } from '../../src/stages/coins/index';
import { coinKeys, payPlan, TOP_VALUE, trayValue } from '../../src/stages/coins/rules';
import { elevatorModule } from '../../src/stages/elevator/index';
import { BELL_ID, keys as liftKeys, ridePlan, TOP_FLOOR } from '../../src/stages/elevator/rules';
import { fishingModule } from '../../src/stages/fishing/index';
import { solveFishing } from '../../src/stages/fishing/rules';
import { frogModule } from '../../src/stages/frog/index';
import { solveFrogTwo } from '../../src/stages/frog/rules';
import { kangarooModule } from '../../src/stages/kangaroo/index';
import { hopKeys, hopPlan, LINE_END } from '../../src/stages/kangaroo/rules';
import { octopusModule } from '../../src/stages/octopus/index';
import { octopusPlan } from '../../src/stages/octopus/rules';
import { parcelModule } from '../../src/stages/parcel/index';
import { deliverPlan } from '../../src/stages/parcel/rules';
import { pizzaModule } from '../../src/stages/pizza/index';
import { COUNT_MAX, countable, solvePizza } from '../../src/stages/pizza/rules';
import { rocketModule } from '../../src/stages/rocket/index';
import { solveRocketTwo } from '../../src/stages/rocket/rules';
import { scaleModule } from '../../src/stages/scale/index';
import { solveScale, solveScaleTwo } from '../../src/stages/scale/rules';
import { shoalModule } from '../../src/stages/shoal/index';
import { solveShoal } from '../../src/stages/shoal/rules';
import { slimeModule } from '../../src/stages/slime/index';
import { submarineModule } from '../../src/stages/submarine/index';
import { subPlan } from '../../src/stages/submarine/rules';
import { trainModule } from '../../src/stages/train/index';
import { solveTrain } from '../../src/stages/train/rules';
import type { Any } from './stage-noise';

/**
 * V3 0.3 — G3 의미 있는 선택. A stage counts only when its two strategies are different *ways of
 * thinking* that the rules accept, not the same taps in another order: for every puzzle both plans are
 * played through the real rules (no wrong tries), and on at least 15 % of puzzles the two plans press a
 * different set of keys. The strategies are described for people in `docs/STRATEGIES.md`.
 *
 * 🐝 bee, 💣 bomb, 🟢 slime and ⚖️ scale joined in V3.1 Phase 3: their puzzles now hold a second right answer on
 * purpose (before: 0–13 % of puzzles).
 * 🐸 frog, 🚀 rocket (one jump in two, by way of ten), 🚂 train (7 + 5 beside 12) and 🐠 shoal (5 + 8 for 8 + 5)
 * joined in v4.0. 🫧 bubble keeps one answer on purpose: which side is more is what it teaches.
 * 🐚 shells is left out as well: which take-away comes first is only an order.
 * 🏁 race's turbo choice was dominated and is even now: `race-turbo.test.ts` measures it (V7).
 */

/** Steps on keys of sizes (biggest first) from `value` to `target`, inside lo..hi. */
function placePlan(value: number, target: number, sizes: readonly number[], round: boolean, hi: number) {
  const out: number[] = [];
  let v = value;
  sizes.forEach((size, i) => {
    const diff = target - v;
    if (diff === 0) return;
    const dir = Math.sign(diff);
    const last = i === sizes.length - 1;
    let n = last || !round ? Math.trunc(Math.abs(diff) / size) : Math.round(Math.abs(diff) / size);
    while (n > 0 && (v + dir * n * size < 0 || v + dir * n * size > hi)) n--;
    for (let k = 0; k < n; k++) out.push(dir * size);
    v += dir * n * size;
  });
  return out;
}

interface Strategy {
  name: string;
  plan(s: Any): Any[];
}
interface Case {
  stage: string;
  mod: Any;
  /** The child may act on a puzzle now (default: in an input phase with a puzzle on screen). */
  ready?(s: Any): boolean;
  /** Between planned puzzles the child still has to act (reel the line in): the stage's own solution. */
  fill?: boolean;
  a: Strategy;
  b: Strategy;
}

/** Of all right answers, the one with the biggest (or smallest) number in it — ties keep the first. */
function pickBy<T>(sets: T[][], value: (x: T) => number, biggest: boolean): T[] {
  let best: T[] = sets[0] ?? [];
  let bestV = biggest ? -Infinity : Infinity;
  for (const set of sets)
    for (const x of set) {
      const v = value(x);
      if (biggest ? v > bestV : v < bestV) {
        bestV = v;
        best = set;
      }
    }
  return best;
}

const keyFor = (list: { id: number; step: number }[], step: number) => {
  const k = list.find((x) => x.step === step);
  if (!k) throw new Error(`no key ${step}`);
  return k.id;
};

/** The lamp with the smallest `cost`, then the keys from there and the light. */
const dive = (s: Any, cost: (lamp: number) => number): Any[] => {
  const lamps = s.puzzle.lamps as number[];
  const id = lamps.reduce((best, l, i) => (cost(l) < cost(lamps[best] as number) ? i : best), 0);
  return [{ t: 'lamp', id }, ...subPlan({ ...s, phase: 'play', depth: lamps[id] as number })];
};

const CASES: Case[] = [
  {
    stage: 'fishing',
    mod: fishingModule,
    ready: (s) => s.phase === 'play' && !!s.puzzle && s.bonus === 0,
    fill: true,
    a: {
      name: '큰 물고기 먼저(목표 − 큰 수)',
      plan: (s) => {
        const v = (id: number) => s.puzzle.fish.find((f: Any) => f.id === id)?.value ?? 0;
        return pickBy(solveFishing(s.puzzle), v, true).map((id) => ({ t: 'tap', id }));
      },
    },
    b: {
      name: '작은 물고기부터 이어 세기',
      plan: (s) => {
        const v = (id: number) => s.puzzle.fish.find((f: Any) => f.id === id)?.value ?? 0;
        return pickBy(solveFishing(s.puzzle), v, false).map((id) => ({ t: 'tap', id }));
      },
    },
  },
  {
    stage: 'kangaroo',
    mod: kangarooModule,
    a: { name: '10 먼저 만들기', plan: (s) => hopPlan(s.puzzle, s.spot) },
    b: {
      name: '가까운 몇십·몇백으로 넘게 뛰고 돌아오기',
      plan: (s) => [
        ...placePlan(s.spot, s.puzzle.target, s.puzzle.sizes, true, LINE_END).map((st) => ({
          t: 'hop',
          id: keyFor(hopKeys(s.puzzle), st),
        })),
        { t: 'stop' },
      ],
    },
  },
  {
    stage: 'elevator',
    mod: elevatorModule,
    a: {
      name: '자리마다 차례로',
      plan: (s) => ridePlan(s.puzzle, s.floor).map((id) => ({ t: 'press', id })),
    },
    b: {
      name: '가까운 몇십·몇백으로 넘겼다 돌아오기',
      plan: (s) => [
        ...placePlan(s.floor, s.puzzle.target, s.puzzle.places, true, TOP_FLOOR).map((st) => ({
          t: 'press',
          id: keyFor(liftKeys(s.puzzle), st),
        })),
        { t: 'press', id: BELL_ID },
      ],
    },
  },
  {
    stage: 'coins',
    mod: coinsModule,
    a: { name: '자리마다 딱 맞게', plan: (s) => payPlan(s.puzzle, s.tray) },
    b: {
      name: '큰 동전으로 넉넉히 내고 작은 동전 빼기',
      plan: (s) => {
        const ks = coinKeys(s.puzzle);
        return [
          ...placePlan(trayValue(s.puzzle, s.tray), s.puzzle.target, s.puzzle.coins, true, TOP_VALUE).map(
            (st) => {
              const k = ks.find((x) => x.coin === Math.abs(st) && x.dir === Math.sign(st));
              if (!k) throw new Error(`no coin ${st}`);
              return { t: 'coin', id: k.id };
            },
          ),
          { t: 'pay' },
        ];
      },
    },
  },
  {
    stage: 'castle',
    mod: castleModule,
    a: { name: '자리마다 맞추기', plan: (s) => solveCastle(s) },
    b: {
      name: '10 막대를 하나 더 얹고 낱개 빼기',
      plan: (s) => {
        const ids: Record<string, number> = { '10': ADD_TEN, '-10': TAKE_TEN, '1': ADD_ONE, '-1': TAKE_ONE };
        return [
          ...placePlan(s.tens * 10 + s.ones, s.puzzle.target, [10, 1], true, 99).map((st) => ({
            t: 'block',
            id: ids[String(st)],
          })),
          { t: 'check' },
        ];
      },
    },
  },
  {
    stage: 'pizza',
    mod: pizzaModule,
    ready: (s) => s.phase === 'play' && !!s.order,
    a: { name: '수를 생각해서 피자 키 고르기', plan: (s) => solvePizza(s) },
    b: {
      name: '한 조각씩 톡톡 세어 담기(셀 수 있는 주문)',
      plan: (s) =>
        countable(s.order) && s.order.answer <= COUNT_MAX
          ? [...Array.from({ length: s.order.answer }, () => ({ t: 'add' })), { t: 'packed' }]
          : solvePizza(s),
    },
  },
  {
    stage: 'parcel',
    mod: parcelModule,
    a: { name: '올림·내림을 동그라미에 표시하며', plan: (s) => deliverPlan(s.puzzle, s) },
    b: {
      name: '표시 없이 머릿속으로 기억하며',
      plan: (s) => deliverPlan(s.puzzle, s).filter((a: Any) => a.t !== 'mark'),
    },
  },
  {
    stage: 'octopus',
    mod: octopusModule,
    // the choice is which two go first; the little sums after it are answered the same way
    ready: (s) => s.phase === 'pick' && !!s.puzzle,
    fill: true,
    a: { name: '10이 되는 짝을 먼저', plan: (s) => octopusPlan(s) },
    b: { name: '앞에서부터 차례로', plan: (s) => octopusPlan(s, [0, 1]) },
  },
  {
    stage: 'submarine',
    mod: submarineModule,
    ready: (s) => s.phase === 'pick' || s.phase === 'play',
    a: { name: '어림해서 가장 가까운 등불부터', plan: (s) => dive(s, (l) => Math.abs(l - s.puzzle.answer)) },
    b: { name: '늘 맨 위 등불에서 10씩, 1씩', plan: (s) => dive(s, (l) => l) },
  },
];

/** Of all right sets, the asked numbers' own, or (when there is one) another. */
const setOf = (s: Any, sets: number[][], items: { id: number; value: number }[], own: boolean): number[] => {
  const sorted = askedFirst(sets, (id) => items.find((x) => x.id === id)?.value, s.core.asked?.question);
  return (own ? sorted[0] : sorted[sorted.length - 1]) ?? [];
};

/** Two slimes that make the target, by the asked parts or by others; the stage's own solution when two are not enough. */
const slimePairs = (s: Any): { from: number; to: number }[] =>
  s.puzzle.slimes.flatMap((to: Any) =>
    to.minus
      ? []
      : s.puzzle.slimes
          .filter(
            (from: Any) =>
              from.id !== to.id &&
              (from.minus || from.id > to.id) &&
              to.value + (from.minus ? -from.value : from.value) === s.puzzle.target,
          )
          .map((from: Any) => ({ from: from.id, to: to.id })),
  );

CASES.push(
  {
    stage: 'bee',
    mod: beeModule,
    a: {
      name: '한 꽃을 정하고 모자란 만큼 찾기',
      plan: (s) => setOf(s, solveBee(s.puzzle), s.puzzle.flowers, true).map((id) => ({ t: 'tap', id })),
    },
    b: {
      name: '한쪽을 줄이고 한쪽을 늘린 다른 짝 찾기(8 + 5 = 7 + 6)',
      plan: (s) => setOf(s, solveBee(s.puzzle), s.puzzle.flowers, false).map((id) => ({ t: 'tap', id })),
    },
  },
  {
    stage: 'bomb',
    mod: bombModule,
    a: {
      name: '한 선을 정하고 모자란 만큼 찾기',
      plan: (s) => setOf(s, solveBomb(s.puzzle), s.puzzle.wires, true).map((id) => ({ t: 'cut', id })),
    },
    b: {
      name: '같은 수가 되는 다른 짝 찾기(13 − 5 = 14 − 6)',
      plan: (s) => setOf(s, solveBomb(s.puzzle), s.puzzle.wires, false).map((id) => ({ t: 'cut', id })),
    },
  },
  {
    stage: 'slime',
    mod: slimeModule,
    fill: true,
    a: {
      name: '가장 먼저 보이는 짝 합치기',
      plan: (s) =>
        slimePairs(s)
          .slice(0, 1)
          .map((m) => ({ t: 'merge', ...m })),
    },
    b: {
      name: '같은 수가 되는 다른 짝 합치기',
      plan: (s) =>
        slimePairs(s)
          .slice(-1)
          .map((m) => ({ t: 'merge', ...m })),
    },
  },
  {
    stage: 'scale',
    mod: scaleModule,
    a: { name: '모자란 만큼 추 하나로', plan: (s) => scaleModule.solution?.(s) ?? [] },
    b: {
      name: '작은 추 두 개로 갈라서(7 대신 4와 3)',
      plan: (s) => {
        const two = solveScaleTwo(s.puzzle);
        return (two.length > 0 ? two : solveScale(s.puzzle)).map((id) => ({ t: 'put', id }));
      },
    },
  },
);

CASES.push(
  {
    stage: 'frog',
    mod: frogModule,
    fill: true,
    a: { name: '한 번에 뛰기', plan: (s) => frogModule.solution?.(s) ?? [] },
    b: {
      name: '10에 들렀다 가기(8 → 10 → 13)',
      plan: (s) => {
        const two = solveFrogTwo(s.puzzle);
        return two.length ? two.map((id) => ({ t: 'jump', id })) : (frogModule.solution?.(s) ?? []);
      },
    },
  },
  {
    stage: 'rocket',
    mod: rocketModule,
    fill: true,
    a: { name: '한 번에 내려가기', plan: (s) => rocketModule.solution?.(s) ?? [] },
    b: {
      name: '10에 들렀다 내려가기(15 → 10 → 7)',
      plan: (s) => {
        const two = solveRocketTwo(s.puzzle);
        return two.length ? two.map((id) => ({ t: 'card', id })) : (rocketModule.solution?.(s) ?? []);
      },
    },
  },
  {
    stage: 'train',
    mod: trainModule,
    a: { name: '계산한 수의 칸', plan: (s) => trainModule.solution?.(s) ?? [] },
    b: {
      name: '같은 수를 나눠 실은 칸(8 + 4 = 7 + 5)',
      plan: (s) =>
        solveTrain(s.puzzle)
          .slice(-1)
          .map((id) => ({ t: 'hook', id })),
    },
  },
  {
    stage: 'shoal',
    mod: shoalModule,
    ready: (s) => s.phase === 'pick' && !!s.puzzle,
    fill: true,
    a: { name: '이야기 차례대로(8 + 5)', plan: (s) => shoalModule.solution?.(s) ?? [] },
    b: {
      name: '큰 수·편한 수부터 바꾸어(5 + 8)',
      plan: (s) =>
        solveShoal(s)
          .slice(-1)
          .map((id) => ({ t: 'gate', id })),
    },
  },
);

const STEPS: NumberStep[] = [1, 2, 3, 4, 5];
const sig = (acts: Any[]) =>
  acts
    .map((a) => JSON.stringify(a))
    .sort()
    .join('|');

/** Plays a whole round with one strategy; returns the round state and each puzzle's plan. */
function playRound(c: Case, st: Strategy, seed: string, step: NumberStep) {
  let s = c.mod.rules.init(seed, 'A3', { step, term: '2-2' });
  const plans: string[] = [];
  let tick = 0;
  let planned = -1;
  let queue: Any[] = [];
  while (s.phase !== 'done' && tick < 60_000) {
    tick++;
    let actions: Any[] = [];
    if (c.ready ? c.ready(s) : s.phase === 'play' && !!s.puzzle) {
      if (planned !== s.core.index) {
        planned = s.core.index;
        queue = st.plan(s);
        plans.push(sig(queue));
      }
      const next = queue.shift() ?? (c.fill && c.stage === 'slime' ? c.mod.solution(s)[0] : undefined);
      if (next) actions = [next];
    } else if (c.fill && c.mod.phases[s.phase]?.input && planned === s.core.index) {
      const next = c.mod.solution(s)[0];
      if (next && next.t !== 'tap') actions = [next];
    }
    s = c.mod.rules.step(s, { tick, actions });
  }
  return { s, plans };
}

for (const c of CASES) {
  describe(`[G3:${c.stage}] 두 전략 — ${c.a.name} / ${c.b.name}`, () => {
    it('both strategies finish every number step with no wrong try, and really differ', () => {
      let differ = 0;
      let total = 0;
      for (const step of STEPS.filter((n) => n <= STAGE_STEP_CAP[c.stage as keyof typeof STAGE_STEP_CAP])) {
        for (let seed = 0; seed < 6; seed++) {
          const ra = playRound(c, c.a, `g3-${c.stage}-${step}-${seed}`, step);
          const rb = playRound(c, c.b, `g3-${c.stage}-${step}-${seed}`, step);
          for (const r of [ra, rb]) {
            expect(r.s.phase, `${step}/${seed}`).toBe('done');
            expect(r.s.core.wrong, `${step}/${seed}`).toBe(0);
          }
          // same seed → same puzzles (no wrong tries, so the rounds stay in step)
          ra.plans.forEach((p, i) => {
            total++;
            if (p !== rb.plans[i]) differ++;
          });
        }
      }
      expect(differ / total).toBeGreaterThanOrEqual(0.15);
      console.info(`[G3:${c.stage}] differ ${differ}/${total}`);
    });
  });
}
