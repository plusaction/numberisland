import { describe, expect, it } from 'vitest';
import { scaleGoal } from '../../src/stages/scale/index';
import {
  initScale,
  leftValue,
  missing,
  rightValue,
  solveScale,
  solveScaleTwo,
  stepScale,
} from '../../src/stages/scale/rules';

describe('[D64] 시소 저울', () => {
  it('exactly one weight balances, the known weight is a different split, sizes keep the step', () => {
    for (const [term, step, least] of [
      ['1-2', 1, 0.3],
      // two-digit sums of three start in grade 2 (V3.1 curriculum review)
      ['1-2', 2, 0],
      ['1-2', 3, 0],
      ['2-1', 1, 0.2],
      ['2-1', 2, 0.3],
      ['2-1', 3, 0.3],
    ] as const) {
      let both = 0;
      for (let seed = 0; seed < 60; seed++) {
        const s = initScale(`s-${step}-${seed}`, 'A1', { step, term });
        const p = s.puzzle;
        if (!p) throw new Error('no puzzle');
        expect(solveScale(p)).toHaveLength(1);
        expect(p.c).toBeGreaterThan(0);
        expect(missing(p)).toBeGreaterThan(0);
        expect(p.c + missing(p)).toBe(leftValue(p));
        const two = solveScaleTwo(p);
        if (two.length > 0) {
          both++;
          expect(rightValue(p, two)).toBe(leftValue(p));
        }
        const vals = p.weights.map((w) => w.value);
        expect(new Set(vals).size).toBe(vals.length);
        if (step === 1) for (const v of [p.c, ...vals]) expect(v).toBeLessThanOrEqual(11);
      }
      expect(both / 60, `${term} ${step}`).toBeGreaterThanOrEqual(least);
    }
  });

  it('the sentence never says "=" for unequal sides; a wrong weight comes back off (P2)', () => {
    let s = initScale('rel', 'A1', { step: 1 });
    const p = s.puzzle;
    if (!p) throw new Error('no puzzle');
    expect(scaleGoal(s)).toMatch(/= \d+ \+ \?$/);
    const bad = p.weights.find((w) => p.c + w.value !== leftValue(p));
    if (!bad) throw new Error('no wrong weight');
    s = stepScale(s, { tick: 1, actions: [{ t: 'put', id: bad.id }] });
    expect(s.phase).toBe('tip');
    expect(scaleGoal(s)).toMatch(p.c + bad.value > leftValue(p) ? / < / : / > /);
    for (let i = 0; i < 400 && s.phase !== 'play'; i++) s = stepScale(s, { tick: i + 2, actions: [] });
    expect(s.on).toEqual([]);
    const right = solveScale(p)[0] as number;
    s = stepScale(s, { tick: 999, actions: [{ t: 'put', id: right }] });
    expect(s.phase).toBe('level');
    expect(scaleGoal(s)).toContain(' = ');
  });

  it('[V3.1 3.4] two small weights do it as well: the first stays, comes off for free, the second levels', () => {
    let s = initScale('two-0', 'A1', { step: 2 });
    for (let i = 1; solveScaleTwo(s.puzzle as never).length === 0; i++)
      s = initScale(`two-${i}`, 'A1', { step: 2, term: '2-1' }); // grade 1 adds three one-digit numbers only
    const [a = 0, b = 0] = solveScaleTwo(s.puzzle as never);
    const put = (id: number) => {
      s = stepScale(s, { tick: 1, actions: [{ t: 'put', id }] });
    };
    put(a);
    expect([s.phase, s.on, s.core.wrong]).toEqual(['play', [a], 0]);
    expect(scaleGoal(s)).toMatch(/= \d+ \+ \d+ \+ \?$/);
    put(a);
    expect(s.on).toEqual([]);
    put(a);
    s = stepScale(s, { tick: 1, actions: [{ t: 'undo' }] });
    expect(s.on).toEqual([]);
    put(b);
    // the big weight on top is too much: only that one hops back
    put(solveScale(s.puzzle as never)[0] as number);
    expect(s.phase).toBe('tip');
    expect(scaleGoal(s)).toContain(' < ');
    for (let i = 0; i < 400 && s.phase !== 'play'; i++) s = stepScale(s, { tick: i, actions: [] });
    expect(s.on).toEqual([b]);
    put(a);
    expect(s.phase).toBe('level');
    expect(s.core.highlights).toContain('otherWay');
  });
});
