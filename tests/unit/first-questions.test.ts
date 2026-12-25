import { describe, expect, it } from 'vitest';
import { CURRICULUM } from '../../src/domain/curriculum/curriculum';
import { createRng } from '../../src/domain/rng/rng';
import { stepQuestion } from '../../src/stages/_shared/round';

const SKILLS = [...new Set(CURRICULUM.flatMap((l) => l.skills))];

/**
 * [V3.1 6.2] Steps ④ and ⑤ open with hundreds and with tens about as often: 82 % of the first questions used to
 * be "hundreds and hundreds" (300 + 400), which is the one-digit sum again.
 */
describe('[V3.1 6.2] 큰 수의 첫 문제가 몇백끼리로 쏠리지 않는다', () => {
  for (const [step, term] of [
    [4, '2-1'],
    [4, '2-2'],
    [5, '2-2'],
  ] as const)
    it(`step ${step}, term ${term}`, () => {
      let round = 0;
      const seen = new Set<string>();
      for (let i = 0; i < 1500; i++) {
        const core = { streak: 0, stage: 'bee' as const, missRun: 0, term };
        const q = stepQuestion(core, step, createRng(`first-${i}`), [], SKILLS);
        if (q.operands.every((n) => n % 100 === 0)) round++;
        seen.add(q.key);
      }
      console.info(step, term, round / 1500, seen.size);
      expect(round / 1500).toBeLessThan(0.55);
      expect(round / 1500).toBeGreaterThan(0.2);
    });
});
