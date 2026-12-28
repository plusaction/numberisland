import { describe, expect, it } from 'vitest';
import { rocketGoal } from '../../src/stages/rocket/index';
import { answerOf, initRocket, solveRocket, solveRocketTwo, stepRocket } from '../../src/stages/rocket/rules';

describe('[D76] 로켓 착륙', () => {
  it('[v4.0] two smaller stops make the same drop: it waits between, the sentence grows, the note is kept', () => {
    let seen = 0;
    let puzzles = 0;
    for (const step of [1, 2, 3, 4, 5] as const)
      for (let seed = 0; seed < 30; seed++) {
        let s = initRocket(`two-${step}-${seed}`, 'A3', { step, term: '2-2' });
        const p = s.puzzle;
        if (!p) throw new Error('no puzzle');
        puzzles++;
        const [first, second] = solveRocketTwo(p);
        if (first === undefined || second === undefined) continue;
        seen++;
        const v = (id: number) => p.cards.find((c) => c.id === id)?.value ?? 0;
        // some stop is still wrong
        expect(p.cards.length).toBeGreaterThan(3);
        s = stepRocket(s, { tick: 1, actions: [{ t: 'card', id: first }] });
        expect(s.phase).toBe('part');
        for (let i = 0; i < 400 && s.phase !== 'play'; i++) s = stepRocket(s, { tick: i + 2, actions: [] });
        expect(s.at).toBe(p.from - v(first));
        expect(rocketGoal(s)).toBe(`🚀 ${p.from} − ${v(first)} − ? = ${p.pad}`);
        // the used stop does nothing any more
        expect(stepRocket(s, { tick: 500, actions: [{ t: 'card', id: first }] }).phase).toBe('play');
        s = stepRocket(s, { tick: 501, actions: [{ t: 'card', id: second }] });
        expect(s.phase).toBe('land');
        expect([s.core.wrong, s.core.highlights.includes('otherWay')]).toEqual([0, true]);
        expect(s.core.answers.at(-1)?.given).toBe(answerOf(p));
      }
    expect(seen / puzzles).toBeGreaterThan(0.3);
  });

  it('exactly one card lands the rocket on the pad; no card goes below the ground', () => {
    for (const step of [1, 2, 3] as const)
      for (let seed = 0; seed < 80; seed++) {
        let s = initRocket(`r-${step}-${seed}`, 'A1', { step });
        for (let k = 0; k < 4 && s.phase !== 'done'; k++) {
          const p = s.puzzle;
          const q = s.core.asked?.question;
          if (!p || !q) throw new Error('no puzzle');
          expect(p.from).toBe(q.operands[0]);
          expect(p.pad).toBe(q.result);
          const n = solveRocketTwo(p).length ? 4 : 3;
          expect(p.cards).toHaveLength(n);
          expect(new Set(p.cards.map((c) => c.value)).size).toBe(n);
          expect(solveRocket(p)).toHaveLength(1);
          for (const c of p.cards) {
            expect(c.value).toBeGreaterThanOrEqual(1);
            expect(p.from - c.value).toBeGreaterThanOrEqual(0);
          }
          s = stepRocket(s, {
            tick: s.core.tick + 1,
            actions: [{ t: 'card', id: solveRocket(p)[0] as number }],
          });
          expect(s.phase).toBe('land');
          for (let i = 1; i < 400 && s.phase === 'land'; i++)
            s = stepRocket(s, { tick: s.core.tick + 1, actions: [] });
        }
      }
  });

  it('a wrong card hovers, the sentence says where the rocket is, nothing is lost (P2)', () => {
    let s = initRocket('w', 'A1', { step: 2 });
    const p = s.puzzle;
    if (!p) throw new Error('no puzzle');
    expect(rocketGoal(s)).toMatch(/− \? = \d+$/);
    const bad = p.cards.find((c) => c.value !== answerOf(p) && !solveRocketTwo(p).includes(c.id));
    if (!bad) throw new Error('no wrong card');
    s = stepRocket(s, { tick: 1, actions: [{ t: 'card', id: bad.id }] });
    expect(s.phase).toBe('hover');
    expect(rocketGoal(s)).toBe(`🚀 ${p.from} − ${bad.value} = ${p.from - bad.value}`);
    for (let i = 0; i < 400 && s.phase !== 'play'; i++) s = stepRocket(s, { tick: i + 2, actions: [] });
    expect(s.picked).toBeNull();
    expect(s.puzzle).toBe(p);
  });
});
