/**
 * [G6] 🤝 둘이 동시에 (V3 2.2) — the coop wrapper over a stage's own rules (🫧 비눗방울 first).
 * Two lanes, each at its own level, stepped in the same ticks; nothing one child does touches the other's lane;
 * the round ends only when both are through; a lane is exactly the solo round of its own seed.
 */
import { describe, expect, it } from 'vitest';
import { CURRICULUM } from '../../src/domain/curriculum/curriculum';
import type { LevelId } from '../../src/domain/edu/types';
import {
  type CoopAction,
  coopRules,
  coopTally,
  laneOf,
  laneSeed,
  teamProgress,
} from '../../src/domain/stage/coop';
import type { Seat } from '../../src/domain/stage/turns';
import { bubbleModule } from '../../src/stages/bubble/index';
import type { BubbleAction, BubbleState } from '../../src/stages/bubble/rules';
import { pizzaModule } from '../../src/stages/pizza/index';
import type { PizzaAction, PizzaState } from '../../src/stages/pizza/rules';
import { trainModule } from '../../src/stages/train/index';
import type { TrainAction, TrainState } from '../../src/stages/train/rules';

const coop = coopRules(bubbleModule.rules);
const solve = (s: BubbleState) => (bubbleModule.phases[s.phase]?.input ? bubbleModule.solution(s) : []);
const first = CURRICULUM[0]?.id as LevelId;
const last = CURRICULUM[CURRICULUM.length - 1]?.id as LevelId;

/** Play until done (or the tick cap), with the seats given acting by the solution every tick they may. */
function play(seed: string, levels: [LevelId, LevelId], seats: readonly Seat[], cap = 20_000) {
  let s = coop.init(seed, levels);
  let tick = 0;
  while (!coop.isDone(s) && tick < cap) {
    const actions: CoopAction<BubbleAction>[] = [];
    for (const seat of seats) for (const a of solve(laneOf(s, seat))) actions.push({ seat, a });
    s = coop.step(s, { tick: ++tick, actions });
  }
  return { s, tick };
}

describe('[G6] 🤝 둘이 동시에 — 공용 래퍼 (비눗방울)', () => {
  it('both children solving at once finish together, no wrong answers, replay is identical', () => {
    for (let seed = 0; seed < 12; seed++) {
      const a = play(`coop-${seed}`, [first, last], [1, 2]);
      const b = play(`coop-${seed}`, [first, last], [1, 2]);
      expect(coop.isDone(a.s)).toBe(true);
      expect(JSON.stringify(a.s)).toBe(JSON.stringify(b.s));
      const [r1, r2] = coop.summaries(a.s);
      expect(r1.wrong + r2.wrong).toBe(0);
      expect(teamProgress([r1, r2])).toEqual({
        filled: r1.puzzles + r2.puzzles,
        of: r1.puzzles + r2.puzzles,
      });
    }
  });

  it('each lane is its own solo round: own seed, own level, own numbers', () => {
    const { s } = play('coop-own', [first, last], [1, 2]);
    for (const seat of [1, 2] as const) {
      let solo = bubbleModule.rules.init(laneSeed('coop-own', seat), seat === 1 ? first : last);
      let tick = 0;
      while (!bubbleModule.rules.isDone(solo) && tick < 20_000)
        solo = bubbleModule.rules.step(solo, { tick: ++tick, actions: solve(solo) });
      expect(coop.summaries(s)[seat - 1]).toEqual(bubbleModule.rules.summary(solo));
    }
    const [r1, r2] = coop.summaries(s);
    // different questions for the two children
    expect(r1.answers.map((x) => x.questionId)).not.toEqual(r2.answers.map((x) => x.questionId));
  });

  it('no racing: the faster child waits, the round only ends when both are through, with no clock', () => {
    // only P1 plays for a long time: lane 1 finishes, lane 2 is still on its first puzzle, the round goes on
    const onlyP1 = play('coop-wait', [first, first], [1], 6_000);
    expect(coop.laneDone(onlyP1.s, 1)).toBe(true);
    expect(coop.laneDone(onlyP1.s, 2)).toBe(false);
    expect(coop.isDone(onlyP1.s)).toBe(false);
    const lane2 = laneOf(onlyP1.s, 2);
    expect(lane2.phase).toBe('play');
    expect(lane2.core.index).toBe(0);
    // then P2 plays at their own pace and the team finishes
    let s = onlyP1.s;
    let tick = onlyP1.tick;
    while (!coop.isDone(s) && tick < 30_000) {
      const actions = solve(laneOf(s, 2)).map((a) => ({ seat: 2 as const, a }));
      s = coop.step(s, { tick: ++tick, actions });
    }
    expect(coop.isDone(s)).toBe(true);
  });

  it("one child's wrong tap never touches the other's lane", () => {
    let s = coop.init('coop-wrong', [first, first]);
    const before = JSON.stringify(laneOf(s, 1));
    const right = solve(laneOf(s, 2))[0];
    expect(right).toBeDefined();
    const wrongId = ((right as { id: number }).id + 1) % 3;
    s = coop.step(s, { tick: 1, actions: [{ seat: 2, a: { t: 'pick', id: wrongId } }] });
    expect(laneOf(s, 2).phase).toBe('wobble');
    expect(laneOf(s, 2).core.wrong).toBe(1);
    // lane 1 only ticked
    const l1 = laneOf(s, 1);
    expect({ ...l1, core: { ...l1.core, tick: 0 } }).toEqual({
      ...JSON.parse(before),
      core: { ...JSON.parse(before).core, tick: 0 },
    });
  });

  it('each child at their own number step: P1 ① and P2 ③ get their own kind of numbers (G6)', () => {
    const s = coop.init('coop-steps', [last, last], [{ step: 1 }, { step: 3 }]);
    const big = (st: BubbleState) => Math.max(...(st.puzzle?.sides ?? []).flatMap((x) => [x.a, x.b ?? 0]));
    let p1 = 0;
    let p2 = 0;
    let st = s;
    for (let tick = 1; tick < 4000 && !coop.isDone(st); tick++) {
      p1 = Math.max(p1, big(laneOf(st, 1)));
      p2 = Math.max(p2, big(laneOf(st, 2)));
      const actions: CoopAction<BubbleAction>[] = [];
      for (const seat of [1, 2] as const) for (const a of solve(laneOf(st, seat))) actions.push({ seat, a });
      st = coop.step(st, { tick, actions });
    }
    // step ①: one-digit sums (at most 18); step ③: two-digit with two-digit
    expect(p1).toBeLessThanOrEqual(18);
    expect(p2).toBeGreaterThan(18);
  });

  it("result lines are each child's own: solved and first-try counts, never a sum or a winner", () => {
    let s = coop.init('coop-tally', [first, first]);
    // P2 misses the first puzzle once, then both solve everything
    const right = solve(laneOf(s, 2))[0] as { id: number };
    s = coop.step(s, { tick: 1, actions: [{ seat: 2, a: { t: 'pick', id: (right.id + 1) % 3 } }] });
    let tick = 1;
    while (!coop.isDone(s) && tick < 30_000) {
      const actions: CoopAction<BubbleAction>[] = [];
      for (const seat of [1, 2] as const) for (const a of solve(laneOf(s, seat))) actions.push({ seat, a });
      s = coop.step(s, { tick: ++tick, actions });
    }
    const [r1, r2] = coop.summaries(s);
    const t = coopTally([r1, r2]);
    expect(t[1]).toEqual({ solved: r1.correct, clean: r1.correct });
    expect(t[2].solved).toBe(r2.correct);
    expect(t[2].clean).toBe(r2.correct - 1);
    expect(Object.keys(t)).toEqual(['1', '2']);
  });
});

