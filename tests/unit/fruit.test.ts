import { describe, expect, it } from 'vitest';
import { fruitModule } from '../../src/stages/fruit/index';
import {
  type FruitState,
  initFruit,
  needsCrate,
  result,
  startCounter,
  stepFruit,
} from '../../src/stages/fruit/rules';

/** Play one puzzle by the solution, watching the counter. */
function solveOne(s0: FruitState) {
  let s = s0;
  let packs = 0;
  for (let tick = 1; tick < 2000; tick++) {
    if (s.phase === 'play' && s.puzzle) {
      expect(s.crates * 10 + s.loose).toBe(result(s.puzzle));
      expect(s.loose).toBeLessThan(10);
    }
    if (s.phase === 'pack') packs++;
    const acts = fruitModule.phases[s.phase]?.input ? fruitModule.solution(s) : [];
    const before = s.core.index;
    s = stepFruit(s, { tick, actions: acts });
    if (s.core.index !== before || s.phase === 'done') break;
  }
  return { s, packs };
}

describe('[D64] 과일 가게 10상자', () => {
  it('carry = one crate packed, borrow = one crate opened; the counter always shows the answer', () => {
    let carry = 0;
    let borrow = 0;
    for (const step of [1, 2, 3] as const)
      for (let seed = 0; seed < 12; seed++) {
        let s = initFruit(`fr-${step}-${seed}`, 'A1', { step });
        while (s.phase !== 'done') {
          const p = s.puzzle;
          if (!p) throw new Error('no puzzle');
          const { crates, loose } = startCounter(p);
          const need = needsCrate(p, crates, loose);
          const vals = p.tags.map((t) => t.value);
          expect(new Set(vals).size).toBe(vals.length);
          expect(vals.filter((v) => v === result(p))).toHaveLength(1);
          const out = solveOne(s);
          expect(out.packs > 0).toBe(need);
          if (need && p.op === '+') carry++;
          if (need && p.op === '-') borrow++;
          s = out.s;
        }
      }
    expect(carry).toBeGreaterThan(0);
    expect(borrow).toBeGreaterThan(0);
  });

  it('[V2 e2e] the 💡 opens while the order is still arriving (a press is never lost)', () => {
    let s = initFruit('fr-hint', 'A1', { step: 1 });
    for (let tick = 1; tick < 400 && s.phase !== 'arrive'; tick++) s = stepFruit(s, { tick, actions: [] });
    expect(s.phase).toBe('arrive');
    expect(s.core.asked).toBeTruthy();
    const h = stepFruit(s, { tick: 999, actions: [{ t: 'hint' }] });
    expect(h.core.puzzleHints).toBe(s.core.puzzleHints + 1);
  });
});
