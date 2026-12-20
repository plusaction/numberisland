import { describe, expect, it } from 'vitest';
import type { NumberStep } from '../../src/domain/edu/steps';
import { coinsModule } from '../../src/stages/coins/index';
import { coinKeys, payPlan, TOP_VALUE, trayValue } from '../../src/stages/coins/rules';
import { elevatorModule } from '../../src/stages/elevator/index';
import { BELL_ID, keys as liftKeys, ridePlan, TOP_FLOOR } from '../../src/stages/elevator/rules';
import { kangarooModule } from '../../src/stages/kangaroo/index';
import { hopKeys, hopPlan, LINE_END } from '../../src/stages/kangaroo/rules';
import type { Any } from './stage-noise';

/**
 * V3 0.3 — G3 의미 있는 선택. A stage counts only when its two strategies are different *ways of
 * thinking* that the rules accept, not the same taps in another order: for every puzzle both plans are
 * played through the real rules (no wrong tries), and on a good share of puzzles the two plans press a
 * different set of keys. The strategies are described for people in `docs/STRATEGIES.md`.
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
  a: Strategy;
  b: Strategy;
}

const keyFor = (list: { id: number; step: number }[], step: number) => {
  const k = list.find((x) => x.step === step);
  if (!k) throw new Error(`no key ${step}`);
  return k.id;
};

const CASES: Case[] = [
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
];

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
    if (s.phase === 'play' && s.puzzle) {
      if (planned !== s.core.index) {
        planned = s.core.index;
        queue = st.plan(s);
        plans.push(sig(queue));
      }
      const next = queue.shift();
      if (next) actions = [next];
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
      for (const step of STEPS) {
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
      expect(differ / total).toBeGreaterThanOrEqual(0.25);
      console.info(`[G3:${c.stage}] differ ${differ}/${total}`);
    });
  });
}
