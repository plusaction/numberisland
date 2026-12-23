/**
 * A fact and its family (V3 5.2, 🐚): "8 + 5 = 13" gives "13 − 5 = 8" and "13 − 8 = 5"; seen from the other side,
 * "13 − 5 = 8" gives "8 + 5 = 13" and "5 + 8 = 13" (2-1, 덧셈과 뺄셈의 관계). The numbers follow the island's
 * number step; the two parts always differ, so the family has two different sentences.
 */
import { levelSpec } from '../curriculum/curriculum';
import type { Rng } from '../rng/rng';
import { type Core, mathKey } from './core';
import { generateQuestion, questionFromCore } from './generate';
import { fitsStep, type NumberStep } from './steps';
import type { LevelId, Op, Question, WorkedExample } from './types';

/** Which sentences the child makes. */
export type FamilyKind = 'sub' | 'add';

/** Without and with carrying, per step (①: sums up to 9 only — 13 − 5 already has a two-digit number). */
const LEVELS: Record<1 | 2 | 3, { easy: readonly LevelId[]; carry: readonly LevelId[] }> = {
  1: { easy: ['L0_1'], carry: ['L0_1'] },
  2: { easy: ['A3'], carry: ['A2'] },
  3: { easy: ['A4'], carry: ['A5'] },
};

/** The same worked example told as an addition: "13 − 5 = 8" → "8 + 5 = 13". */
const asAddition = (e: WorkedExample): WorkedExample => {
  const [c = 0, s = 0] = e.operands;
  return { operands: [c - s, s], ops: ['+'], answer: c, form: 'MISSING', missingIndex: -1 };
};

export function familyQuestion(
  kind: FamilyKind,
  step: NumberStep,
  carry: boolean,
  rng: Rng,
  avoid: readonly string[],
): Question | null {
  const src = LEVELS[Math.min(3, step) as 1 | 2 | 3];
  let spare: Question | null = null;
  for (let i = 0; i < 160; i++) {
    const level = rng.pick(carry ? src.carry : src.easy);
    const q = generateQuestion({ level, skill: 'RELATION', rng, avoid, forceSkill: true });
    const [a = 0, b = 0] = q.given?.operands ?? [];
    // both parts at least 1 and different; the result blank keeps the ladder about the whole sentence
    if (a < 1 || b < 1 || a === b || q.missingIndex !== -1) continue;
    let out = q;
    if (kind === 'add') {
      const c = a + b;
      const ops: Op[] = ['+'];
      const core: Core = {
        skill: 'RELATION',
        form: 'MISSING',
        operands: [a, b],
        ops,
        answer: c,
        result: c,
        missingIndex: -1,
        given: { operands: [c, b], ops: ['-'], answer: a, form: 'EXPR' },
      };
      if (!fitsStep(core, step)) continue;
      if (avoid.includes(mathKey(core))) continue;
      out = questionFromCore(core, 'RELATION', levelSpec(level), rng, new Set(avoid));
      out = {
        ...out,
        hintPlan: out.hintPlan.map((h) =>
          h.kind === 'demo' && h.example.ops[0] === '-'
            ? { ...h, example: asAddition(h.example), retry: asAddition(h.retry) }
            : h,
        ),
      };
    }
    if (!fitsStep(out, step)) continue;
    if (avoid.includes(out.key)) {
      spare ??= out;
      continue;
    }
    return out;
  }
  return spare;
}
