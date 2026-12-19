import { describe, expect, it } from 'vitest';
import { bankCoins, unbanked } from '../../src/domain/progression/progression';

describe('[V2 1.3] gems are banked when the page hides, never counted twice or lost', () => {
  const p = { economy: { coins: 10 } } as unknown as Parameters<typeof bankCoins>[0];
  it('banking adds the new gems, nothing for zero or less', () => {
    expect(bankCoins(p, 4).economy.coins).toBe(14);
    expect(bankCoins(p, 0)).toBe(p);
    expect(bankCoins(p, -3)).toBe(p);
  });
  it('the round save adds only the part not banked yet', () => {
    const r = { coins: 9, stars: 3 };
    expect(unbanked(r, 4)).toEqual({ coins: 5, stars: 3 });
    expect(unbanked(r, 0)).toEqual(r);
    expect(unbanked(r, 12).coins).toBe(0);
    // banked + rest = everything earned
    expect(bankCoins(p, 4).economy.coins + unbanked(r, 4).coins).toBe(10 + 9);
  });
});