describe('[G6] 🤝 둘이 동시에 — 🍕 피자: 1P 굽기(덧셈), 2P 담기(뺄셈) 역할 나눔', () => {
  const pz = coopRules(pizzaModule.rules);
  const act = (s: PizzaState) => (pizzaModule.phases[s.phase]?.input ? pizzaModule.solution(s) : []);
  it('each lane keeps its own role all round, both finish, replay is identical', () => {
    for (let seed = 0; seed < 8; seed++) {
      const run = () => {
        let s = pz.init(`pz-${seed}`, [first, last], [{ lane: 1 }, { lane: 2, step: 3 }]);
        const roles: [Set<string>, Set<string>] = [new Set(), new Set()];
        for (let tick = 1; tick < 40_000 && !pz.isDone(s); tick++) {
          const actions: CoopAction<PizzaAction>[] = [];
          for (const seat of [1, 2] as const) {
            const lane = laneOf(s, seat);
            if (lane.order) (seat === 1 ? roles[0] : roles[1]).add(lane.order.role);
            for (const a of act(lane)) actions.push({ seat, a });
          }
          s = pz.step(s, { tick, actions });
        }
        return { s, roles };
      };
      const a = run();
      const b = run();
      expect(pz.isDone(a.s)).toBe(true);
      expect([...a.roles[0]]).toEqual(['bake']);
      expect([...a.roles[1]]).toEqual(['pack']);
      expect(JSON.stringify(a.s)).toBe(JSON.stringify(b.s));
      const [r1, r2] = pz.summaries(a.s);
      expect(r1.wrong + r2.wrong).toBe(0);
    }
  });

  it('a solo round still swaps roles every order (no lane, no fixed role)', () => {
    const s = pizzaModule.rules.init('pz-solo', first);
    expect(s.fixedRole).toBeUndefined();
    expect(s.order?.role).toBe('bake');
  });
});

describe('[G6] 🤝 둘이 동시에 — 🚂 기차: 1P 올라가는 기차(덧셈), 2P 내려가는 기차(뺄셈)', () => {
  const tr = coopRules(trainModule.rules);
  const act = (s: TrainState) => (trainModule.phases[s.phase]?.input ? trainModule.solution(s) : []);
  it('each lane keeps its own direction all round, both finish, replay is identical', () => {
    for (let seed = 0; seed < 8; seed++) {
      const run = () => {
        let s = tr.init(`tr-${seed}`, [first, last], [{ lane: 1 }, { lane: 2, step: 2 }]);
        const up: [Set<boolean>, Set<boolean>] = [new Set(), new Set()];
        for (let tick = 1; tick < 40_000 && !tr.isDone(s); tick++) {
          const actions: CoopAction<TrainAction>[] = [];
          for (const seat of [1, 2] as const) {
            const lane = laneOf(s, seat);
            if (lane.puzzle) (seat === 1 ? up[0] : up[1]).add(lane.puzzle.jump > 0);
            for (const a of act(lane)) actions.push({ seat, a });
          }
          s = tr.step(s, { tick, actions });
        }
        return { s, up };
      };
      const a = run();
      const b = run();
      expect(tr.isDone(a.s)).toBe(true);
      expect([...a.up[0]]).toEqual([true]);
      expect([...a.up[1]]).toEqual([false]);
      expect(JSON.stringify(a.s)).toBe(JSON.stringify(b.s));
      const [r1, r2] = tr.summaries(a.s);
      expect(r1.wrong + r2.wrong).toBe(0);
    }
  });

  it('a solo round has no lane and still mixes both ways', () => {
    expect(trainModule.rules.init('tr-solo', last).lane).toBeUndefined();
  });
});
