import { describe, expect, it } from 'vitest';
import { CARRY_AFTER_STREAK, fitsStep } from '../../src/domain/edu/steps';
import { ko } from '../../src/i18n/ko';
import { shellsGoal, shellsModule } from '../../src/stages/shells/index';
import {
  FIRST_TICKS,
  familyOf,
  initShells,
  type ShellsAction,
  type ShellsPuzzle,
  type ShellsState,
  SPIT_TICKS,
  shellsPlan,
  solveShells,
  stepShells,
  TWICE_TICKS,
} from '../../src/stages/shells/rules';

const act = (s: ShellsState, ...actions: ShellsAction[]) => stepShells(s, { tick: 0, actions });
const wait = (s: ShellsState, n: number) => {
  let x = s;
  for (let i = 0; i < n; i++) x = act(x);
  return x;
};
const put = (s: ShellsState, nums: readonly number[]) =>
  act(s, ...nums.map((v): ShellsAction => ({ t: 'pearl', id: s.puzzle?.pearls.indexOf(v) ?? -1 })));

describe('[V3 5.2] 조개 가족 규칙', () => {
  it('8 + 5 = 13 → 13 − 5 = 8 and 13 − 8 = 5; 13 − 5 = 8 → 8 + 5 = 13 and 5 + 8 = 13', () => {
    const sub: ShellsPuzzle = { fact: { a: 8, op: '+', b: 5, c: 13 }, op: '-', pearls: [5, 13, 8] };
    expect(familyOf(sub)).toEqual([
      [13, 5, 8],
      [13, 8, 5],
    ]);
    expect(solveShells(sub)).toHaveLength(2);
    const add: ShellsPuzzle = { fact: { a: 13, op: '-', b: 5, c: 8 }, op: '+', pearls: [5, 13, 8] };
    expect(familyOf(add)).toEqual([
      [8, 5, 13],
      [5, 8, 13],
    ]);
    expect(solveShells(add)).toHaveLength(2);
  });

  it('every puzzle: a true fact in the step’s size, exactly two sentences, a look-alike pearl only on a roll', () => {
    for (const step of [1, 2, 3] as const)
      for (let seed = 0; seed < 10; seed++) {
        let s = initShells(`f${seed}`, 'A2', { step, term: '1-2' });
        let last: ShellsPuzzle | null = null;
        const ops = new Set<string>();
        let four = 0;
        for (let i = 0; i < 20_000 && s.phase !== 'done'; i++) {
          const p = s.puzzle as ShellsPuzzle;
          if (p !== last) {
            last = p;
            const { a, op, b, c } = p.fact;
            expect(op === '+' ? a + b : a - b).toBe(c);
            const q = s.core.asked?.question;
            expect(q && fitsStep(q, step), q?.id).toBe(true);
            expect(solveShells(p), p.pearls.join()).toHaveLength(2);
            expect(new Set(p.pearls).size).toBe(p.pearls.length);
            if (s.core.streak < CARRY_AFTER_STREAK) expect(p.pearls).toHaveLength(3);
            if (p.pearls.length === 4) four++;
            ops.add(p.op);
            expect(shellsGoal(s)).not.toContain('?');
          }
          s = act(s, ...shellsPlan(s));
        }
        expect(s.phase).toBe('done');
        expect(s.core.wrong).toBe(0);
        expect(s.families).toBe(8);
        expect([...ops].sort()).toEqual(['+', '-']);
        expect(four).toBeGreaterThan(0);
      }
  });

  it('not true: the pearls come back, the first sentence stays, nothing is lost', () => {
    let s = initShells('w', 'A2', { step: 2 });
    const p = s.puzzle as ShellsPuzzle;
    const [one, two] = familyOf(p) as unknown as [number[], number[]];
    s = put(s, one);
    expect(s.phase).toBe('first');
    s = wait(s, FIRST_TICKS);
    const { coins } = s.core;
    // the small number first
    s = put(s, [two[1] as number, two[0] as number, two[2] as number]);
    expect(s.phase).toBe('spit');
    expect(s.lastWrong?.tag).toBe('BORROW_REVERSED');
    s = wait(s, SPIT_TICKS);
    expect([s.phase, s.placed.length, s.made.length]).toEqual(['play', 0, 1]);
    expect(s.core.coins).toBe(coins);
    s = put(s, two);
    expect(s.phase).toBe('family');
    expect(s.families).toBe(0); // the mission counts families made in one go
  });

  it('the same sentence twice is never a miss; pearls can be taken back', () => {
    let s = initShells('t', 'A2', { step: 1 });
    const [one] = familyOf(s.puzzle as ShellsPuzzle) as unknown as [number[]];
    s = wait(put(s, one), FIRST_TICKS);
    s = put(s, one);
    expect(s.phase).toBe('twice');
    expect(s.core.wrong).toBe(0);
    expect(shellsModule.hud(s).say?.text).toBe(ko.stageHud.shellTwice);
    s = wait(s, TWICE_TICKS);
    s = put(s, one.slice(0, 2));
    expect(s.placed).toHaveLength(2);
    s = put(s, one.slice(0, 1)); // touched again: out it comes
    expect(s.placed).toHaveLength(1);
    s = act(s, { t: 'undo' });
    expect(s.placed).toHaveLength(0);
    // a stray start is taken back before the plan goes on
    s = put(s, [Math.min(...(s.puzzle as ShellsPuzzle).pearls)]);
    for (let i = 0; i < 6 && s.phase === 'play'; i++) s = act(s, ...shellsPlan(s));
    expect(s.phase).toBe('family');
  });

  it('hints of an addition family show additions', () => {
    let s = initShells('h', 'A2', { step: 2 });
    for (let i = 0; i < 20_000 && s.puzzle?.op !== '+'; i++) s = act(s, ...shellsPlan(s));
    const demo = s.core.asked?.question.hintPlan.find((h) => h.kind === 'demo');
    if (demo?.kind !== 'demo') throw new Error('demo');
    for (const e of [demo.example, demo.retry]) {
      expect(e.ops).toEqual(['+']);
      expect((e.operands[0] ?? 0) + (e.operands[1] ?? 0)).toBe(e.answer);
    }
  });
});
