/**
 * [G6] 🤝 둘이 동시에 (V3 2.2) — the coop wrapper over a stage's own rules (🫧 비눗방울 first).
 * Two lanes, each at its own level, stepped in the same ticks; nothing one child does touches the other's lane;
 * the round ends only when both are through; a lane is exactly the solo round of its own seed.
 */
import { describe, expect, it } from 'vitest';
import { CURRICULUM } from '../../src/domain/curriculum/curriculum';
import type { LevelId } from '../../src/domain/edu/types';
import { type CoopAction, coopRules, laneOf, laneSeed, teamProgress } from '../../src/domain/stage/coop';
import type { Seat } from '../../src/domain/stage/turns';
import { bubbleModule } from '../../src/stages/bubble/index';
import type { BubbleAction, BubbleState } from '../../src/stages/bubble/rules';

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
});
