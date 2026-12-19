import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/domain/balance';
import { isBonus } from '../../src/stages/_shared/round';
import { MODULES } from './stage-noise';

describe('[V2 5.3] 보너스 문제 (정해진 자리, 확률 없음)', () => {
  it('is the 4th puzzle of a long round only', () => {
    expect(isBonus({ index: BALANCE.bonus.at, puzzles: 8 })).toBe(true);
    expect(isBonus({ index: BALANCE.bonus.at + 1, puzzles: 8 })).toBe(false);
    expect(isBonus({ index: BALANCE.bonus.at, puzzles: BALANCE.bonus.minPuzzles - 1 })).toBe(false);
  });

  for (const mod of MODULES) {
    const name = mod.id;
    it(`${name}: a round played through pays the bonus at most once, and only in long rounds`, () => {
      // biome-ignore lint/suspicious/noExplicitAny: heterogenous module list
      const m = mod as any;
      let s = m.rules.init(`bonus-${name}`, 'A1', { step: 2 });
      let tick = 0;
      while (s.phase !== 'done' && tick < 30_000) {
        const acts = m.phases[s.phase]?.input ? m.solution(s) : [];
        s = m.rules.step(s, { tick: ++tick, actions: acts });
      }
      expect(s.phase).toBe('done');
      const hl: string[] = s.core.highlights;
      const n = hl.filter((h) => h === 'bonus').length;
      expect(n).toBeLessThanOrEqual(1);
      if (s.core.puzzles >= BALANCE.bonus.minPuzzles && s.core.index > BALANCE.bonus.at) expect(n).toBe(1);
    });
  }
});
