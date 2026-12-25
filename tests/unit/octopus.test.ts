import { describe, expect, it } from 'vitest';
import { carries, pairQuestion, roundPair, threeTermQuestion } from '../../src/domain/edu/three';
import { createRng } from '../../src/domain/rng/rng';
import { octopusGoal, octopusModule } from '../../src/stages/octopus/index';
import {
  bestPair,
  INK_TICKS,
  initOctopus,
  JOIN_TICKS,
  type OctopusAction,
  type OctopusPuzzle,
  type OctopusState,
  octopusPlan,
  PLATE_ID,
  solveOctopus,
  stepOctopus,
  sumsFor,
} from '../../src/stages/octopus/rules';

const P = (a: number, b: number, c: number, ops: OctopusPuzzle['ops'], answer: number): OctopusPuzzle => ({
  operands: [a, b, c],
  ops,
  answer,
});
const act = (s: OctopusState, ...actions: OctopusAction[]) => stepOctopus(s, { tick: 0, actions });
const wait = (s: OctopusState, n: number) => {
  let x = s;
  for (let i = 0; i < n; i++) x = act(x);
  return x;
};
/** A round standing at a puzzle of the wanted kind. */
function at(kind: 'ten' | 'minus'): OctopusState {
  let s = initOctopus('oct', 'A2', { step: 1, term: '1-2' });
  for (let i = 0; i < 20_000; i++) {
    const p = s.puzzle as OctopusPuzzle;
    if (s.phase === 'pick' && p.ops.includes('-') === (kind === 'minus')) return s;
    s = act(s, ...octopusPlan(s).slice(0, 1));
  }
  throw new Error('no such puzzle');
}

