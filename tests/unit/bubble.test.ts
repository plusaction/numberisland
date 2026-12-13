import { describe, expect, it } from 'vitest';
import { bubbleGoal } from '../../src/stages/bubble/index';
import {
  answerOf,
  initBubble,
  LEFT,
  RIGHT,
  sideValue,
  solveBubble,
  stepBubble,
  TWIN,
} from '../../src/stages/bubble/rules';

describe('[D72] 비눗방울 공방', () => {
  it('exactly one bubble is right, numbers keep the step shape, every third puzzle can be twins', () => {
    for (const step of [1, 2, 3] as const)
      for (let seed = 0; seed < 80; seed++) {
        let s = initBubble(`b-${step}-${seed}`, 'A1', { step });
        for (let k = 0; k < 4 && s.phase !== 'done'; k++) {
          const p = s.puzzle;
          if (!p) throw new Error('no puzzle');
          expect(solveBubble(p)).toHaveLength(1);
          const [l, r] = p.sides.map(sideValue) as [number, number];
          for (const v of [l, r]) {
            expect(v).toBeGreaterThanOrEqual(0);
            expect(v).toBeLessThanOrEqual(99);
          }
          const want = l === r ? TWIN : l > r ? LEFT : RIGHT;
          expect(answerOf(p)).toBe(want);
          for (const side of p.sides) {
            const nums = side.op === null ? [side.a] : [side.a, side.b];
            if (step === 1) for (const n of nums) expect(n).toBeLessThanOrEqual(18);
            if (step === 3 && side.op !== null) for (const n of nums) expect(n).toBeGreaterThanOrEqual(10);
          }
          // play it right: pop, then the next puzzle
          s = stepBubble(s, { tick: k * 500, actions: [{ t: 'pick', id: want }] });
          expect(s.phase).toBe('pop');
          for (let i = 1; i < 400 && s.phase === 'pop'; i++)
            s = stepBubble(s, { tick: k * 500 + i, actions: [] });
        }
      }
  });

  it('a wrong bubble wobbles and comes back; the sentence never shows a false sign (P2)', () => {
    let s = initBubble('rel', 'A1', { step: 2 });
    const p = s.puzzle;
    if (!p) throw new Error('no puzzle');
    expect(bubbleGoal(s)).toContain(' ? ');
    const right = answerOf(p);
    const wrong = [LEFT, RIGHT, TWIN].find((id) => id !== right) as number;
    const coins = s.core.coins;
    s = stepBubble(s, { tick: 1, actions: [{ t: 'pick', id: wrong }] });
    expect(s.phase).toBe('wobble');
    const [l, r] = p.sides.map(sideValue) as [number, number];
    expect(bubbleGoal(s)).toContain(l === r ? ' = ' : l > r ? ' > ' : ' < ');
    expect(s.core.coins).toBeGreaterThanOrEqual(coins);
    for (let i = 0; i < 400 && s.phase !== 'play'; i++) s = stepBubble(s, { tick: i + 2, actions: [] });
    expect(s.puzzle).toBe(p);
    s = stepBubble(s, { tick: 999, actions: [{ t: 'pick', id: right }] });
    expect(s.phase).toBe('pop');
  });

  it('twins come up in a round (the map ② mission is reachable)', () => {
    let twins = 0;
    for (let seed = 0; seed < 20; seed++) {
      let s = initBubble(`tw-${seed}`, 'A1', { step: 1 });
      for (let k = 0; k < 8 && s.phase !== 'done' && s.puzzle; k++) {
        if (answerOf(s.puzzle) === TWIN) twins++;
        s = stepBubble(s, { tick: k * 500, actions: [{ t: 'pick', id: answerOf(s.puzzle) }] });
        for (let i = 1; i < 400 && s.phase === 'pop'; i++)
          s = stepBubble(s, { tick: k * 500 + i, actions: [] });
      }
    }
    expect(twins).toBeGreaterThan(20);
  });
});
