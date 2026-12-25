import { describe, expect, it } from 'vitest';
import { LEVEL_IDS } from '../../src/domain/edu/types';
import { defaultProfile } from '../../src/domain/profile';
import { ceremonyFor } from '../../src/domain/progression/ceremony';
import { applyRoundResult } from '../../src/domain/progression/progression';
import { PLAYABLE, type RoundResult } from '../../src/domain/stage/types';

const NOW = '2026-12-23T03:00:00.000Z';
const [low, high] = [LEVEL_IDS[0], LEVEL_IDS[1]] as const;
const round = (over: Partial<RoundResult> = {}): RoundResult => ({
  stage: 'fishing',
  cleared: true,
  stars: 2,
  correct: 5,
  wrong: 1,
  hintsUsed: 0,
  puzzles: 8,
  highlights: [],
  coins: 0,
  answers: [],
  ...over,
});

describe('[A3] 세리머니 고르기', () => {
  it('a new course always gets its moment, whatever else the round did', () => {
    for (const a of [
      { kind: 'firstSkill', skill: 'ADD_CARRY' },
      { kind: 'moreStars', stage: 'fishing', stars: 3 },
      { kind: 'effort', correct: 3 },
    ] as const)
      expect(ceremonyFor(low, high, a, true)).toEqual({ kind: 'course' });
    // coming back to a course already reached is not a new one
    expect(ceremonyFor(high, low, { kind: 'effort', correct: 3 }, true)).toBeNull();
  });

  it('first success, then record; a record needs an earlier round; an ordinary round goes straight to the card', () => {
    const first = { kind: 'firstSkill', skill: 'ADD_CARRY' } as const;
    expect(ceremonyFor(low, low, first, false)).toEqual({ kind: 'first', skill: 'ADD_CARRY' });
    const more = { kind: 'moreStars', stage: 'fishing', stars: 2 } as const;
    expect(ceremonyFor(low, low, more, true)).toEqual({ kind: 'record', achievement: more });
    expect(ceremonyFor(low, low, more, false)).toBeNull();
    expect(ceremonyFor(low, low, { kind: 'effort', correct: 1 }, true)).toBeNull();
  });

  it('comes out of a finished round', () => {
    const p = defaultProfile('c', '달', NOW);
    p.adaptive.best = low;
    const best = { ...p.adaptive, best: high };
    const up = applyRoundResult(p, round({ adaptiveAfter: best }), NOW, PLAYABLE);
    expect(up.ceremony).toEqual({ kind: 'course' });
    // the same course again next round: no second moment
    const again = applyRoundResult(up.profile, round({ adaptiveAfter: best }), NOW, PLAYABLE);
    expect(again.ceremony).toBeNull();
    const record = applyRoundResult(again.profile, round({ stars: 3, wrong: 0 }), NOW, PLAYABLE);
    expect(record.ceremony?.kind).toBe('record');
  });
});
