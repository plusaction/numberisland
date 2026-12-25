import { describe, expect, it } from 'vitest';
import {
  learningReport,
  markLearned,
  NOTEBOOK_SIZE,
  notebook,
  noteChoices,
  noteText,
  parseQid,
} from '../../src/domain/edu/report';
import type { AnswerLog } from '../../src/domain/profile';

const log = (qid: string, correct: boolean, at: string, extra: Partial<AnswerLog> = {}): AnswerLog => ({
  qid,
  skill: 'ADD_CARRY',
  level: 'A2',
  correct,
  hints: 0,
  ms: 1000,
  given: correct ? null : 11,
  answer: 12,
  at,
  stage: 'fishing',
  ...extra,
});

describe('[E8] [V2 6.2] 학습 리포트', () => {
  it('counts skills, the last 7 days and the most frequent slips', () => {
    const h = [
      log('A2:ADD_CARRY|EXPR|5,7|+|||||', true, '2026-12-18T09:00:00Z'),
      log('A2:ADD_CARRY|EXPR|4,8|+|||||', false, '2026-12-17T09:00:00Z', { misconception: 'OFF_BY_ONE' }),
      log('A2:SUB_BORROW|EXPR|12,5|-|||||', false, '2026-12-01T09:00:00Z', {
        skill: 'SUB_BORROW',
        misconception: 'OFF_BY_ONE',
      }),
    ];
    const r = learningReport(h, '2026-12-18T20:00:00Z', 0);
    expect(r.total).toBe(3);
    expect(r.correct).toBe(1);
    expect(r.skills[0]).toMatchObject({ skill: 'ADD_CARRY', n: 2, correct: 1, rate: 0.5 });
    expect(r.days).toHaveLength(7);
    expect(r.days.at(-1)).toEqual({ date: '2026-12-18', n: 1, correct: 1 });
    expect(r.days.at(-2)).toEqual({ date: '2026-12-17', n: 1, correct: 0 });
    expect(r.days[0]?.date).toBe('2026-12-12');
    expect(r.misconceptions).toEqual([{ tag: 'OFF_BY_ONE', n: 2 }]);
  });

  it('an empty history gives an empty report', () => {
    const r = learningReport([], '2026-12-18T00:00:00Z', 0);
    expect(r).toMatchObject({ total: 0, correct: 0, skills: [], misconceptions: [] });
    expect(r.days.every((d) => d.n === 0)).toBe(true);
  });

  it('counts a morning in Korea as that day, not the day before (V3 7.3)', () => {
    // 2026-12-18 08:00 in Korea is still the 17th in UTC
    const h = [log('A2:ADD_CARRY|EXPR|5,7|+|||||', true, '2026-12-17T23:00:00Z')];
    const r = learningReport(h, '2026-12-18T03:00:00Z', -540);
    expect(r.days.at(-1)).toEqual({ date: '2026-12-18', n: 1, correct: 1 });
  });
});

