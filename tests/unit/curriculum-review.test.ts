import { describe, expect, it } from 'vitest';
import { CURRICULUM, type TermSetting } from '../../src/domain/curriculum/curriculum';
import { generateQuestion } from '../../src/domain/edu/generate';
import { countCarries, strategyFor, strategyLine } from '../../src/domain/edu/hints';
import { placementQuestion } from '../../src/domain/edu/placement';
import { borrowsAcrossZero, gradeOneThree, type NumberStep } from '../../src/domain/edu/steps';
import { carries, threeTermQuestion } from '../../src/domain/edu/three';
import type { Question } from '../../src/domain/edu/types';
import { createRng } from '../../src/domain/rng/rng';
import { STAGE_STEP_CAP, type StageId } from '../../src/domain/stage/types';
import { otherPair } from '../../src/stages/_shared/ways';
import { solveBee } from '../../src/stages/bee/rules';
import { type Any, MODULES } from '../replay/stage-noise';

/** Left-to-right value of "27 + 3" / "9 − 2 − 1". */
const value = (t: string) =>
  (t.replaceAll('−', '-').match(/[+-]?\s*\d+/g) ?? []).reduce((a, n) => a + Number(n.replace(/\s/g, '')), 0);

/** Plays rounds by the stage's own solution and hands every new question and state to `see`. */
function play(
  m: Any,
  term: TermSetting,
  step: NumberStep,
  runs: number,
  see: (q: Question, s: Any) => void,
  seed = 'cr',
) {
  for (let run = 0; run < runs; run++) {
    let s = m.rules.init(`${seed}-${run}`, 'A3', { term, step });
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
/** Term and island step as children really have them. */
const REAL: readonly [TermSetting, NumberStep][] = [
  ['1-2', 1],
  ['1-2', 2],
  ['1-2', 3],
  ['2-1', 4],
  ['2-2', 5],
];
const atMost = (m: Any, step: NumberStep) => Math.min(step, STAGE_STEP_CAP[m.id as StageId]) as NumberStep;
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
    if (q.form !== 'EXPR' || ['JUMP_STEP', 'GROUP_SAME', 'UNIT_COUNT'].includes(h.strategy)) return;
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
  it('every game, as its questions really come: true, and more than the question over again', () => {
    for (const m of MODULES as readonly Any[])
      for (const [term, step] of REAL)
        play(m, term, atMost(m, step), 2, (q) => {
          check(q);
          const { line } = lines(q);
          if (q.form !== 'EXPR' && q.form !== 'WORD') return;
          const sum = q.operands.map((v, i) => (i ? `${q.ops[i - 1] === '-' ? '−' : '+'} ${v}` : `${v}`));
          expect(line, m.id).not.toBe(sum.join(' '));
        });
  });
  it('the ones that went wrong before', () => {
    const say = (
      operands: number[],
      op: '+' | '-',
      skill: Question['skill'],
      form: Question['form'] = 'EXPR',
    ) => {
      const core = { skill, form, operands, ops: [op], answer: 0, result: 0 };
      return strategyLine(core, strategyFor(core));
    };
    expect(say([27, 5], '+', 'ADD_CARRY')).toBe('27 + 3 = 30 → 30 + 2');
    expect(say([30, 8], '-', 'SUB_BORROW')).toBe('10 − 8 = 2 → 20 + 2');
    expect(say([9, 6], '-', 'SUB_NOBORROW')).toBe('6 → 7 → 8 → 9');
    expect(say([10, 7], '-', 'SUB_BORROW')).toBe('7 → 8 → 9 → 10');
    expect(say([52, 35], '-', 'SUB_BORROW')).toBe('52 − 30 = 22 → 22 − 5');
    expect(say([115, 30], '-', 'SUB_BORROW')).toBe('110 − 30 = 80 → 80 + 5');
    expect(say([700, 100], '-', 'SUB_NOBORROW')).toBe('7 − 1 → □00');
    expect(say([340, 50], '+', 'ADD_NOCARRY')).toBe('34 + 5 → □0');
    expect(say([6, 8], '+', 'WORD', 'WORD')).toBe('8 + 2 = 10 → 10 + 4');
    expect(say([13, 7], '-', 'WORD', 'WORD')).toBe('13 − 3 − 4');
  });
  it('the worked example is no harder than the question: same signs, grade 1 three numbers, no 103 − 66', () => {
    for (const m of MODULES as readonly Any[])
      for (const [term, step] of REAL)
        play(m, term, atMost(m, step), 2, (q) => {
          const demo = q.hintPlan[3];
          if (demo?.kind !== 'demo') throw new Error('no demo');
          for (const ex of [demo.example, demo.retry]) {
            const text = `${m.id} ${q.operands} ${q.ops} → ${ex.operands} ${ex.ops}`;
            expect(ex.ops.join(), text).toBe(q.ops.join());
            expect(`${ex.operands}`, text).not.toBe(`${q.operands}`);
            expect(countCarries(ex), text).toBeLessThanOrEqual(countCarries(q));
            if (term === '1-2' && ex.operands.length === 3 && q.form === 'EXPR')
              expect(gradeOneThree({ ...ex, result: ex.answer }), text).toBe(true);
            if (ex.ops[0] === '-')
              expect(borrowsAcrossZero(ex.operands[0] ?? 0, ex.operands[1] ?? 0), text).toBe(false);
          }
        });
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

describe('[E7] 한 판에 같은 문제가 다시 나오지 않는다', () => {
  it.each((MODULES as readonly Any[]).map((m) => [m.id, m] as const))('%s', (_id, m) => {
    for (const [term, step] of REAL)
      for (let run = 0; run < 4; run++) {
        const keys: string[] = [];
        play(m, term, atMost(m, step), 1, (q) => keys.push(q.key), `e7-${run}`);
        expect(keys.length).toBeGreaterThan(2);
        expect(new Set(keys).size, `${term} ${step}: ${keys}`).toBe(keys.length);
      }
  });
});

describe('[E7] 판과 판 사이', () => {
  it.each((MODULES as readonly Any[]).map((m) => [m.id, m] as const))(
    '%s: the next round opens with new questions',
    (_id, m) => {
      for (const [term, step] of REAL) {
        let recent: string[] = [];
        let last: string[] = [];
        for (let run = 0; run < 4; run++) {
          const keys: string[] = [];
          let s = m.rules.init(`next-${run}`, 'A3', { step: atMost(m, step), term, recent });
          let seen = '';
          for (let k = 0; k < 4000 && s.phase !== 'done'; k++) {
            const q = s.core.asked?.question;
            if (q && `${s.core.index}` !== seen) {
              seen = `${s.core.index}`;
              keys.push(q.key);
            }
            const actions = m.phases[s.phase]?.input ? m.solution(s) : [];
            s = m.rules.step(s, { tick: k + 1, actions });
          }
          expect(new Set(keys).size, `${term} ${step}: ${keys}`).toBe(keys.length);
          const again = keys.filter((x) => last.includes(x)).length;
          expect(again, `${term} ${step} run ${run}: ${keys} after ${last}`).toBeLessThanOrEqual(
            step === 1 ? 2 : 0,
          );
          last = keys;
          recent = s.core.session.recentKeys;
        }
      }
    },
  );
});

describe('[E1] 배치 놀이도 같은 규칙', () => {
  it('no 6 + 5 − 1 and no 103 − 67 on the first screen', () => {
    const rng = createRng('placement');
    for (const level of ['A2', 'A3', 'A5', 'A6', 'B3', 'B4', 'B5', 'C3', 'C5'] as const)
      for (let i = 0; i < 1500; i++) {
        const q = placementQuestion(level, rng);
        if (q.form === 'EXPR' && q.operands.length === 3) expect(gradeOneThree(q), q.key).toBe(true);
        if (q.ops[0] === '-')
          expect(borrowsAcrossZero(q.operands[0] ?? 0, q.operands[1] ?? 0), q.key).toBe(false);
      }
  });
  it('step ④ without carrying is more than "+ 100"', () => {
    const rng = createRng('b1');
    const seen = new Set<string>();
    for (let i = 0; i < 400; i++)
      seen.add(generateQuestion({ level: 'B1', skill: 'ADD_NOCARRY', rng, forceSkill: true }).key);
    expect(seen.size).toBeGreaterThan(80); // it was 16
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
  it('🟢 grade 1: no slime puzzle needs three numbers past nine', () => {
    for (const step of [2, 3] as const)
      play(mod('slime'), '1-2', step, 12, (_q, s) => expect(s.par).toBeLessThanOrEqual(1));
  });
  it('no borrowing through an empty tens place (103 − 66)', () => {
    for (const m of MODULES as readonly Any[])
      play(m, '2-2', atMost(m, 4), 2, (q) => {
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

describe('[V3.1] 두 번째 답도 같은 교과 규칙을 지킨다', () => {
  const sum = (xs: readonly number[]) => ({
    operands: [...xs],
    ops: ['+', '+'] as ('+' | '-')[],
    result: xs.reduce((a, b) => a + b, 0),
  });
  it('tens stay tens, no more carries than asked, no 103 − 66', () => {
    const rng = createRng('pairs');
    let found = 0;
    for (const [a, b, op] of [
      [900, 500, '-'],
      [6600, 600, '-'],
      [100, 2900, '+'],
      [340, 270, '+'],
      [124, 36, '-'],
      [111, 79, '-'],
      [38, 24, '+'],
      [8, 5, '+'],
    ] as const)
      for (let i = 0; i < 200; i++) {
        const p = otherPair(a, b, op, rng, [a, b], 9999);
        if (!p) continue;
        found++;
        const text = `${a}${op}${b} → ${p}`;
        if (a % 10 === 0 && b % 10 === 0) expect([p[0] % 10, p[1] % 10], text).toEqual([0, 0]);
        expect(countCarries({ operands: p, ops: [op] }), text).toBeLessThanOrEqual(
          countCarries({ operands: [a, b], ops: [op] }),
        );
        if (op === '-') expect(borrowsAcrossZero(p[0], p[1]), text).toBe(false);
      }
    expect(found).toBeGreaterThan(1000);
  });
  it('🐝 grade 1: every set of three flowers past nine has a pair that makes ten', () => {
    let more = 0;
    play(mod('bee'), '1-2', 1, 40, (q, s) => {
      if (q.operands.length !== 3) return;
      const sets = solveBee(s.puzzle);
      if (sets.length > 1) more++;
      for (const set of sets) {
        const v = set.map((id) => s.puzzle.flowers.find((f: Any) => f.id === id).value as number);
        expect(gradeOneThree(sum(v)), `${q.operands} → ${v}`).toBe(true);
        expect(Math.max(...v)).toBeLessThan(10);
      }
    });
    expect(more).toBeGreaterThan(5);
  });
  it('⚖️ grade 1: two small weights next to the known one keep the same rule; never two carries', () => {
    let pairs = 0;
    for (const [term, step] of REAL.slice(0, 4))
      play(mod('scale'), term, step, 20, (q, s) => {
        const { c, weights } = s.puzzle;
        const d = q.result - c;
        weights.forEach((x: Any, i: number) => {
          for (const y of weights.slice(i + 1)) {
            if (x.value + y.value !== d) continue;
            pairs++;
            const v = [c, x.value, y.value] as number[];
            expect(countCarries(sum(v)), `${v}`).toBeLessThanOrEqual(1);
            if (term !== '1-2') continue;
            expect(gradeOneThree(sum(v)), `${q.operands} → ${v}`).toBe(true);
            expect(Math.max(...v)).toBeLessThan(10);
          }
        });
      });
    expect(pairs).toBeGreaterThan(20);
  });
});
