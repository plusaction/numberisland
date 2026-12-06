import { describe, expect, it } from 'vitest';
import { scaleGoal } from '../../src/stages/scale/index';
import { initScale, leftValue, missing, solveScale, stepScale } from '../../src/stages/scale/rules';

describe('[D64] 시소 저울', () => {
  it('exactly one weight balances, the known weight is a different split, sizes keep the step', () => {
    for (const step of [1, 2, 3] as const)
      for (let seed = 0; seed < 60; seed++) {
        const s = initScale(`s-${step}-${seed}`, 'A1', { step });
        const p = s.puzzle;
        if (!p) throw new Error('no puzzle');
        expect(solveScale(p)).toHaveLength(1);
        expect(p.c).toBeGreaterThan(0);
        expect(missing(p)).toBeGreaterThan(0);
        expect(p.c + missing(p)).toBe(leftValue(p));
        const vals = p.weights.map((w) => w.value);
        expect(new Set(vals).size).toBe(vals.length);
        if (step === 1) for (const v of [p.c, ...vals]) expect(v).toBeLessThanOrEqual(11);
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
    expect(s.placed).toBeNull();
    const right = solveScale(p)[0] as number;
    s = stepScale(s, { tick: 999, actions: [{ t: 'put', id: right }] });
    expect(s.phase).toBe('level');
    expect(scaleGoal(s)).toContain(' = ');
  });
});