describe('[E8] [V2 6.3] 오답 노트', () => {
  it('rebuilds plain sums and fill-the-box questions from their id', () => {
    const add = parseQid('A3:ADD_NOCARRY|EXPR|5,31|+|||||');
    expect(add).toMatchObject({ operands: [31, 5], ops: ['+'], missing: -1 });
    expect(noteText({ ...add!, answer: 36, given: null })).toBe('31 + 5 = □');
    const box = parseQid('A6:MISSING_TERM|MISSING|29,7|-|1||||');
    expect(noteText({ ...box!, answer: 7, given: null })).toBe('29 − □ = 22');
    const three = parseQid('A6:THREE_TERM|EXPR|3,5,1|+-|||||');
    expect(noteText({ ...three!, answer: 7, given: null })).toBe('3 + 5 − 1 = □');
    // a story comes back as its sum; groups of things are no sum
    const story = parseQid('A6:WORD_ADDSUB|WORD|43,15|-|||TAKE||');
    expect(story).toMatchObject({ operands: [43, 15], ops: ['-'], missing: -1 });
    expect(parseQid('B4:MUL_INTRO|WORD|3,4|+|||GROUPS||')).toBeNull();
    expect(parseQid('A2:COMPOSE_10|SPLIT|9,1|+|1||||')).toBeNull();
    expect(parseQid('garbage')).toBeNull();
  });

  it('keeps the newest slip per question and drops ones answered right since', () => {
    const q1 = 'A2:ADD_CARRY|EXPR|5,7|+|||||';
    const q2 = 'A2:ADD_CARRY|EXPR|4,8|+|||||';
    const q3 = 'A2:ADD_CARRY|EXPR|3,9|+|||||';
    const h = [
      log(q1, false, '2026-12-18T09:00:00Z'),
      log(q2, false, '2026-12-18T09:01:00Z'),
      log(q1, true, '2026-12-18T09:02:00Z'),
      log(q3, false, '2026-12-18T09:03:00Z'),
      log(q3, false, '2026-12-18T09:04:00Z'),
    ];
    expect(notebook(h, []).map((n) => n.qid)).toEqual([q3, q2]);
    expect(notebook(h, [q3]).map((n) => n.qid)).toEqual([q2]);
  });

  it('holds at most NOTEBOOK_SIZE questions', () => {
    const h = Array.from({ length: 30 }, (_, i) => log(`A3:ADD_NOCARRY|EXPR|${i},40|+|||||`, false, 'x'));
    expect(notebook(h, [])).toHaveLength(NOTEBOOK_SIZE);
  });

  it('offers the answer, last time slip and a neighbour', () => {
    const q = { qid: 'q', operands: [5, 7], ops: ['+' as const], missing: -1, answer: 12, given: 11 };
    expect(noteChoices(q)).toEqual([11, 12, 13]);
    expect(noteChoices({ ...q, given: null, answer: 0 })).toEqual([0, 1, 2]);
    expect(new Set(noteChoices(q)).size).toBe(3);
  });

  it('marking learned only adds (newest kept when trimmed)', () => {
    expect(markLearned(['a'], 'a')).toEqual(['a']);
    expect(markLearned(['a', 'b'], 'c', 2)).toEqual(['b', 'c']);
  });
});

import { addPlayTime, defaultProfile } from '../../src/domain/profile';

describe('[V2 6.4] 오늘 놀이 시간', () => {
  it('adds up within a day and starts again on a new day', () => {
    const p = defaultProfile('t', '해', '2026-12-18T08:00:00Z');
    const a = addPlayTime(p, 60_000, '2026-12-18T09:00:00Z', 0);
    const b = addPlayTime(a, 30_000, '2026-12-18T10:00:00Z', 0);
    expect(b.dailyPlayMs).toEqual({ date: '2026-12-18', ms: 90_000 });
    expect(addPlayTime(b, 1000, '2026-12-19T07:00:00Z', 0).dailyPlayMs).toEqual({
      date: '2026-12-19',
      ms: 1000,
    });
    expect(addPlayTime(b, -5, '2026-12-18T11:00:00Z', 0).dailyPlayMs.ms).toBe(90_000);
  });
});

import { dayDone } from '../../src/domain/rest';

describe('[P5] [V2 6.4] 하루 놀이 알림', () => {
  it('suggests stopping once today reaches the limit; off at 0; a new day starts fresh', () => {
    expect(dayDone({ date: '2026-12-18', ms: 40 * 60_000 }, 40, '2026-12-18T12:00:00Z', 0)).toBe(true);
    expect(dayDone({ date: '2026-12-18', ms: 39 * 60_000 }, 40, '2026-12-18T12:00:00Z', 0)).toBe(false);
    expect(dayDone({ date: '2026-12-18', ms: 99 * 60_000 }, 0, '2026-12-18T12:00:00Z', 0)).toBe(false);
    expect(dayDone({ date: '2026-12-17', ms: 99 * 60_000 }, 40, '2026-12-18T12:00:00Z', 0)).toBe(false);
  });

  it("a new day starts at the child's own midnight (V3 7.3)", () => {
    const p = defaultProfile('t', '해', '2026-12-17T08:00:00Z');
    // the evening of the 17th in Korea (20:00), then 08:00 on the 18th — the same UTC day
    const evening = addPlayTime(p, 45 * 60_000, '2026-12-17T11:00:00Z', -540);
    expect(dayDone(evening.dailyPlayMs, 40, '2026-12-17T11:10:00Z', -540)).toBe(true);
    expect(dayDone(evening.dailyPlayMs, 40, '2026-12-17T23:00:00Z', -540)).toBe(false);
    expect(addPlayTime(evening, 1000, '2026-12-17T23:00:00Z', -540).dailyPlayMs).toEqual({
      date: '2026-12-18',
      ms: 1000,
    });
  });
});