describe('[V3 5.2] 문어 계산대 규칙', () => {
  it('8 + 5 + 2: any order works, the round pair is the clever start; a take-away goes from the left', () => {
    const ten = P(8, 5, 2, ['+', '+'], 15);
    expect(bestPair(ten)).toEqual([0, 2]);
    expect(solveOctopus(ten)).toEqual([
      [0, 1],
      [0, 2],
      [1, 2],
    ]);
    expect(sumsFor(ten, [2, 0])).toMatchObject({
      first: { made: 10 },
      last: { x: 10, op: '+', y: 5 },
      rest: 1,
    });
    const minus = P(9, 3, 4, ['-', '+'], 10);
    expect(solveOctopus(minus)).toEqual([[0, 1]]);
    expect(sumsFor(minus, [0, 1])).toMatchObject({
      first: { op: '-', made: 6 },
      last: { x: 6, op: '+', y: 4 },
    });
  });

  it('every puzzle of whole rounds is right, and no answer is written before the child gives it', () => {
    for (const [step, term] of [
      [1, '1-2'],
      [3, '1-2'],
      [2, '2-1'],
      [3, '2-1'],
      [3, '2-2'],
    ] as const)
      for (let seed = 0; seed < 8; seed++) {
        let s = initOctopus(`r${seed}`, 'A2', { step, term });
        const kinds: string[] = [];
        let last: OctopusPuzzle | null = null;
        for (let i = 0; i < 30_000 && s.phase !== 'done'; i++) {
          const p = s.puzzle as OctopusPuzzle;
          if (p !== last) {
            last = p;
            const [a, b, c] = p.operands;
            const x = p.ops[0] === '+' ? a + b : a - b;
            expect(p.ops[1] === '+' ? x + c : x - c).toBe(p.answer);
            expect(solveOctopus(p).length).toBeGreaterThan(0);
            kinds.push(p.ops.includes('-') ? 'minus' : roundPair(...sorted(p)) ? 'ten' : 'plain');
            const two = p.operands.filter((v) => v >= 10).length;
            expect(two, p.operands.join()).toBe(term === '1-2' ? 0 : step === 2 ? 1 : 2);
          }
          if (['pick', 'part', 'last'].includes(s.phase)) expect(octopusGoal(s)).toMatch(/= \?$/);
          if (s.sum) {
            expect(new Set(s.sum.plates).size).toBe(3);
            expect(s.sum.plates).toContain(s.sum.q.answer);
          }
          s = act(s, ...octopusPlan(s).slice(0, 1));
        }
        expect(s.phase).toBe('done');
        expect(s.core.wrong).toBe(0);
        // the mission "10 짝 2번 먼저" can always be done
        expect(kinds.filter((k) => k === 'ten').length, kinds.join()).toBeGreaterThanOrEqual(3);
        expect(s.tens).toBe(kinds.filter((k) => k === 'ten').length);
        expect(kinds).toContain('minus');
      }
  });

  it('touching the third basket too early is never a miss; the pair can be put back', () => {
    let s = act(at('minus'), { t: 'basket', id: 2 });
    expect(s.early).toBe(1);
    expect(s.picked).toEqual([]);
    expect(s.core.wrong).toBe(0);
    expect(octopusModule.hud(s).say?.text).toBe('앞에서부터!');
    s = act(s, { t: 'basket', id: 1 }, { t: 'basket', id: 0 });
    expect(s.phase).toBe('part');
    s = act(s, { t: 'undo' });
    expect([s.phase, s.picked.length, s.sum]).toEqual(['pick', 0, null]);
  });

  it('a wrong plate: ink, the same little sum again, that plate out of the way, nothing lost', () => {
    let s = act(at('ten'), { t: 'basket', id: 0 }, { t: 'basket', id: 1 });
    const { coins } = s.core;
    const wrong = s.sum?.plates.findIndex((v) => v !== s.sum?.q.answer) ?? -1;
    const key = s.sum?.q.key;
    s = act(s, { t: 'plate', id: PLATE_ID + wrong });
    expect(s.phase).toBe('ink');
    // the picture helps without giving the answer away
    expect(octopusModule.hud(s).wrong).not.toHaveProperty('made');
    s = wait(s, INK_TICKS);
    expect(s.phase).toBe('part');
    expect(s.sum?.q.key).toBe(key);
    expect(octopusModule.keyboard.targets(s)).toHaveLength(2);
    expect(s.core.coins).toBe(coins);
    s = act(s, ...octopusPlan(s));
    s = wait(s, JOIN_TICKS + 1);
    expect(s.phase).toBe('last');
  });

  it('gentle questions neither carry nor borrow on the way; the plan never repeats a recent sum', () => {
    const rng = createRng('gentle');
    const avoid: string[] = [];
    for (const kind of ['plain', 'minus'] as const)
      for (const [step, term] of [
        [1, '1-2'],
        [2, '2-1'],
        [3, '2-1'],
      ] as const)
        for (let i = 0; i < 20; i++) {
          const q = threeTermQuestion({ kind, step, term, rng, avoid: avoid.slice(-10), gentle: true });
          if (!q) throw new Error(`${kind} ${step}`);
          const [a = 0, b = 0, c = 0] = q.operands;
          const [o = '+', o2 = '+'] = q.ops;
          expect(carries(a, o, b), q.id).toBe(false);
          expect(carries(o === '+' ? a + b : a - b, o2, c), q.id).toBe(false);
          expect(avoid.slice(-10)).not.toContain(q.key);
          avoid.push(q.key);
        }
  });

  it('the little sum has its own hints and choices', () => {
    const rng = createRng('pair');
    for (const [x, op, y, v, skill] of [
      [8, '+', 2, 10, 'ADD_CARRY'],
      [10, '+', 5, 15, 'ADD_NOCARRY'],
      [37, '+', 26, 63, 'ADD_CARRY'],
      [52, '-', 8, 44, 'SUB_BORROW'],
      [9, '-', 3, 6, 'SUB_NOBORROW'],
    ] as const) {
      const q = pairQuestion(x, op, y, rng);
      expect([q.answer, q.skill, q.operands]).toEqual([v, skill, [x, y]]);
      expect(q.hintPlan).toHaveLength(4);
      expect(q.choices.map((c) => c.value)).toContain(v);
    }
  });
});

function sorted(p: OctopusPuzzle): [number, number] {
  const [i, j] = bestPair(p);
  return [p.operands[i] as number, p.operands[j] as number];
}
