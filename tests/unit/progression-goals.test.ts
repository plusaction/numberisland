import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/domain/balance';
import { MAP_COUNT } from '../../src/domain/maps';
import { type AnswerLog, defaultProfile, type Profile } from '../../src/domain/profile';
import { nextGoal, pickAchievement, rankFor } from '../../src/domain/progression/progression';
import { PLAYABLE, type RoundResult, type StageId } from '../../src/domain/stage/types';

const NOW = '2026-12-20T03:00:00.000Z';
const fresh = (): Profile => defaultProfile('p', '나', NOW);

const round = (over: Partial<RoundResult>): RoundResult =>
  ({
    stage: 'fishing',
    cleared: true,
    puzzles: 8,
    correct: 6,
    wrong: 2,
    hintsUsed: 1,
    stars: 2,
    coins: 12,
    answers: [],
    highlights: [],
    ...over,
  }) as RoundResult;

/** A profile where every playable stage has the given stars and plays. */
function played(stars: 0 | 1 | 2 | 3, plays = 1): Profile {
  const p = fresh();
  for (const s of PLAYABLE) p.stageStats[s] = { stars, plays, bestCorrect: 6 };
  return p;
}

const top = BALANCE.ranks[BALANCE.ranks.length - 1] as number;

describe('nextGoal — the result screen always points at one goal that is not met yet', () => {
  it('first: the next star of the stage just played', () => {
    const p = fresh();
    p.stageStats.fishing = { stars: 1, plays: 1, bestCorrect: 5 };
    expect(nextGoal(p, 'fishing', PLAYABLE)).toEqual({ kind: 'stars', stage: 'fishing', stars: 2 });
  });

  it('three stars here → a stage never played', () => {
    const p = played(3);
    const untried = PLAYABLE[3] as StageId;
    p.stageStats[untried] = { stars: 0, plays: 0, bestCorrect: 0 };
    expect(nextGoal(p, PLAYABLE[0] as StageId, PLAYABLE)).toEqual({ kind: 'tryStage', stage: untried });
  });

  it('all played → the next rank with the right trophy count', () => {
    const p = played(3);
    p.trophies.total = 45;
    const r = rankFor(45);
    expect(nextGoal(p, 'fishing', PLAYABLE)).toEqual({
      kind: 'rank',
      have: 45,
      need: BALANCE.ranks[r + 1],
      rank: r + 1,
    });
  });

  it('top rank → the next map to open, this stage first', () => {
    const p = played(3);
    p.trophies.total = top;
    p.maps.fishing = 2;
    expect(nextGoal(p, 'fishing', PLAYABLE)).toEqual({ kind: 'map', stage: 'fishing', map: 3 });
    p.maps.fishing = MAP_COUNT;
    const g = nextGoal(p, 'fishing', PLAYABLE);
    expect(g.kind).toBe('map');
    if (g.kind === 'map') {
      expect(g.stage).not.toBe('fishing');
      expect(g.map).toBe(p.maps[g.stage] + 1);
    }
  });

  it('everything done → "allDone", never a goal that is already met', () => {
    const p = played(3);
    p.trophies.total = top;
    for (const s of PLAYABLE) p.maps[s] = MAP_COUNT;
    expect(nextGoal(p, 'fishing', PLAYABLE)).toEqual({ kind: 'allDone' });
  });

  it('no returned goal is already met, across many profiles', () => {
    for (let stars = 0; stars <= 3; stars++)
      for (const trophies of [0, 30, 499, top])
        for (const maps of [1, 3, MAP_COUNT]) {
          const p = played(stars as 0 | 1 | 2 | 3);
          p.trophies.total = trophies;
          for (const s of PLAYABLE) p.maps[s] = maps;
          const g = nextGoal(p, 'castle', PLAYABLE);
          if (g.kind === 'stars') expect(g.stars).toBeGreaterThan(p.stageStats[g.stage].stars);
          if (g.kind === 'rank') expect(g.need).toBeGreaterThan(g.have);
          if (g.kind === 'map') expect(g.map).toBeLessThanOrEqual(MAP_COUNT);
          if (g.kind === 'map') expect(g.map).toBeGreaterThan(p.maps[g.stage]);
          if (g.kind === 'tryStage') expect(p.stageStats[g.stage].plays).toBe(0);
        }
  });
});

const log = (stage: StageId, hints: number): AnswerLog => ({
  qid: 'q',
  skill: 'ADD_NOCARRY',
  level: 'A2',
  correct: true,
  hints,
  ms: 2000,
  given: 5,
  answer: 5,
  at: NOW,
  stage,
});

describe('pickAchievement — one "새로 해낸 것" line, in priority order', () => {
  it('a first skill beats everything', () => {
    const a = pickAchievement(fresh(), round({ stars: 3 }), ['ADD_NOCARRY'], 0, 1);
    expect(a).toEqual({ kind: 'firstSkill', skill: 'ADD_NOCARRY' });
  });

  it('first clear of a stage', () => {
    expect(pickAchievement(fresh(), round({}), [], 0, 0)).toEqual({ kind: 'firstClear', stage: 'fishing' });
  });

  it('more stars than before', () => {
    const p = played(1);
    expect(pickAchievement(p, round({ stars: 2 }), [], 0, 0)).toEqual({
      kind: 'moreStars',
      stage: 'fishing',
      stars: 2,
    });
  });

  it('rank up when stars did not grow', () => {
    const p = played(2);
    expect(pickAchievement(p, round({ stars: 2 }), [], 1, 2)).toEqual({ kind: 'rankUp', rank: 2 });
  });

  it('perfect: three stars and no wrong answer', () => {
    const p = played(3);
    expect(pickAchievement(p, round({ stars: 3, wrong: 0, correct: 8 }), [], 0, 0)).toEqual({
      kind: 'perfect',
    });
  });

  it('fewer hints than the last round of this stage', () => {
    const p = played(2);
    p.history = [log('fishing', 2), log('fishing', 2), log('bee', 9)];
    expect(pickAchievement(p, round({ hintsUsed: 1 }), [], 0, 0)).toEqual({ kind: 'fewerHints', diff: 3 });
  });

  it('more correct answers than the best so far', () => {
    const p = played(2);
    expect(pickAchievement(p, round({ correct: 7, hintsUsed: 1 }), [], 0, 0)).toEqual({
      kind: 'moreCorrect',
      diff: 1,
    });
  });

  it('otherwise "effort" with the correct count — never a scolding line (P2)', () => {
    const p = played(2);
    expect(pickAchievement(p, round({ correct: 3, cleared: false, stars: 0 }), [], 0, 0)).toEqual({
      kind: 'effort',
      correct: 3,
    });
  });
});
