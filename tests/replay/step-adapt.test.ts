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

/**
 * [E5] Convergence on the step path (re-score 9.3: the convergence sim only ran on the level engine): a
 * simulated child who cannot carry yet (carry puzzles right first try 20 %, others 90 %) plays 300 puzzles
 * on step ② and ③. The round must settle into a zone the child can work in — first-try accuracy ≥ 65 % and
 * fewer carry puzzles than a child who carries well is given — and still offer carrying now and then.
 */
describe('[E5] 단계 경로 수렴 시뮬', () => {
  const play = (step: NumberStep, pCarry: number, seed: string) => {
    const rng = createRng(seed);
    let c = nextStageQuestion(initRound('fishing', `${seed}-0`, 'A1', { step }), ALL);
    let n = 0;
    let right = 0;
    let carry = 0;
    let rounds = 0;
    while (n < 300) {
      const q = c.asked?.question as Question;
      const p = isCarrySkill(q.skill) ? pCarry : 0.9;
      const ok = rng.float() < p;
      n++;
      if (isCarrySkill(q.skill)) carry++;
      if (ok) right++;
      c = recordAttempt(c, ok, ok ? q.answer : q.answer + 1);
      if (!ok) c = recordAttempt(c, true, q.answer); // the hint ladder gets every child there
      c = advancePuzzle(c);
      if (c.done) c = initRound('fishing', `${seed}-${++rounds}`, 'A1', { step });
      c = nextStageQuestion(c, ALL);
    }
    return { acc: right / n, carry: carry / n };
  };
  for (const step of [2, 3] as const)
    it(`step ${step}: a child who cannot carry yet still lands in a workable zone`, () => {
      const weak = play(step, 0.2, `w${step}`);
      const strong = play(step, 0.95, `s${step}`);
      if (process.env.SIM_LOG) console.info(step, weak, strong);
      expect(weak.acc).toBeGreaterThanOrEqual(0.65);
      expect(weak.carry).toBeLessThan(strong.carry);
      expect(weak.carry).toBeGreaterThan(0); // carrying is offered again, not hidden for good
    });
});
