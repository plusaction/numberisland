import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/domain/balance';
import { raceModule, turboNext } from '../../src/stages/race';

describe('[V3 7.3] race: the two turbo keys show only when there is something to choose', () => {
  const base = raceModule.rules.init('keys', 'A5', {});
  it('they come exactly before the turbo answer and go again', () => {
    const every = BALANCE.race.turboEvery;
    for (let streak = 0; streak < every * 3; streak++) {
      const s = { ...base, phase: 'play' as const, streak };
      const due = (streak + 1) % every === 0;
      expect(turboNext(s), String(streak)).toBe(due);
      expect(raceModule.hud(s).toggles?.length ?? 0).toBe(due ? 2 : 0);
    }
    expect(turboNext({ ...base, phase: 'finish' as const, streak: every - 1 })).toBe(false);
  });
});
