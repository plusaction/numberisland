import { describe, expect, it } from 'vitest';
import { CURRICULUM, type TermSetting } from '../../src/domain/curriculum/curriculum';
import { generateQuestion } from '../../src/domain/edu/generate';
import { strategyLine } from '../../src/domain/edu/hints';
import { borrowsAcrossZero, type NumberStep } from '../../src/domain/edu/steps';
import { carries, threeTermQuestion } from '../../src/domain/edu/three';
import type { Question } from '../../src/domain/edu/types';
import { createRng } from '../../src/domain/rng/rng';
import { STAGE_STEP_CAP, type StageId } from '../../src/domain/stage/types';
import { type Any, MODULES } from '../replay/stage-noise';

/** Left-to-right value of "27 + 3" / "9 − 2 − 1". */
const value = (t: string) =>
  (t.replaceAll('−', '-').match(/[+-]?\s*\d+/g) ?? []).reduce((a, n) => a + Number(n.replace(/\s/g, '')), 0);

/** Plays rounds by the stage's own solution and hands every new question and state to `see`. */
function play(m: Any, term: TermSetting, step: NumberStep, runs: number, see: (q: Question, s: Any) => void) {
  for (let run = 0; run < runs; run++) {
    let s = m.rules.init(`cr-${run}`, 'A3', { term, step });
    let last = '';
    for (let tick = 1; tick < 40000 && s.phase !== 'done'; tick++) {
      const q = s.core.asked?.question as Question | undefined;
      const key = `${s.core.index}|${q?.id}`;
      if (q && key !== last) see(q, s);
      last = key;
      const go = m.phases[s.phase]?.input && tick % 5 === 0;
      s = m.rules.step(s, { tick, actions: go ? m.solution(s) : [] });
    }
  }
}
const mod = (id: string) => (MODULES as readonly Any[]).find((m) => m.id === id);

describe('[E4] 힌트 2단계의 식은 늘 참이고, 끝까지 하면 답이 나온다', () => {
  const lines = (q: Question) => {
    const h = q.hintPlan[1];
    if (h?.kind !== 'strategy') throw new Error('no strategy');
    return { h, line: strategyLine(q, h) };
  };
  const check = (q: Question) => {
    const { h, line } = lines(q);
    for (const eq of line.split('→').filter((p) => p.includes('=') && !p.includes('?'))) {
      const [l = '', r = ''] = eq.split('=');
      expect(value(l), `${q.id}: ${line}`).toBe(value(r));
    }
    // the last step (or all the places together) comes to the answer
    if (q.form !== 'EXPR' || ['JUMP_STEP', 'GROUP_SAME'].includes(h.strategy)) return;
    const end = line.split('→').at(-1) ?? '';
    if (h.strategy === 'COUNT_ON') {
      const hops = line.split('→').map(Number);
      expect([q.result, q.operands[0], q.operands[1]], line).toContain(hops.at(-1));
    } else if (!end.includes('=')) {
      const sum = end.split('·').reduce((a, p) => a + value(p), 0);
      expect(sum, `${q.operands} ${q.ops}: ${line}`).toBe(q.result);
    }
  };
  it('every level of the curriculum', () => {
    for (const level of CURRICULUM) {
      const rng = createRng(`h2-${level.id}`);
      for (let i = 0; i < 300; i++) check(generateQuestion({ level: level.id, rng }));
    }
  });
  it('three numbers: the pair of ten goes first; a take-away from the left', () => {
    const rng = createRng('h2-three');
    for (const kind of ['ten', 'plain', 'minus'] as const)
      for (let i = 0; i < 80; i++) {
        const q = threeTermQuestion({ kind, step: 1, term: '1-2', rng, avoid: [], gentle: false });
        if (!q) continue;
        check(q);
        if (kind === 'ten') expect(lines(q).line).toContain('= 10 → 10 +');
      }
  });
});

describe('[E1] 화면에 있는 것만으로 풀 수 있다', () => {
  it('🐠 the right number always hangs on one of the three gates', () => {
    for (const [term, step] of [
      ['1-2', 1],
      ['1-2', 2],
      ['2-1', 3],
      ['2-1', 4],
      ['2-2', 5],
    ] as const)
      play(mod('shoal'), term, step, 12, (_q, s) => {
        const p = s.puzzle;
        expect(p.answers.length).toBeLessThanOrEqual(3);
        expect(p.answers.some((a: Any) => a.value === p.answer)).toBe(true);
        expect(p.sentences.length).toBeLessThanOrEqual(3);
      });
  });
  it('🃏 no card and no sum of the monster has more digits than the step', () => {
    for (const step of [1, 2, 3] as const)
      play(mod('cardbattle'), '1-2', step, 40, (_q, s) => {
        const d = s.duel;
        for (const v of [...d.hand, ...d.botHand, d.bot.result, d.target]) expect(v).toBeLessThanOrEqual(99);
      });
  });
});

describe('[E1] 진도 밖의 계산이 몰래 들어오지 않는다', () => {
  it('grade 1: three numbers keep one sign, and pass nine only with a pair of ten', () => {
    for (const m of MODULES as readonly Any[])
      play(m, '1-2', 1, 2, (q) => {
        if (q.operands.length !== 3) return;
        const text = `${m.id}: ${q.operands} ${q.ops}`;
        expect(new Set(q.ops).size, text).toBe(1);
        const [a = 0, b = 0, c = 0] = q.operands;
        if (q.ops[0] === '+' && q.result > 9) expect([a + b, b + c, a + c], text).toContain(10);
      });
  });
  it('no borrowing through an empty tens place (103 − 66)', () => {
    for (const m of MODULES as readonly Any[])
      play(m, '2-2', Math.min(4, STAGE_STEP_CAP[m.id as StageId]) as NumberStep, 2, (q) => {
        if (q.operands.length === 2 && q.ops[0] === '-')
          expect(borrowsAcrossZero(q.operands[0] ?? 0, q.operands[1] ?? 0), `${m.id}: ${q.operands}`).toBe(
            false,
          );
      });
  });
  it('🫧 ⚖️ the other side of a question without carrying carries nothing either', () => {
    const easy = (q: Question) => q.skill === 'ADD_NOCARRY' || q.skill === 'SUB_NOBORROW';
    for (const step of [1, 2, 3] as const) {
      play(mod('bubble'), '1-2', step, 12, (q, s) => {
        if (!easy(q)) return;
        for (const x of s.puzzle.sides)
          if (x.op) expect(carries(x.a, x.op, x.b), `${x.a}${x.op}${x.b}`).toBe(false);
      });
      let odd = 0;
      let all = 0;
      play(mod('scale'), '1-2', step, 12, (q, s) => {
        if (!easy(q)) return;
        const p = s.puzzle;
        all++;
        if (carries(p.op === '+' ? p.a + p.b : p.a - p.b, '-', p.c)) odd++;
      });
      expect(odd / Math.max(1, all), `step ${step}`).toBeLessThan(0.03); // 20 = 13 + □ has no other way
    }
  });
});
