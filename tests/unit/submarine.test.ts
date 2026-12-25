import { describe, expect, it } from 'vitest';
import { CARRY_AFTER_STREAK } from '../../src/domain/edu/steps';
import { submarineGoal, submarineModule } from '../../src/stages/submarine/index';
import {
  DIVE_TICKS,
  initSubmarine,
  isClose,
  KEY_ID,
  LIGHT_ID,
  SILLY_TICKS,
  type SubAction,
  type SubPuzzle,
  type SubState,
  solveDepth,
  stepSubmarine,
  subPlan,
} from '../../src/stages/submarine/rules';

const act = (s: SubState, ...actions: SubAction[]) => stepSubmarine(s, { tick: 0, actions });
const wait = (s: SubState, n: number) => {
  let x = s;
  for (let i = 0; i < n; i++) x = act(x);
  return x;
};
const shape = (p: SubPuzzle) =>
  p.op === '+'
    ? (p.a % 10) + (p.b % 10) >= 10 && p.answer >= 100
    : p.a % 10 < p.b % 10 && p.a >= 100 && p.answer < 100;

describe('[V3 5.2] 잠수함 깊이 규칙', () => {
  const place: number[] = [];
  it('every puzzle: three lamps in order, exactly one close, the answer inside the sea, the plan gets there', () => {
    for (const [step, term] of [
      [1, '1-2'],
      [2, '1-2'],
      [3, '2-1'],
      [4, '2-1'],
      [4, '2-2'],
    ] as const)
      for (let seed = 0; seed < 8; seed++) {
        let s = initSubmarine(`f${seed}`, 'A2', { step, term });
        let last: SubPuzzle | null = null;
        for (let i = 0; i < 20_000 && s.phase !== 'done'; i++) {
          const p = s.puzzle as SubPuzzle;
          if (p !== last) {
            last = p;
            expect(solveDepth(p)).toBe(p.answer);
            expect(p.lamps).toHaveLength(3);
            expect(new Set(p.lamps).size).toBe(3);
            expect([...p.lamps].sort((x, y) => x - y)).toEqual(p.lamps);
            expect(
              p.lamps.filter((l) => isClose(p, l)),
              `${p.answer}: ${p.lamps}`,
            ).toHaveLength(1);
            expect(p.answer).toBeLessThanOrEqual(p.floor);
            // ④: a sum past 100 first, two carries (and their inverses) on a roll; no 102 + 89, no 103 − 68
            if (step === 4) {
              const roll = s.core.streak >= CARRY_AFTER_STREAK;
              expect(shape(p), `${p.a}${p.op}${p.b}`).toBe(roll);
              expect(p.b).toBeLessThan(100);
              if (p.op === '+') expect(p.a).toBeLessThan(100);
              else expect(Math.floor(p.a / 10) % 10).toBeGreaterThan(0);
            }
            place.push(p.lamps.findIndex((l) => isClose(p, l)));
            expect(submarineGoal(s)).toContain('?');
          }
          s = act(s, ...subPlan(s));
        }
        expect(s.phase).toBe('done');
        expect(s.core.wrong).toBe(0);
        expect(s.close).toBe(8);
      }
  });

  it('the close lamp stands first, in the middle and last: no place is the safe guess', () => {
    for (const at of [0, 1, 2]) {
      const share = place.filter((x) => x === at).length / place.length;
      expect(share, `place ${at}`).toBeGreaterThan(0.2);
      expect(share, `place ${at}`).toBeLessThan(0.5);
    }
  });

  it('a far estimate is no miss; a wrong light keeps the submarine where it is', () => {
    let s = initSubmarine('w', 'A2', { step: 3 });
    const p = s.puzzle as SubPuzzle;
    const far = p.lamps.findIndex((l) => !isClose(p, l));
    s = act(s, { t: 'lamp', id: far });
    expect([s.phase, s.close, s.core.wrong]).toEqual(['dive', 0, 0]);
    s = wait(s, DIVE_TICKS);
    const { coins } = s.core;
    s = act(s, { t: 'press', id: LIGHT_ID });
    expect([s.phase, s.lastWrong?.value]).toEqual(['silly', p.lamps[far]]);
    s = wait(s, SILLY_TICKS);
    expect([s.phase, s.depth, s.core.coins]).toEqual(['play', p.lamps[far], coins]);
    s = act(s, ...subPlan(s));
    expect(s.phase).toBe('found');
    expect(submarineGoal(s)).toContain(String(p.answer));
  });

  it('the submarine stays between the surface and the bottom', () => {
    let s = initSubmarine('b', 'A2', { step: 1 });
    s = wait(act(s, { t: 'lamp', id: 0 }), DIVE_TICKS);
    s = act(s, ...Array.from({ length: 9 }, (): SubAction => ({ t: 'press', id: KEY_ID })));
    expect(s.depth).toBeGreaterThanOrEqual(0);
    expect(s.bumps).toBeGreaterThan(0); // a key that cannot go further still answers
    s = act(s, ...Array.from({ length: 9 }, (): SubAction => ({ t: 'press', id: KEY_ID + 3 })));
    expect(s.depth).toBeLessThanOrEqual((s.puzzle as SubPuzzle).floor);
    expect(submarineModule.hud(s).primary).toBeTruthy();
  });
});
