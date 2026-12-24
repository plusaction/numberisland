import { describe, expect, it } from 'vitest';
import { slimeModule } from '../../src/stages/slime/index';
import { type SlimeState, slimeWay } from '../../src/stages/slime/rules';

const tray = (...v: number[]) => v.map((n, i) => ({ id: i, value: Math.abs(n), minus: n < 0, slot: i }));

/** Every number the hint asks for must be on the tray (v3 review: 56 of 147 two-digit sums sent the child to a missing one). */
describe('[E4] 슬라임 힌트는 쟁반에 있는 수로만', () => {
  it('two that make it, else three, else nothing', () => {
    expect(slimeWay(92, tray(65, 21, 6, 8, -1))).toEqual({ op: '+', three: '★ + ★ + ★' });
    expect(slimeWay(12, tray(5, 7, 3))).toEqual({ op: '+' });
    expect(slimeWay(9, tray(28, -19, 4))).toEqual({ op: '-' });
    expect(slimeWay(10, tray(9, 4, -3))).toEqual({ op: '+', three: '★ + ★ − ★' });
    expect(slimeWay(2, tray(9, -4, -3))).toEqual({ op: '-', three: '★ − ★ − ★' });
    expect(slimeWay(50, tray(1, 2, 3))).toBeNull();
  });

  for (const [term, step] of [
    ['1-2', 1],
    ['1-2', 2],
    ['2-1', 1],
    ['2-1', 2],
    ['2-1', 3],
    ['2-2', 5],
  ] as const)
    it(`${term} ${step}단계: 처음 쟁반에서 늘 맞는 길을 말함`, () => {
      let puzzles = 0;
      for (let r = 0; r < 12; r++) {
        let s: SlimeState = slimeModule.rules.init(`hint${r}`, 'A3', { term, step });
        let last = -1;
        for (let k = 1; k < 6000 && s.phase !== 'done'; k++) {
          if (s.puzzle && s.phase === 'play' && s.core.index !== last) {
            last = s.core.index;
            puzzles++;
            const way = slimeWay(s.puzzle.target, s.slimes);
            const hud = slimeModule.hud(s);
            expect(
              way,
              `${s.puzzle.target}: ${s.slimes.map((x) => (x.minus ? -x.value : x.value))}`,
            ).not.toBeNull();
            expect(hud.pairOp).toBe(way?.op);
            expect(hud.pairWay).toBe(way?.three);
          }
          s = slimeModule.rules.step(s, {
            tick: k,
            actions: s.phase === 'play' ? slimeModule.solution(s) : [],
          });
        }
      }
      expect(puzzles).toBeGreaterThan(50);
    });
});
