import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/domain/balance';
import { SKILLS, type SkillId } from '../../src/domain/edu/types';
import {
  addRight,
  type DayCount,
  type Growth,
  growthSkills,
  growthStage,
  newGrowth,
  noGrowth,
  seedGrowth,
  toNextStage,
  weekCompare,
  weekStart,
} from '../../src/domain/growth';
import { defaultProfile, HISTORY_LIMIT } from '../../src/domain/profile';
import { applyPartialRound, applyRoundResult } from '../../src/domain/progression/progression';
import { PLAYABLE, type RoundResult } from '../../src/domain/stage/types';
import { ko } from '../../src/i18n/ko';
import { type Any, MODULES } from '../replay/stage-noise';

/** Korea: nine hours ahead. */
const KST = -540;
const right = (skill: SkillId, n: number) => Array.from({ length: n }, () => ({ skill, correct: true }));
const wrong = (skill: SkillId, n: number) => Array.from({ length: n }, () => ({ skill, correct: false }));
const empty = (): Growth => ({ grown: noGrowth(), rightDays: [] });
const round = (answers: { skill: SkillId; correct: boolean }[], over: Partial<RoundResult> = {}) =>
  ({
    stage: 'frog',
    cleared: true,
    puzzles: 8,
    correct: answers.filter((a) => a.correct).length,
    wrong: 0,
    hintsUsed: 0,
    stars: 3,
    coins: 5,
    answers: answers.map((a, i) => ({
      questionId: `q${i}`,
      level: 'A2',
      hintsUsed: 0,
      given: 1,
      answer: 1,
      ticks: 60,
      ...a,
    })),
    highlights: [],
    ...over,
  }) as RoundResult;

describe('[A2] 성장 나무: 맞힌 수로만 자라고 줄지 않음', () => {
  it('leaf at 1, blossom at 10, fruit at 30', () => {
    expect([0, 1, 9, 10, 29, 30, 999].map(growthStage)).toEqual([0, 1, 1, 2, 2, 3, 3]);
    expect([0, 1, 9, 10, 29, 30].map(toNextStage)).toEqual([1, 9, 1, 20, 1, null]);
  });

  it('wrong answers change nothing, right ones count for their own skill only', () => {
    const g = addRight(empty(), [...right('ADD_CARRY', 3), ...wrong('SUB_BORROW', 5)], '2026-12-23');
    expect(g.grown.ADD_CARRY).toBe(3);
    expect(g.grown.SUB_BORROW).toBe(0);
    expect(g.rightDays).toEqual([{ d: '2026-12-23', n: 3 }]);
    expect(addRight(g, wrong('ADD_CARRY', 8), '2026-12-24')).toEqual(g);
  });

  it('whatever is played, no branch ever goes back (P2)', () => {
    let p = defaultProfile('p', 'kid', '2026-12-01T00:00:00.000Z');
    for (let r = 0; r < 60; r++) {
      const skill = SKILLS[r % SKILLS.length] as SkillId;
      const answers = r % 3 === 0 ? wrong(skill, 8) : [...right(skill, r % 9), ...wrong('ADD_CARRY', 2)];
      const now = new Date(Date.parse('2026-12-01T00:00:00Z') + r * 7 * 3_600_000).toISOString();
      const q =
        r % 4 === 0
          ? applyPartialRound(p, round(answers), now, KST)
          : applyRoundResult(p, round(answers), now, PLAYABLE, KST).profile;
      for (const s of SKILLS) expect(growthStage(q.grown[s])).toBeGreaterThanOrEqual(growthStage(p.grown[s]));
      p = q;
    }
  });

  it('a round tells which branches reached a new stage', () => {
    const before = { ...noGrowth(), ADD_CARRY: 8, SUB_BORROW: 29, MISSING_TERM: 3 };
    const after = { ...before, ADD_CARRY: 10, SUB_BORROW: 31, MISSING_TERM: 6, COMPOSE_10: 1 };
    expect(newGrowth(before, after)).toEqual([
      { skill: 'COMPOSE_10', stage: 1 },
      { skill: 'ADD_CARRY', stage: 2 },
      { skill: 'SUB_BORROW', stage: 3 },
    ]);
    const o = applyRoundResult(
      defaultProfile('p', 'kid', '2026-12-23T00:00:00.000Z'),
      round(right('ADD_CARRY', 8)),
      '2026-12-23T01:00:00.000Z',
      PLAYABLE,
      KST,
    );
    expect(o.newGrowth).toEqual([{ skill: 'ADD_CARRY', stage: 1 }]);
    expect(o.beatLastWeek).toBeUndefined();
  });

  it('the branches are the skills the stages really ask: none can stay bare for ever', () => {
    const seen = new Set<SkillId>();
    for (const m of MODULES as readonly Any[])
      for (const step of [1, 2, 3] as const)
        for (let seed = 0; seed < 3; seed++) {
          let s = m.rules.init(`tree-${m.id}-${step}-${seed}`, 'A2', { step, term: '1-2' });
          for (let tick = 1; s.phase !== 'done' && tick < 40_000; tick++)
            s = m.rules.step(s, { tick, actions: m.phases[s.phase]?.input ? m.solution(s) : [] });
          for (const a of m.rules.summary(s).answers) seen.add(a.skill);
        }
    const tree = growthSkills('1-2', noGrowth());
    // asked only on the fourth island: their branch comes with its first leaf, not bare before the island opens
    const late: readonly SkillId[] = ['RELATION', 'WORD'];
    expect([...seen].filter((s) => !tree.includes(s) && !late.includes(s))).toEqual([]);
    for (const s of late) expect(growthSkills('1-2', { ...noGrowth(), [s]: 1 })).toContain(s);
    expect(tree.filter((s) => !seen.has(s))).toEqual([]);
  });

  it('a skill that already grew keeps its branch whatever the term', () => {
    expect(growthSkills('1-2', noGrowth())).not.toContain('WORD');
    expect(growthSkills('1-2', { ...noGrowth(), WORD: 1 })).toContain('WORD');
    for (const s of SKILLS) expect(ko.skills[s]).toBeTruthy();
  });
});

