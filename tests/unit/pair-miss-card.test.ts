import { describe, expect, it } from 'vitest';
import { createRng } from '../../src/domain/rng/rng';
import { type Any, MODULES, noise } from '../replay/stage-noise';

/**
 * Where the child picks the parts (goal 5: which two?), the miss card may only show "made vs goal" and a
 * one-line cue. A `tag` would draw the puzzle's own sum, and with it the very parts to pick (D118).
 */
describe('[E3] 짝 찾기 놀이의 오답 카드는 답을 보여 주지 않음', () => {
  it('no pair game names a miss with a card that draws its sum', () => {
    let misses = 0;
    let named = 0;
    const leaks: string[] = [];
    for (const m of MODULES as readonly Any[])
      for (const [term, step] of [
        ['1-2', 1],
        ['1-2', 2],
        ['2-1', 3],
        ['2-2', 3],
      ] as const)
        for (let r = 0; r < 12; r++) {
          const seed = `pair-miss-${m.id}-${step}-${r}`;
          const rng = createRng(seed);
          let s = m.rules.init(seed, 'A3', { term, step });
          let wrong = 0;
          for (let tick = 1; tick < 4000 && s.phase !== 'done'; tick++) {
            const open = m.phases[s.phase]?.input && tick % 4 === 0;
            const acts = open ? (rng.chance(0.6) ? (noise[m.id]?.(s, rng, m) ?? []) : m.solution(s)) : [];
            s = m.rules.step(s, { tick, actions: acts });
            if (s.core.wrong <= wrong) continue;
            wrong = s.core.wrong;
            const hud = m.hud(s);
            if (hud.hintMode !== 'pair' || !hud.wrong) continue;
            misses++;
            if (hud.wrong.slip) named++;
            if (hud.wrong.tag) leaks.push(`${m.id} ${hud.wrong.made} → ${hud.target}: ${hud.wrong.tag}`);
          }
        }
    expect(leaks).toEqual([]);
    expect(misses).toBeGreaterThan(50);
    expect(named).toBeGreaterThan(5);
  });
});
