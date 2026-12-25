import { describe, expect, it } from 'vitest';
import { fitsStep, type NumberStep } from '../../src/domain/edu/steps';
import { carries } from '../../src/domain/edu/three';
import type { Op } from '../../src/domain/edu/types';
import { beeModule } from '../../src/stages/bee/index';
import { bombModule } from '../../src/stages/bomb/index';
import { bubbleModule } from '../../src/stages/bubble/index';
import { cardModule } from '../../src/stages/cardbattle/index';
import { castleModule } from '../../src/stages/castle/index';
import { coinsModule } from '../../src/stages/coins/index';
import { elevatorModule } from '../../src/stages/elevator/index';
import { escapeModule } from '../../src/stages/escape/index';
import { fishingModule } from '../../src/stages/fishing/index';
import { frogModule } from '../../src/stages/frog/index';
import { fruitModule } from '../../src/stages/fruit/index';
import { kangarooModule } from '../../src/stages/kangaroo/index';
import { octopusModule } from '../../src/stages/octopus/index';
import { parcelModule } from '../../src/stages/parcel/index';
import { pizzaModule } from '../../src/stages/pizza/index';
import { raceModule } from '../../src/stages/race/index';
import { rocketModule } from '../../src/stages/rocket/index';
import { scaleModule } from '../../src/stages/scale/index';
import { shellsModule } from '../../src/stages/shells/index';
import { shoalModule } from '../../src/stages/shoal/index';
import { slimeModule } from '../../src/stages/slime/index';
import { submarineModule } from '../../src/stages/submarine/index';
import { trainModule } from '../../src/stages/train/index';
import { zombieModule } from '../../src/stages/zombie/index';

/** D61: the island's number step decides the shape of every number the child combines, in every stage. */
/** Carries by its skill's name, or by its numbers (a story, a family, three numbers in a row). */
const doesCarry = (q: { skill: string; operands: readonly number[]; ops: readonly string[] }): boolean => {
  if (q.skill === 'ADD_CARRY' || q.skill === 'SUB_BORROW') return true;
  const inSomePlace = (x: number, op: Op, y: number) =>
    [1, 10, 100, 1000].some((p) => carries(Math.floor(x / p), op, Math.floor(y / p)));
  let acc = q.operands[0] ?? 0;
  return q.ops.some((op, i) => {
    const y = q.operands[i + 1] ?? 0;
    const c = inSomePlace(acc, op === '-' ? '-' : '+', y);
    acc = op === '+' ? acc + y : acc - y;
    return c;
  });
};
/** Nothing to carry at ①: take-aways only, or families that stay within one digit. */
const PLAIN_AT_ONE: readonly string[] = ['zombie', 'rocket', 'shells'];
const MODULES = [
  ['fishing', fishingModule],
  ['bomb', bombModule],
  ['slime', slimeModule],
  ['escape', escapeModule],
  ['cardbattle', cardModule],
  ['pizza', pizzaModule],
  ['race', raceModule],
  ['zombie', zombieModule],
  ['frog', frogModule],
  ['scale', scaleModule],
  ['fruit', fruitModule],
  ['bubble', bubbleModule],
  ['train', trainModule],
  ['bee', beeModule],
  ['castle', castleModule],
  ['rocket', rocketModule],
  ['elevator', elevatorModule],
  ['coins', coinsModule],
  ['kangaroo', kangarooModule],
  ['parcel', parcelModule],
  ['octopus', octopusModule],
  ['shells', shellsModule],
  ['shoal', shoalModule],
  ['submarine', submarineModule],
] as const;

type Q = { operands: number[]; result: number; answer: number; skill: string; ops: string[] };

/** Play rounds by the solution, collecting every question asked (first try right = carrying can join in). */
function play(mod: unknown, step: NumberStep, seed: number, start = 'A1') {
  // biome-ignore lint/suspicious/noExplicitAny: heterogenous module list
  const m = mod as any;
  let s = m.rules.init(`step-${step}-${seed}`, start, { step });
  const asked: Q[] = [];
  let tick = 0;
  let last = '';
  while (s.phase !== 'done' && tick < 30_000) {
    const q = s.core.asked?.question as Q | undefined;
    const id = q ? `${s.core.index}:${q.operands.join(',')}:${q.ops.join('')}` : '';
    if (q && id !== last) {
      asked.push(q);
      last = id;
    }
    const acts = m.phases[s.phase]?.input ? m.solution(s) : [];
    s = m.rules.step(s, { tick: ++tick, actions: acts });
  }
  expect(s.phase).toBe('done');
  return asked;
}

