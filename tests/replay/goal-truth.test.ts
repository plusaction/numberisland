import { describe, expect, it } from 'vitest';
import { createRng } from '../../src/domain/rng/rng';
import { type Any, MODULES, noise } from './stage-noise';

/** "🏁 54 + 3 = 57" → what each side comes to, or null while something is still open (? □ or no equals sign). */
function sides(goal: string): number[] | null {
  const text = goal
    .replaceAll('−', '-')
    .replace(/🎯.*$/u, '')
    .replace(/[^\d+\-=<>?□ ]/gu, ' ')
    .trim();
  if (/[?□<>]/.test(text) || !text.includes('=')) return null;
  const parts = text.split('=').map((p) => p.trim());
  if (parts.some((p) => !/^\d+(\s*[+-]\s*\d+)*$/.test(p))) return null;
  return parts.map((p) =>
    (p.match(/[+-]?\s*\d+/g) ?? []).reduce((a, n) => a + Number(n.replace(/\s/g, '')), 0),
  );
}

describe('[E3] 문제 칸은 틀린 식을 보여 주지 않는다 (마구 눌러도)', () => {
  it('reads a finished sentence', () => {
    expect(sides('💰 1 + 38 = 1')).toEqual([39, 1]);
    expect(sides('🐸 40 + 6 = ?')).toBeNull();
    expect(sides('⚖️ 54 + 2 = 4 + 52')).toEqual([56, 56]);
  });
  const quiet: string[] = [];
  it.each((MODULES as readonly Any[]).map((m) => [m.id, m] as const))('%s', (id, m) => {
    let seen = 0;
    for (const level of ['A3', 'B3', 'C2'])
      for (let run = 0; run < 3; run++) {
        const r = createRng(`truth-${id}-${level}-${run}`);
        let s = m.rules.init(`truth-${run}`, level, {});
        for (let tick = 1; tick < 6000 && s.phase !== 'done'; tick++) {
          const actions = tick % 12 === 0 ? (noise[id]?.(s, r, m) ?? []) : [];
          s = m.rules.step(s, { tick, actions });
          if (tick % 6 !== 1) continue;
          const goal = String(m.hud(s).goal ?? '');
          const v = sides(goal);
          if (!v) continue;
          seen++;
          expect(new Set(v).size, `${goal} (${s.phase})`).toBe(1);
        }
      }
    if (seen === 0) quiet.push(id);
  });
  it('…and nearly every game really had sentences to check', () => {
    // 🟢 shows a target (🎯 12), not a sentence
    expect(quiet).toEqual(['slime']);
  });
});
