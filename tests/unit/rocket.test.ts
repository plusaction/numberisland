import { describe, expect, it } from 'vitest';
import { rocketGoal } from '../../src/stages/rocket/index';
import { answerOf, initRocket, solveRocket, stepRocket } from '../../src/stages/rocket/rules';

describe('[D76] 로켓 착륙', () => {
  it('exactly one card lands the rocket on the pad; no card goes below the ground', () => {
    for (const step of [1, 2, 3] as const)
      for (let seed = 0; seed < 80; seed++) {
        let s = initRocket(`r-${step}-${seed}`, 'A1', { step });
        for (let k = 0; k < 4 && s.phase !== 'done'; k++) {
          const p = s.puzzle;
          const q = s.core.asked?.question;
          if (!p || !q) throw new Error('no puzzle');
          expect(p.from).toBe(q.operands[0]);
          expect(p.pad).toBe(q.result);
          expect(p.cards).toHaveLength(3);
          expect(new Set(p.cards.map((c) => c.value)).size).toBe(3);
          expect(solveRocket(p)).toHaveLength(1);
          for (const c of p.cards) {
            expect(c.value).toBeGreaterThanOrEqual(1);
            expect(p.from - c.value).toBeGreaterThanOrEqual(0);
          }
          s = stepRocket(s, {
            tick: s.core.tick + 1,
            actions: [{ t: 'card', id: solveRocket(p)[0] as number }],
          });
          expect(s.phase).toBe('land');
          for (let i = 1; i < 400 && s.phase === 'land'; i++)
            s = stepRocket(s, { tick: s.core.tick + 1, actions: [] });
        }
      }
  });

  it('a wrong card hovers, the sentence says where the rocket is, nothing is lost (P2)', () => {
    let s = initRocket('w', 'A1', { step: 2 });
    const p = s.puzzle;
    if (!p) throw new Error('no puzzle');
    expect(rocketGoal(s)).toMatch(/− \? = \d+$/);
    const bad = p.cards.find((c) => c.value !== answerOf(p));
    if (!bad) throw new Error('no wrong card');
    s = stepRocket(s, { tick: 1, actions: [{ t: 'card', id: bad.id }] });
    expect(s.phase).toBe('hover');
    expect(rocketGoal(s)).toBe(`🚀 ${p.from} − ${bad.value} = ${p.from - bad.value}`);
    for (let i = 0; i < 400 && s.phase !== 'play'; i++) s = stepRocket(s, { tick: i + 2, actions: [] });
    expect(s.picked).toBeNull();
    expect(s.puzzle).toBe(p);
  });
});
