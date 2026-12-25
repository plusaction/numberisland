import { describe, expect, it } from 'vitest';
import { tagMistake } from '../../src/domain/edu/distractors';
import { MISCONCEPTIONS } from '../../src/domain/edu/types';
import { createRng } from '../../src/domain/rng/rng';
import { type Any, MODULES, noise } from './stage-noise';

describe('[V2 R3] 만든 답의 실수 이름', () => {
  it('distance, swapped digits and the sum’s own slips', () => {
    expect(tagMistake(13, 14)).toBe('OFF_BY_ONE');
    expect(tagMistake(52, 42)).toBe('OFF_BY_TEN');
    expect(tagMistake(41, 14)).toBe('PLACE_SHIFT');
    expect(tagMistake(70, 7)).toBe('PLACE_SHIFT');
    expect(tagMistake(30, 14)).toBeUndefined();
    expect(tagMistake(14, 14)).toBeUndefined();
    const q = {
      operands: [38, 24],
      ops: ['+'] as ('+' | '-')[],
      answer: 62,
      form: 'EXPR' as const,
      misconceptionMap: {},
    };
    expect(tagMistake(52, 62, q)).toBe('CARRY_FORGOTTEN'); // 38 + 24 without the carry: the sum's own slip beats "10 off"
    expect(tagMistake(14, 62, q)).toBe('OP_CONFUSED'); // 38 − 24
  });

  // seven rainbow stages that build a number (bubble compares two sides — no number to name)
  const RAINBOW = [
    'frog',
    'scale',
    'fruit',
    'train',
    'bee',
    'castle',
    'rocket',
    'elevator',
    'coins',
    'kangaroo',
    'parcel',
    'octopus',
    'shells',
    'shoal',
    'submarine',
  ];
  for (const mod of MODULES as readonly Any[]) {
    if (!RAINBOW.includes(mod.id)) continue;
    it(`${mod.id}: random taps leave named slips in the record, each a known tag, never on a right answer`, () => {
      let tagged = 0;
      for (let seed = 0; seed < 12; seed++) {
        const r = createRng(`slip-${mod.id}-${seed}`);
        let s = mod.rules.init(`slip-${seed}`, 'A4', { step: 2 + (seed % 2) });
        for (let tick = 1; tick < 12_000 && s.phase !== 'done'; tick++) {
          const acts = mod.phases[s.phase]?.input ? (noise[mod.id]?.(s, r, mod) ?? []) : [];
          s = mod.rules.step(s, { tick, actions: acts });
        }
        for (const a of s.core.answers) {
          if (!a.misconception) continue;
          expect(a.correct).toBe(false);
          expect(MISCONCEPTIONS).toContain(a.misconception);
          tagged++;
        }
      }
      expect(tagged, `${mod.id} named slips`).toBeGreaterThan(0);
    });
  }
});
