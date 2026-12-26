import { describe, expect, it } from 'vitest';
import { beeGoal } from '../../src/stages/bee/index';
import { initBee, solveBee, stepBee, sumOf } from '../../src/stages/bee/rules';

describe('[D74] 꿀벌 꽃길', () => {
  it('the asked sum is there, nearly always with a second way as hard (V3.1 3.1)', () => {
    let threes = 0;
    let twice = 0;
    let total = 0;
    const key = (v: readonly number[]) => [...v].sort((a, b) => a - b).join(',');
    for (const step of [1, 2, 3] as const)
      for (let seed = 0; seed < 80; seed++) {
        let s = initBee(`b-${step}-${seed}`, 'A1', { step });
        for (let k = 0; k < 4 && s.phase !== 'done'; k++) {
          const p = s.puzzle;
          const q = s.core.asked?.question;
          if (!p || !q) throw new Error('no puzzle');
          expect(p.target).toBe(q.result);
          expect(p.need).toBe(q.operands.length);
          if (p.need === 3) threes++;
          expect(p.flowers.length).toBeGreaterThanOrEqual(p.need + 2);
          const sets = solveBee(p);
          total++;
          if (sets.length > 1) twice++;
          expect(
            sets.map((ids) => key(ids.map((id) => p.flowers.find((f) => f.id === id)?.value ?? 0))),
          ).toContain(key(q.operands));
          for (const f of p.flowers) {
            expect(f.value).toBeGreaterThanOrEqual(1);
            expect(f.value).toBeLessThanOrEqual(99);
          }
          for (const id of sets[0] as number[])
            s = stepBee(s, { tick: k * 500 + id, actions: [{ t: 'tap', id }] });
          expect(s.phase).toBe('fly');
          for (let i = 1; i < 400 && s.phase === 'fly'; i++)
            s = stepBee(s, { tick: k * 500 + 50 + i, actions: [] });
        }
      }
    expect(threes).toBeGreaterThan(0);
    expect(twice / total).toBeGreaterThan(0.8);
  });

  it('tap again lets a flower go; a wrong set shakes off with a true sentence (P2)', () => {
    let s = initBee('w', 'A1', { step: 2 });
    const p = s.puzzle;
    if (!p) throw new Error('no puzzle');
    const set = solveBee(p)[0] as number[];
    const first = set[0] as number;
    s = stepBee(s, { tick: 1, actions: [{ t: 'tap', id: first }] });
    expect(s.picked).toEqual([first]);
    expect(beeGoal(s)).toContain(`${p.flowers.find((f) => f.id === first)?.value} +`);
    s = stepBee(s, { tick: 2, actions: [{ t: 'tap', id: first }] });
    expect(s.picked).toEqual([]);
    const partner = p.flowers
      .map((f) => f.id)
      .find((id) => id !== first && sumOf(p, [first, id]) !== p.target);
    const pick = [first, partner as number];
    for (const id of pick) s = stepBee(s, { tick: 3 + id, actions: [{ t: 'tap', id }] });
    expect(s.phase).toBe('buzz');
    expect(beeGoal(s)).toMatch(new RegExp(`= ${sumOf(p, pick)}$`));
    for (let i = 0; i < 400 && s.phase !== 'play'; i++) s = stepBee(s, { tick: 100 + i, actions: [] });
    expect(s.picked).toEqual([]);
    expect(s.puzzle).toBe(p);
  });
});
