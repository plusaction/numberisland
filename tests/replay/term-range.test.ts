import { describe, expect, it } from 'vitest';
import { type Any, MODULES } from './stage-noise';

/**
 * [E1] Played the way the game plays it (`StageScreen` passes the island step and the grown-up's term): a
 * 1-2 child on steps ①~③ never sees a number past 100 — not in the sentence, not among the choices
 * (adversarial re-score V2 9.3: race lanes showed 122 for 52 + 7).
 */
describe('[E1] 1-2 진도, 단계 ①~③: 문제와 보기 모두 100 이하', () => {
  for (const m of MODULES as readonly Any[]) {
    it(m.id, () => {
      const bad: string[] = [];
      for (const step of [1, 2, 3] as const)
        for (let seed = 0; seed < 6; seed++) {
          let s = m.rules.init(`tr-${m.id}-${step}-${seed}`, 'A2', { step, term: '1-2' });
          let last = '';
          for (let tick = 1; s.phase !== 'done' && tick < 40_000; tick++) {
            const q = s.core.asked?.question;
            if (q && q.id !== last) {
              last = q.id;
              const shown = [
                ...q.operands,
                q.answer,
                q.result,
                ...q.choices.map((c: { value: number }) => c.value),
              ];
              if (shown.some((v) => v > 100)) bad.push(`${q.id}: ${shown.join(',')}`);
            }
            const acts = m.phases[s.phase]?.input ? m.solution(s) : [];
            s = m.rules.step(s, { tick, actions: acts });
          }
        }
      expect(bad.slice(0, 3)).toEqual([]);
    });
  }
});
