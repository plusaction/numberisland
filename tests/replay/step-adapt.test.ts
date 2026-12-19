import { describe, expect, it } from 'vitest';
import { createGameStore } from '../../src/application/stores/game';
import { BALANCE } from '../../src/domain/balance';
import { fitsStep, isCarrySkill, lowRunAfter, type NumberStep } from '../../src/domain/edu/steps';
import type { Question, SkillId } from '../../src/domain/edu/types';
import { defaultProfile } from '../../src/domain/profile';
import { createRng } from '../../src/domain/rng/rng';
import {
  advancePuzzle,
  initRound,
  nextStageQuestion,
  recordAttempt,
  stepQuestion,
} from '../../src/stages/_shared/round';

/** V2 R2 (E5 on the step path): the round follows a struggling child inside the number step. */
const ALL: SkillId[] = ['ADD_NOCARRY', 'ADD_CARRY', 'SUB_NOBORROW', 'SUB_BORROW', 'MISSING_TERM'];
const SETS: Record<string, SkillId[]> = {
  all: ALL,
  add: ['ADD_NOCARRY', 'ADD_CARRY'],
  sub: ['SUB_NOBORROW', 'SUB_BORROW'],
};
const size = (q: Question) => Math.max(...q.operands, q.result);
const STEPS: NumberStep[] = [1, 2, 3, 4, 5];

describe('[V2 R2] 단계 안 적응', () => {
  for (const step of STEPS) {
    for (const [name, usable] of Object.entries(SETS)) {
      if (step === 1 && name === 'sub') continue; // one-digit subtraction never borrows anyway
      it(`step ${step} (${name}): after two misses → no carrying, the step's shape, smaller numbers`, () => {
        let soft = 0;
        let plain = 0;
        for (let seed = 0; seed < 40; seed++) {
          const a = stepQuestion(
            { stage: 'fishing', streak: 5, missRun: 2 },
            step,
            createRng(`g${seed}`),
            [],
            usable,
          );
          const b = stepQuestion(
            { stage: 'fishing', streak: 5, missRun: 0 },
            step,
            createRng(`g${seed}`),
            [],
            usable,
          );
          expect(fitsStep(a, step), a.id).toBe(true);
          expect(isCarrySkill(a.skill), a.id).toBe(false);
          soft += size(a);
          plain += size(b);
        }
        expect(soft).toBeLessThan(plain);
      });
    }
  }

  it('the miss count: first-try misses in a row; a retry does not add; a first-try right clears it', () => {
    for (const step of STEPS) {
      let c = nextStageQuestion(initRound('fishing', `m${step}`, 'A1', { step }), ALL);
      c = recordAttempt(c, false, -1);
      c = recordAttempt(c, false, -2); // same puzzle again: still one miss
      expect(c.missRun).toBe(1);
      c = recordAttempt(c, true, c.asked?.question.answer ?? 0); // right on the retry: still counts as missed
      expect(c.missRun).toBe(1);
      c = nextStageQuestion(advancePuzzle(c), ALL);
      c = recordAttempt(c, false, -1);
      expect(c.missRun).toBe(BALANCE.adapt.gentleAfterMisses);
      c = recordAttempt(c, true, 0);
      // the next puzzles are gentle until a first-try right
      for (let i = 0; i < 3; i++) {
        c = nextStageQuestion(advancePuzzle(c), ALL);
        const q = c.asked?.question as Question;
        expect(isCarrySkill(q.skill), `${step}: ${q.id}`).toBe(false);
        expect(fitsStep(q, step)).toBe(true);
        c = recordAttempt(c, false, -1);
        c = recordAttempt(c, true, q.answer);
      }
      c = nextStageQuestion(advancePuzzle(c), ALL);
      c = recordAttempt(c, true, c.asked?.question.answer ?? 0);
      expect(c.missRun).toBe(0);
    }
  });

  it('three low rounds above ① → the island offers one step easier (a choice; never below ①)', () => {
    const max = BALANCE.adapt.easierMaxStars;
    expect(lowRunAfter(0, 1, 3, max)).toBe(1);
    expect(lowRunAfter(2, 0, 2, max)).toBe(3);
    expect(lowRunAfter(2, 2, 3, max)).toBe(0); // a better round starts over
    expect(lowRunAfter(2, 0, 1, max)).toBe(0); // nothing easier than ①

    const store = createGameStore();
    const p = defaultProfile('t', '토끼', '2026-12-19T00:00:00Z');
    store.getState().setProfile({ ...p, settings: { ...p.settings, numberStep: 3 } });
    store.setState({ lowRuns: BALANCE.adapt.easierAfterRounds });
    store.getState().answerEasier(false);
    expect(store.getState().lowRuns).toBe(0);
    expect(store.getState().profile?.settings.numberStep).toBe(3);
    store.setState({ lowRuns: BALANCE.adapt.easierAfterRounds });
    store.getState().answerEasier(true);
    expect(store.getState().lowRuns).toBe(0);
    expect(store.getState().profile?.settings.numberStep).toBe(2);
  });
});
