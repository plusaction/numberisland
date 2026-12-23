import { describe, expect, it } from 'vitest';
import { generateQuestion } from '../../src/domain/edu/generate';
import { sentencesFor } from '../../src/domain/edu/story';
import { threeTermQuestion } from '../../src/domain/edu/three';
import { createRng } from '../../src/domain/rng/rng';

/** What the curriculum check of V3 5.3 asked for, held by tests. */
describe('[V3 5.3] 산호 마을 교과 검토 반영', () => {
  it('three numbers: grade 1 never mixes + and −; 2-1 does; the worked example has the same signs', () => {
    for (const [term, mixes] of [
      ['1-2', false],
      ['2-1', true],
    ] as const) {
      let mixed = 0;
      for (const step of [1, 2, 3] as const)
        for (let i = 0; i < 40; i++) {
          const rng = createRng(`m-${term}-${step}-${i}`);
          const q = threeTermQuestion({ kind: 'minus', step, term, rng, avoid: [], gentle: i % 2 === 0 });
          if (!q) continue;
          if (q.ops[0] !== q.ops[1]) mixed++;
          const demo = q.hintPlan.find((h) => h.kind === 'demo');
          if (demo?.kind !== 'demo') throw new Error('no demo');
          for (const e of [demo.example, demo.retry]) {
            expect(e.ops).toEqual(q.ops);
            const big = (xs: readonly number[]) => xs.filter((v) => v >= 10).length;
            expect(big(e.operands)).toBe(big(q.operands));
          }
          expect(demo.example.operands).not.toEqual(q.operands);
        }
      expect(mixed > 0).toBe(mixes);
    }
  });

  it('⑤ adds or takes one kind of jump, with at most one carry', () => {
    for (const skill of ['ADD_NOCARRY', 'ADD_CARRY', 'SUB_NOBORROW', 'SUB_BORROW'] as const)
      for (let i = 0; i < 300; i++) {
        const q = generateQuestion({ level: 'C2', skill, rng: createRng(`c2-${skill}-${i}`) });
        const [b = 0, a = 0] = q.operands.slice().sort((x, y) => x - y); // 10 + 6330 is 6330 + 10
        expect(b % 100 === 0 || b < 100, `${a} ${q.ops[0]} ${b}`).toBe(true);
        const changed = [10, 100, 1000].filter(
          (p) => Math.floor(a / p) % 10 !== Math.floor(q.result / p) % 10,
        ).length;
        expect(changed, `${a} ${q.ops[0]} ${b} = ${q.result}`).toBeLessThanOrEqual(2);
      }
  });

  it('7 + 3: one of the wrong answers is one too many or one too few', () => {
    for (let i = 0; i < 200; i++) {
      const q = generateQuestion({ level: 'A2', skill: 'ADD_CARRY', rng: createRng(`o-${i}`) });
      if (q.operands.some((v) => v >= 10)) continue;
      expect(
        q.choices.some((c) => Math.abs(c.value - q.answer) === 1),
        q.id,
      ).toBe(true);
    }
  });

  it('a story with round numbers has only round sentences', () => {
    for (let i = 0; i < 50; i++)
      for (const s of sentencesFor({ operands: [450, 20], ops: ['+'] }, createRng(`r-${i}`)))
        expect([s.a % 10, s.b % 10]).toEqual([0, 0]);
  });
});
