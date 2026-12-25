import { describe, expect, it } from 'vitest';
import { createRng } from '../../src/domain/rng/rng';
import { type Any, MODULES, noise } from './stage-noise';

/**
 * [V3.1 5.2] P6 for all 24 stages: the same start and the same recorded input give the same state, to the last
 * field. The round is played by a child who presses at random half of the time and goes on by the solution.
 */
for (const mod of MODULES)
  describe(`[V3.1 5.2] ${mod.id}: 같은 시작 + 같은 입력 = 같은 결과`, () => {
    it('a recorded round replays to the same state', () => {
      const m = mod as Any;
      for (const [level, step] of [
        ['A3', 2],
        ['A6', undefined],
      ] as const) {
        const seed = `again-${m.id}-${level}`;
        const start = () => m.rules.init(seed, level, step ? { step, term: '2-1' } : {});
        const r = createRng(`child-${seed}`);
        const frames: Any[] = [];
        let s = start();
        while (s.phase !== 'done' && frames.length < 60_000) {
          const input = m.phases[s.phase]?.input && r.chance(0.2);
          const actions = !input
            ? []
            : r.chance(0.5)
              ? (noise[m.id] as Any)(s, r, m)
              : m.solution(s).slice(0, 1);
          const frame = { tick: frames.length + 1, actions };
          frames.push(structuredClone(frame));
          s = m.rules.step(s, frame);
        }
        expect(s.phase).toBe('done');
        let again = start();
        for (const f of frames) again = m.rules.step(again, f);
        expect(again).toEqual(s);
        expect(m.rules.summary(again)).toEqual(m.rules.summary(s));
      }
    });
  });