for (const [name, mod] of MODULES) {
  describe(`[D61:${name}] 숫자 단계 ①②③`, () => {
    for (const step of [1, 2, 3] as const) {
      it(`step ${step}: every question has the step's shape, whatever the saved level`, () => {
        let carried = 0;
        let total = 0;
        for (let seed = 0; seed < 10; seed++) {
          for (const start of ['L0_1', 'A1', 'A4', 'A6']) {
            for (const q of play(mod, step, seed, start)) {
              total++;
              expect(
                fitsStep(q, step, THREE_TERM_STAGES.includes(name) ? '1-2' : undefined),
                `${name} ${start}/${seed}: ${q.operands.join(` ${q.ops[0]} `)}`,
              ).toBe(true);
              if (step === 1) expect(Math.max(...q.operands)).toBeLessThan(10);
              if (doesCarry(q)) carried++;
            }
          }
        }
        expect(total).toBeGreaterThan(0);
        // carrying joins in for a child who keeps answering right (not in step 1 subtraction-only stages)
        // families are 2-1 already: with a grade-1 term ③ keeps them without carrying (V3 5.3)
        const plain = (step === 1 && PLAIN_AT_ONE.includes(name)) || (step === 3 && name === 'shells');
        if (!plain) expect(carried, `${name} step ${step} carries`).toBeGreaterThan(0);
      });
    }
  });
}

import { maxStepForTerm, stageStep } from '../../src/domain/edu/steps';
import { STAGE_STEP_CAP, THREE_TERM_STAGES } from '../../src/domain/stage/types';

/** V2 7.1/7.2: grade 2 adds ④ three-digit and ⑤ four-digit — the stages built for them play them fully. */
for (const [name, mod] of MODULES) {
  if (STAGE_STEP_CAP[name] < 5) continue;
  describe(`[V2 7.2:${name}] 숫자 단계 ④⑤`, () => {
    for (const step of [4, 5] as const) {
      it(`step ${step}: every question has the step's size, rounds finish, carrying joins in`, () => {
        let carried = 0;
        let big = 0;
        for (let seed = 0; seed < 6; seed++) {
          for (const q of play(mod, step, seed)) {
            expect(fitsStep(q, step), `${name}/${seed}: ${q.operands.join(` ${q.ops[0]} `)}`).toBe(true);
            if (Math.max(...q.operands, q.result) >= (step === 4 ? 100 : 1000)) big++;
            if (doesCarry(q)) carried++;
          }
        }
        expect(big).toBeGreaterThan(0);
        expect(carried, `${name} step ${step} carries`).toBeGreaterThan(0);
      });
    }
  });
}

describe('[V2 7.1] 진도와 단계', () => {
  it('grade-1 terms stop at ③, 2-1 opens ④, 2-2 opens ⑤', () => {
    expect(maxStepForTerm('1-1')).toBe(3);
    expect(maxStepForTerm('1-2')).toBe(3);
    expect(maxStepForTerm('2-1')).toBe(4);
    expect(maxStepForTerm('2-2')).toBe(5);
  });
  it('a stage built up to ③ plays ③ when the island is on ④/⑤', () => {
    expect(stageStep(5, STAGE_STEP_CAP.fruit)).toBe(3);
    expect(stageStep(4, STAGE_STEP_CAP.race)).toBe(4);
    expect(stageStep(2, STAGE_STEP_CAP.fruit)).toBe(2);
  });
});

import { createRng } from '../../src/domain/rng/rng';
import { stepQuestion } from '../../src/stages/_shared/round';

/** V2 7.5 (curriculum check): ④ at term 2-1 stays in 2-1 — no C3 (three-digit − two-digit borrowing). */
describe('[V2 7.5] 단계 ④는 2-1 범위', () => {
  const usable = ['ADD_NOCARRY', 'ADD_CARRY', 'SUB_NOBORROW', 'SUB_BORROW', 'MISSING_TERM'] as const;
  const ask = (seed: number, streak: number, term: '2-1' | '2-2') =>
    stepQuestion({ streak, stage: 'fishing', term }, 4, createRng(`t-${seed}`), [], usable);
  it('2-1: no C-band level; the first question has no carrying; carrying joins on a roll', () => {
    let carried = 0;
    for (let seed = 0; seed < 200; seed++) {
      const first = ask(seed, 0, '2-1');
      expect(first.level.startsWith('C'), first.id).toBe(false);
      expect(['ADD_NOCARRY', 'SUB_NOBORROW']).toContain(first.skill);
      expect(fitsStep(first, 4)).toBe(true);
      const later = ask(seed, 5, '2-1');
      expect(later.level.startsWith('C'), later.id).toBe(false);
      if (later.skill !== first.skill && !['ADD_NOCARRY', 'SUB_NOBORROW'].includes(later.skill)) carried++;
    }
    expect(carried).toBeGreaterThan(40);
  });
  it('2-2: C3 joins in', () => {
    const levels = new Set(Array.from({ length: 200 }, (_, s) => ask(s, 5, '2-2').level));
    expect(levels.has('C3')).toBe(true);
  });
});
