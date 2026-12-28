import { describe, expect, it } from 'vitest';
import { frogGoal } from '../../src/stages/frog/index';
import {
  frogCardText,
  initFrog,
  landing,
  padValues,
  playable,
  solveFrog,
  solveFrogTwo,
  stepFrog,
} from '../../src/stages/frog/rules';

describe('[D64] 개구리 징검다리', () => {
  it('[v4.0] two smaller jumps go the same way, by ten where they can; every card left has a pad', () => {
    let seen = 0;
    let puzzles = 0;
    for (const step of [1, 2, 3] as const)
      for (let seed = 0; seed < 60; seed++) {
        let s = initFrog(`two-${step}-${seed}`, 'A3', { step });
        const p = s.puzzle;
        if (!p) throw new Error('no puzzle');
        puzzles++;
        const [first, second] = solveFrogTwo(p);
        if (first === undefined || second === undefined) continue;
        seen++;
        const v = (id: number) => p.cards.find((c) => c.id === id)?.value ?? 0;
        s = stepFrog(s, { tick: 1, actions: [{ t: 'jump', id: first }] });
        expect(s.phase).toBe('part');
        for (let i = 0; i < 400 && s.phase !== 'play'; i++) s = stepFrog(s, { tick: i + 2, actions: [] });
        expect(s.at).toBe(landing(p, v(first)));
        const op = p.op === '+' ? '+' : '−';
        expect(frogGoal(s)).toBe(`🐸 ${p.start} ${op} ${v(first)} ${op} ? = ${p.target}`);
        for (const c of playable(s)) expect(padValues(p)).toContain(landing({ ...p, start: s.at }, c.value));
        expect(playable(s).map((c) => c.id)).toContain(second);
        s = stepFrog(s, { tick: 501, actions: [{ t: 'jump', id: second }] });
        expect([s.phase, s.core.wrong, s.core.highlights.includes('otherWay')]).toEqual(['hop', 0, true]);
      }
    expect(seen / puzzles).toBeGreaterThan(0.3);
  });

  it('exactly one card lands on the target, cards are distinct and stay on the line', () => {
    for (const step of [1, 2, 3] as const)
      for (let seed = 0; seed < 60; seed++) {
        const s = initFrog(`f-${step}-${seed}`, 'A1', { step });
        const p = s.puzzle;
        if (!p) throw new Error('no puzzle');
        expect(solveFrog(p)).toHaveLength(1);
        const vals = p.cards.map((c) => c.value);
        expect(new Set(vals).size).toBe(vals.length);
        for (const c of p.cards) {
          expect(c.value).toBeGreaterThan(0);
          const at = landing(p, c.value);
          expect(at).toBeGreaterThanOrEqual(0);
          expect(padValues(p)).toContain(at);
        }
        expect(padValues(p)).toContain(p.start);
      }
  });

  it('[D67] cards show only the number: no + or − on any card (the sentence carries the sign)', () => {
    for (const step of [1, 2, 3] as const)
      for (let seed = 0; seed < 40; seed++) {
        const p = initFrog(`c-${step}-${seed}`, 'A1', { step }).puzzle;
        if (!p) throw new Error('no puzzle');
        for (const c of p.cards) {
          const text = frogCardText(c.value);
          expect(text).toMatch(/^\d+$/);
          expect(Number(text)).toBe(c.value);
        }
      }
  });

  it('a wrong card: the frog goes to another pad, the sentence stays true, then it comes back (P2)', () => {
    let s = initFrog('wrong', 'A1', { step: 1 });
    const p = s.puzzle;
    if (!p) throw new Error('no puzzle');
    const right = solveFrog(p)[0];
    const bad = p.cards.find((c) => c.id !== right && !solveFrogTwo(p).includes(c.id));
    if (!bad) throw new Error('no wrong card');
    expect(frogGoal(s)).toContain('?');
    s = stepFrog(s, { tick: 1, actions: [{ t: 'jump', id: bad.id }] });
    expect(s.phase).toBe('oops');
    const made = landing(p, bad.value);
    expect(frogGoal(s)).toContain(`${bad.value} = ${made}`);
    const coins = s.core.coins;
    for (let i = 0; i < 400 && s.phase !== 'play'; i++) s = stepFrog(s, { tick: i + 2, actions: [] });
    expect(s.phase).toBe('play');
    expect(s.puzzle).toBe(p);
    expect(s.core.coins).toBeGreaterThanOrEqual(coins);
  });
});
