import { describe, expect, it } from 'vitest';
import { trainGoal } from '../../src/stages/train/index';
import { answerOf, carText, fromOf, initTrain, solveTrain, stepTrain } from '../../src/stages/train/rules';

describe('[D73] 무지개 기차', () => {
  it('equal jumps, exactly one siding car fits, the gap is the asked sum, numbers stay in range', () => {
    let two = 0;
    let all = 0;
    for (const step of [1, 2, 3] as const)
      for (let seed = 0; seed < 80; seed++) {
        let s = initTrain(`t-${step}-${seed}`, 'A1', { step });
        for (let k = 0; k < 4 && s.phase !== 'done'; k++) {
          const p = s.puzzle;
          const q = s.core.asked?.question;
          if (!p || !q) throw new Error('no puzzle');
          expect(p.cars.length).toBeGreaterThanOrEqual(2);
          for (let i = 1; i < p.cars.length; i++)
            expect((p.cars[i] as number) - (p.cars[i - 1] as number)).toBe(p.jump);
          expect(p.gap).toBeGreaterThanOrEqual(1);
          expect(answerOf(p)).toBe(q.result);
          expect(fromOf(p) + p.jump).toBe(q.result);
          // [v4.0] a second right car carries the same number in two parts (7+5 beside 12)
          const loaded = p.choices.find((c) => c.parts && c.value === answerOf(p));
          expect(p.choices).toHaveLength(loaded ? 4 : 3);
          expect(new Set(p.choices.map(carText)).size).toBe(p.choices.length);
          expect(solveTrain(p)).toHaveLength(loaded ? 2 : 1);
          expect(p.choices.filter((c) => c.value !== answerOf(p)).length).toBe(2);
          for (const c of p.choices)
            if (c.parts)
              expect(c.parts.op === '+' ? c.parts.a + c.parts.b : c.parts.a - c.parts.b).toBe(c.value);
          if (loaded) two++;
          all++;
          const cap = step === 1 ? 20 : 99;
          for (const v of [...p.cars, ...p.choices.map((c) => c.value)]) {
            expect(v).toBeGreaterThanOrEqual(0);
            expect(v).toBeLessThanOrEqual(cap);
          }
          s = stepTrain(s, { tick: k * 500, actions: [{ t: 'hook', id: solveTrain(p)[0] as number }] });
          expect(s.phase).toBe('go');
          for (let i = 1; i < 400 && s.phase === 'go'; i++)
            s = stepTrain(s, { tick: k * 500 + i, actions: [] });
        }
      }
    expect(two / all).toBeGreaterThan(0.3);
  });

  it('a wrong car clunks back, the sentence stays true, nothing is lost (P2)', () => {
    let s = initTrain('w', 'A1', { step: 2 });
    const p = s.puzzle;
    if (!p) throw new Error('no puzzle');
    expect(trainGoal(s)).toMatch(/= \?$/);
    const bad = p.choices.find((c) => c.value !== answerOf(p));
    if (!bad) throw new Error('no wrong car');
    const coins = s.core.coins;
    s = stepTrain(s, { tick: 1, actions: [{ t: 'hook', id: bad.id }] });
    expect(s.phase).toBe('clunk');
    const m = /(\d+) ([+−]) (\d+) = (\d+)$/.exec(trainGoal(s));
    if (!m) throw new Error(trainGoal(s));
    const [, a, op, b, c] = m;
    expect(op === '+' ? Number(a) + Number(b) : Number(a) - Number(b)).toBe(Number(c));
    expect(Number(c)).toBe(bad.value);
    expect(s.core.coins).toBeGreaterThanOrEqual(coins);
    for (let i = 0; i < 400 && s.phase !== 'play'; i++) s = stepTrain(s, { tick: i + 2, actions: [] });
    expect(s.hooked).toBeNull();
    expect(s.puzzle).toBe(p);
  });
});
