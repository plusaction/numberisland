import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/domain/balance';
import { tagMistake } from '../../src/domain/edu/distractors';
import { fitsStep, type NumberStep } from '../../src/domain/edu/steps';
import type { MisconceptionTag, Question } from '../../src/domain/edu/types';
import { aimsAt, invites, type Weakness, weakSpot, workedOut } from '../../src/domain/edu/weakness';
import type { AnswerLog } from '../../src/domain/profile';
import { initRound, nextStageQuestion, recordAttempt, weakTurn } from '../../src/stages/_shared/round';
import { roleOf } from '../../src/stages/pizza/rules';
import { shoalModule } from '../../src/stages/shoal/index';
import { initShoal, stepShoal } from '../../src/stages/shoal/rules';

const log = (a: number, op: '+' | '-', b: number, tag?: MisconceptionTag): AnswerLog => ({
  qid: `A3:ADD_CARRY|EXPR|${a},${b}|${op}||`,
  skill: 'ADD_CARRY',
  level: 'A3',
  correct: !tag,
  hints: 0,
  ms: 1000,
  given: 0,
  answer: op === '+' ? a + b : a - b,
  ...(tag ? { misconception: tag } : {}),
  at: '2026-12-28T00:00:00Z',
  stage: 'train',
});

describe('[v4.0] 자주 하는 실수', () => {
  it('what the child really works out: a hidden number turns the sum round', () => {
    const q = (operands: number[], op: '+' | '-', missingIndex: number) =>
      workedOut({ operands, ops: [op], missingIndex });
    expect(q([8, 5], '+', 1)).toEqual({ a: 13, b: 8, op: '-' });
    expect(q([8, 5], '+', 0)).toEqual({ a: 13, b: 5, op: '-' });
    expect(q([13, 5], '-', 0)).toEqual({ a: 8, b: 5, op: '+' });
    expect(q([13, 5], '-', 1)).toEqual({ a: 13, b: 8, op: '-' });
    expect(invites({ a: 27, b: 5, op: '+' }, 'CARRY_FORGOTTEN')).toBe(true);
    expect(invites({ a: 22, b: 5, op: '+' }, 'CARRY_FORGOTTEN')).toBe(false);
  });

  it('every slip the look-alikes name could come up in that very sum, so it can also be healed', () => {
    const missed: string[] = [];
    for (let a = 1; a <= 99; a += 3)
      for (let b = 1; b <= 99; b += 2)
        for (const op of ['+', '-'] as const) {
          if (op === '-' ? a <= b : a + b > 198) continue;
          const answer = op === '+' ? a + b : a - b;
          const q = {
            form: 'EXPR',
            operands: [a, b],
            ops: [op],
            answer,
            result: answer,
            misconceptionMap: {},
          } as unknown as Question;
          for (let v = 0; v <= 198; v++) {
            // ten times too much is a slip of any sum
            if (v === answer * 10 || v * 10 === answer || answer >= 100) continue;
            const tag = v === answer ? undefined : tagMistake(v, answer, q);
            if (tag && !tag.startsWith('OFF_') && !invites({ a, b, op }, tag))
              missed.push(`${a}${op}${b} ${tag}`);
          }
        }
    expect(missed).toEqual([]);
    const slips = [
      log(23, '+', 14, 'PLACE_SHIFT'),
      log(31, '+', 25, 'PLACE_SHIFT'),
      log(42, '+', 15, 'PLACE_SHIFT'),
    ];
    expect(weakSpot(slips)?.tag).toBe('PLACE_SHIFT');
    expect(weakSpot([...slips, ...Array.from({ length: 4 }, () => log(32, '+', 24))])).toBeNull();
  });

  it('carrying waits for its run of two unless carrying is the slip (D61)', () => {
    const carries = (tag: MisconceptionTag) => {
      let n = 0;
      for (let seed = 0; seed < 80; seed++) {
        const core = {
          ...initRound('train', `c${seed}`, 'A3', { step: 2, term: '1-2', weak: { tag, op: '+' } }),
          index: 2,
        };
        const q = nextStageQuestion(core, ['ADD_NOCARRY', 'ADD_CARRY']).asked?.question;
        if (q && q.skill === 'ADD_CARRY') n++;
      }
      return n;
    };
    expect(carries('OP_CONFUSED')).toBe(0);
    expect(carries('CARRY_FORGOTTEN')).toBe(80);
  });

  it('two slips are no habit, three are, and four right sums of that kind end it', () => {
    const slip = () => log(27, '+', 5, 'CARRY_FORGOTTEN');
    const right = () => log(36, '+', 7);
    expect(weakSpot([])).toBeNull();
    expect(weakSpot([slip(), slip()])).toBeNull();
    expect(weakSpot([slip(), slip(), slip()])).toEqual({ tag: 'CARRY_FORGOTTEN', op: '+' });
    // easy sums and take-aways going right say nothing about carrying
    const other = Array.from({ length: 8 }, () => log(12, '+', 5));
    expect(weakSpot([slip(), slip(), slip(), ...other])).not.toBeNull();
    const healed = Array.from({ length: BALANCE.weakness.healed }, right);
    expect(weakSpot([slip(), slip(), slip(), ...healed])).toBeNull();
    // old slips fall out of the window
    const long = Array.from({ length: BALANCE.weakness.window }, () => log(12, '+', 5));
    expect(weakSpot([slip(), slip(), slip(), ...long])).toBeNull();
  });

  it('the round asks for it more often, never twice running because of it, and stays in the step and term', () => {
    const usable = ['ADD_NOCARRY', 'ADD_CARRY', 'SUB_NOBORROW', 'SUB_BORROW'] as const;
    const weak: Weakness = { tag: 'BORROW_REVERSED', op: '-' };
    const share = (w: Weakness | null, step: NumberStep) => {
      let hit = 0;
      let all = 0;
      for (let seed = 0; seed < 60; seed++) {
        let core = initRound('train', `w${seed}`, 'A3', { step, term: '1-2', weak: w });
        let before = false;
        for (let i = 0; i < 8; i++) {
          const turn = weakTurn(core) !== null;
          expect(turn && before).toBe(false);
          before = turn;
          core = nextStageQuestion(core, usable);
          const q = core.asked?.question;
          if (!q) throw new Error('no question');
          expect(fitsStep(q, step, '1-2')).toBe(true);
          if (turn) expect(aimsAt(q, weak)).toBe(true);
          if (aimsAt(q, weak)) hit++;
          all++;
          core = { ...recordAttempt(core, true, q.answer), index: i + 1, asked: null };
        }
      }
      return hit / all;
    };
    for (const step of [2, 3] as const) expect(share(weak, step)).toBeGreaterThan(share(null, step) + 0.08);
  });

  it('the pizza shop asks for a take-away slip at a take-away order, for a sum slip at a sum', () => {
    const at = (weak: Weakness) =>
      [0, 1, 2, 3, 4].filter((index) => weakTurn({ stage: 'pizza', weak, index }));
    expect(at({ tag: 'BORROW_REVERSED', op: '-' })).toEqual([3]);
    expect(at({ tag: 'CARRY_FORGOTTEN', op: '+' })).toEqual([2]);
    expect([2, 3].map(roleOf)).toEqual(['bake', 'pack']);
  });

  it('after a miss it waits: the next one is not the hard one again', () => {
    const core = initRound('train', 'm', 'A3', { step: 2, weak: { tag: 'CARRY_FORGOTTEN', op: '+' } });
    expect(weakTurn({ ...core, index: 2 })).not.toBeNull();
    expect(weakTurn({ ...core, index: 2, missRun: 1 })).toBeNull();
    expect(weakTurn({ ...core, index: 5 })).not.toBeNull();
    // not the first one, not the extra one (the 4th), and not the last of eight
    for (const index of [0, 1, BALANCE.bonus.at, 4, 6, 7, 8]) expect(weakTurn({ ...core, index })).toBeNull();
  });

  it('물고기 떼: the slip comes back in its story for + as well as for −', () => {
    for (const weak of [
      { tag: 'CARRY_FORGOTTEN', op: '+' },
      { tag: 'BORROW_REVERSED', op: '-' },
    ] as const satisfies readonly Weakness[]) {
      let turns = 0;
      let hits = 0;
      for (let seed = 0; seed < 10; seed++) {
        let s = initShoal(`w${seed}`, 'A3', { step: 3, term: '2-1', weak });
        let at = -1;
        for (let i = 0; i < 20_000 && s.phase !== 'done'; i++) {
          const q = s.core.asked?.question;
          if (q && s.core.index !== at) {
            at = s.core.index;
            if (at === 2 || at === 5) {
              turns++;
              if (aimsAt(q, weak)) hits++;
            }
          }
          s = stepShoal(s, { tick: 0, actions: shoalModule.solution(s) });
        }
      }
      expect(turns).toBe(20);
      expect(hits, weak.tag).toBeGreaterThanOrEqual(9);
    }
  });

  it('a slip by ten in 47 − 4 is healed by sums like it', () => {
    expect(invites({ a: 47, b: 4, op: '-' }, 'OFF_BY_TEN')).toBe(true);
    expect(invites({ a: 4, b: 3, op: '+' }, 'OFF_BY_TEN')).toBe(false);
  });
});