describe('[A2] 지난주의 나: 자기 자신하고만, 정확하게', () => {
  it('a week starts on Monday, across a new year too', () => {
    expect(weekStart('2026-12-21')).toBe('2026-12-21'); // Monday
    expect(weekStart('2026-12-27')).toBe('2026-12-21'); // Sunday
    expect(weekStart('2026-12-28')).toBe('2026-12-28');
    expect(weekStart('2027-01-03')).toBe('2026-12-28');
  });

  it('counts this week and last week, and nothing older or later', () => {
    const days: DayCount[] = [
      { d: '2026-12-13', n: 100 }, // Sunday two weeks ago
      { d: '2026-12-14', n: 4 },
      { d: '2026-12-20', n: 6 }, // last Sunday
      { d: '2026-12-21', n: 5 }, // this Monday
      { d: '2026-12-23', n: 12 },
      { d: '2026-12-28', n: 50 }, // a clock once set ahead
    ];
    expect(weekCompare(days, '2026-12-23')).toEqual({ now: 17, last: 10, more: 7 });
    expect(weekCompare(days, '2027-01-01')).toEqual({ now: 50, last: 17, more: 33 });
  });

  it('never tells a shortfall: equal, fewer or no last week give no comparison', () => {
    const last = { d: '2026-12-15', n: 10 };
    expect(weekCompare([last, { d: '2026-12-22', n: 10 }], '2026-12-23').more).toBe(0);
    expect(weekCompare([last, { d: '2026-12-22', n: 3 }], '2026-12-23')).toEqual({
      now: 3,
      last: 10,
      more: 0,
    });
    expect(weekCompare([{ d: '2026-12-22', n: 3 }], '2026-12-23')).toEqual({ now: 3, last: 0, more: 0 });
  });

  it('a round belongs to the child’s own local day: Sunday 23:59 and Monday 00:00 in Korea', () => {
    const p0 = defaultProfile('p', 'kid', '2026-12-01T00:00:00.000Z');
    const p1 = applyRoundResult(p0, round(right('ADD_CARRY', 5)), '2026-12-20T14:59:00.000Z', PLAYABLE, KST);
    const p2 = applyPartialRound(p1.profile, round(right('ADD_CARRY', 2)), '2026-12-20T15:00:00.000Z', KST);
    expect(p2.rightDays).toEqual([
      { d: '2026-12-20', n: 5 },
      { d: '2026-12-21', n: 2 },
    ]);
    expect(weekCompare(p2.rightDays, '2026-12-21')).toEqual({ now: 2, last: 5, more: 0 });
  });

  it('says it in the round that passes last week, by the true difference, and only once', () => {
    let p = defaultProfile('p', 'kid', '2026-12-01T00:00:00.000Z');
    p = { ...p, rightDays: [{ d: '2026-12-16', n: 10 }] };
    const play = (n: number) => {
      const o = applyRoundResult(p, round(right('ADD_CARRY', n)), '2026-12-23T03:00:00.000Z', PLAYABLE, KST);
      p = o.profile;
      return o.beatLastWeek;
    };
    expect([play(8), play(2), play(3), play(8)]).toEqual([undefined, undefined, 3, undefined]);
    expect(weekCompare(p.rightDays, '2026-12-23').more).toBe(11);
  });

  it('600 right answers in one day are all counted, past the 500 kept answers', () => {
    let p = defaultProfile('p', 'kid', '2026-12-01T00:00:00.000Z');
    for (let i = 0; i < 75; i++)
      p = applyRoundResult(
        p,
        round(right('ADD_CARRY', 8)),
        '2026-12-16T03:00:00.000Z',
        PLAYABLE,
        KST,
      ).profile;
    expect(p.history).toHaveLength(HISTORY_LIMIT);
    expect(weekCompare(p.rightDays, '2026-12-23').last).toBe(600);
    expect(p.grown.ADD_CARRY).toBe(600);
  });

  it('keeps the newest play days only, always enough for two weeks', () => {
    let g = empty();
    const day = (i: number) => new Date(Date.parse('2026-11-01T00:00:00Z') + i * 86_400_000);
    for (let i = 0; i < 60; i++) g = addRight(g, right('ADD_CARRY', 1), day(i).toISOString().slice(0, 10));
    expect(g.rightDays).toHaveLength(BALANCE.growth.keepDays);
    expect(BALANCE.growth.keepDays).toBeGreaterThanOrEqual(14);
    expect(g.grown.ADD_CARRY).toBe(60);
  });
});

describe('[A2] 옛 저장에서 나무 채우기', () => {
  it('counts the kept right answers by skill and local day; an old fruit stays a fruit', () => {
    const g = seedGrowth(
      [
        { skill: 'ADD_CARRY', correct: true, at: '2026-12-20T15:00:00.000Z' },
        { skill: 'ADD_CARRY', correct: true, at: '2026-12-20T14:00:00.000Z' },
        { skill: 'ADD_CARRY', correct: false, at: '2026-12-20T14:00:00.000Z' },
        { skill: 'nope', correct: true, at: '2026-12-20T14:00:00.000Z' },
        { skill: 'WORD', correct: true, at: 'broken' },
        null,
      ],
      { SUB_BORROW: 0.9, ADD_CARRY: 0.4, WORD: 'x' },
      KST,
    );
    expect(g.grown.ADD_CARRY).toBe(2);
    expect(growthStage(g.grown.SUB_BORROW)).toBe(3);
    expect(g.grown.WORD).toBe(0);
    expect(g.rightDays).toEqual([
      { d: '2026-12-20', n: 1 },
      { d: '2026-12-21', n: 1 },
    ]);
    expect(seedGrowth(undefined, undefined, 0)).toEqual(empty());
  });
});
