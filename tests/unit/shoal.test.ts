import { describe, expect, it } from 'vitest';
import { fitsStep } from '../../src/domain/edu/steps';
import { sentenceValue, storyOp } from '../../src/domain/edu/story';
import { shoalGoal, shoalModule, storyLines } from '../../src/stages/shoal/index';
import {
  initShoal,
  isTurned,
  LOST_TICKS,
  type ShoalAction,
  type ShoalPuzzle,
  type ShoalState,
  solveShoal,
  stepShoal,
  TOLD_TICKS,
} from '../../src/stages/shoal/rules';

const act = (s: ShoalState, ...actions: ShoalAction[]) => stepShoal(s, { tick: 0, actions });
const wait = (s: ShoalState, n: number) => {
  let x = s;
  for (let i = 0; i < n; i++) x = act(x);
  return x;
};
const right = (s: ShoalState) => act(s, { t: 'gate', id: solveShoal(s)[0] ?? -1 });

let majority = 0;
let seen = 0;

describe('[V3 5.2] 물고기 떼 길 규칙', () => {
  it('every story: short lines, one right sentence of three, the numbers of the step, one right answer', () => {
    for (const [step, term] of [
      [1, '1-2'],
      [2, '1-2'],
      [3, '2-1'],
      [4, '2-1'],
      [5, '2-2'],
    ] as const)
      for (let seed = 0; seed < 8; seed++) {
        let s = initShoal(`f${seed}`, 'A2', { step, term });
        let last: ShoalPuzzle | null = null;
        const kinds = new Set<string>();
        for (let i = 0; i < 20_000 && s.phase !== 'done'; i++) {
          const p = s.puzzle as ShoalPuzzle;
          if (p !== last) {
            last = p;
            kinds.add(p.kind);
            const lines = storyLines(s);
            expect(lines).toHaveLength(3);
            for (const l of lines)
              expect(l.length, l).toBeLessThanOrEqual(p.a >= 1000 || p.b >= 1000 ? 13 : 12);
            const q = s.core.asked?.question;
            expect(q && fitsStep(q, step), q?.id).toBe(true);
            // [v4.0] 5 + 8 tells the story of 8 and 5 too; the minus sentence never does
            const turned = p.sentences.some((x) => isTurned(p, x));
            const pair = p.a !== p.b && p.sentences.some((x) => x.op === '+' && x.a === p.b && x.b === p.a);
            const plus = p.sentences.filter((x) => x.op === '+').length;
            if (plus >= 2 === (storyOp(p.kind) === '+')) majority++;
            seen++;
            expect(solveShoal(s)).toHaveLength(turned ? 2 : 1);
            expect(new Set(p.sentences.map(sentenceValue)).size, JSON.stringify(p.sentences)).toBe(
              pair ? 2 : 3,
            );
            if (turned) expect(storyOp(p.kind)).toBe('+');
            for (const x of p.sentences) expect(sentenceValue(x)).toBeGreaterThanOrEqual(0);
            expect(sentenceValue({ a: p.a, op: storyOp(p.kind), b: p.b })).toBe(p.answer);
            expect(shoalGoal(s)).toContain('?');
            if (p.kind === 'more') expect(p.a).toBeGreaterThan(p.b);
          }
          if (s.phase === 'last') expect(solveShoal(s)).toHaveLength(1);
          s = act(s, ...shoalModule.solution(s));
        }
        expect(s.phase).toBe('done');
        expect(s.core.wrong).toBe(0);
        expect(s.stories).toBe(8);
        expect([...kinds].sort()).toEqual(['join', 'leave', 'more', 'whole']);
      }
  });

  it('[v4.0] the sign two gates share tells nothing about the story', () => {
    expect(seen).toBeGreaterThan(200);
    expect(majority / seen).toBeGreaterThan(0.4);
    expect(majority / seen).toBeLessThan(0.62);
  });

  it('a wrong gate leads back: it stays shut, nothing is lost, the story goes on', () => {
    let s = initShoal('w', 'A2', { step: 1 });
    const p = s.puzzle as ShoalPuzzle;
    const other = p.sentences.findIndex((x) => x.op !== storyOp(p.kind));
    const { coins } = s.core;
    s = act(s, { t: 'gate', id: other });
    expect([s.phase, s.lastWrong?.tag]).toEqual(['lost', 'OP_CONFUSED']);
    s = wait(s, LOST_TICKS);
    expect([s.phase, s.core.coins]).toEqual(['pick', coins]);
    s = act(s, { t: 'gate', id: other });
    expect([s.phase, s.core.wrong]).toEqual(['pick', 1]); // a shut gate does nothing
    s = wait(right(s), TOLD_TICKS);
    expect([s.phase, s.found, s.tried.length]).toEqual(['last', true, 0]);
    const wrong = p.answers.findIndex((a) => a.value !== p.answer);
    s = wait(act(s, { t: 'gate', id: wrong }), LOST_TICKS);
    expect(s.phase).toBe('last');
    s = right(s);
    expect([s.phase, s.stories]).toEqual(['home', 0]);
  });

  it('the story stands in the goal box until its sentence is found', () => {
    let s = initShoal('h', 'A2', { step: 2 });
    expect(shoalModule.hud(s).story?.lines).toEqual(storyLines(s));
    s = wait(right(s), TOLD_TICKS);
    expect(shoalModule.hud(s).story).toBeUndefined();
    expect(shoalModule.hud(s).goal).toMatch(/\?$/);
  });
});
