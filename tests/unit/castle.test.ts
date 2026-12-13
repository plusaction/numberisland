import { describe, expect, it } from 'vitest';
import { castleGoal } from '../../src/stages/castle/index';
import {
  ADD_ONE,
  initCastle,
  moveBlock,
  solveCastle,
  stepCastle,
  TAKE_ONE,
  towerValue,
} from '../../src/stages/castle/rules';

describe('[D75] 블록 성 쌓기', () => {
  it('blocks bundle and break like carrying and borrowing; the tower stays within 0..99', () => {
    expect(moveBlock(2, 9, ADD_ONE)).toEqual({ tens: 3, ones: 0, kind: 'bundle' });
    expect(moveBlock(3, 0, TAKE_ONE)).toEqual({ tens: 2, ones: 9, kind: 'break' });
    expect(moveBlock(0, 0, TAKE_ONE).kind).toBe('none');
    expect(moveBlock(9, 9, ADD_ONE).kind).toBe('none');
  });

  it('the tower starts at the first number, the solution reaches the target, every step', () => {
    for (const step of [1, 2, 3] as const)
      for (let seed = 0; seed < 60; seed++) {
        let s = initCastle(`c-${step}-${seed}`, 'A1', { step });
        for (let k = 0; k < 4 && s.phase !== 'done'; k++) {
          const p = s.puzzle;
          const q = s.core.asked?.question;
          if (!p || !q) throw new Error('no puzzle');
          expect(towerValue(s)).toBe(p.start);
          expect(p.target).toBe(q.result);
          expect(castleGoal(s)).toContain('?');
          for (const a of solveCastle(s)) s = stepCastle(s, { tick: s.core.tick + 1, actions: [a] });
          expect(s.phase).toBe('raise');
          for (let i = 1; i < 400 && s.phase === 'raise'; i++)
            s = stepCastle(s, { tick: s.core.tick + 1, actions: [] });
        }
      }
  });

  it('a wrong 완성 keeps the blocks and tells the truth (P2)', () => {
    let s = initCastle('w', 'A1', { step: 2 });
    const p = s.puzzle;
    if (!p) throw new Error('no puzzle');
    s = stepCastle(s, { tick: 1, actions: [{ t: 'check' }] });
    expect(s.phase).toBe('tumble');
    expect(castleGoal(s)).toMatch(new RegExp(`= ${p.start}$`));
    const tens = s.tens;
    for (let i = 0; i < 200 && s.phase !== 'play'; i++) s = stepCastle(s, { tick: i + 2, actions: [] });
    expect(s.tens).toBe(tens);
    expect(s.puzzle).toBe(p);
  });
});
