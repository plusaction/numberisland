import { describe, expect, it } from 'vitest';
import { BIG, layPrizes, NEWS, type PrizeId, WINS } from '../../src/ui/result/prizes';

const ALL: readonly PrizeId[] = [...WINS, ...NEWS];
/** Every combination of prizes a round could bring. */
const every = Array.from({ length: 1 << ALL.length }, (_, bits) => ALL.filter((_, i) => bits & (1 << i)));

describe('[A] what the result card shows (D149)', () => {
  it('leaves nothing out and shows nothing twice, whatever was won', () => {
    for (const won of every) {
      const { big, small } = layPrizes(new Set(won));
      expect([...big, ...small].sort()).toEqual([...won].sort());
    }
  });

  it('at most three big ones, and a win always before news', () => {
    for (const won of every) {
      const { big, small } = layPrizes(new Set(won));
      expect(big.length).toBeLessThanOrEqual(BIG);
      const wins = won.filter((id) => (WINS as readonly string[]).includes(id));
      if (wins.length) expect(big.every((id) => wins.includes(id))).toBe(true);
      if (small.some((id) => wins.includes(id))) expect(big.length).toBe(BIG);
    }
  });

  it('the picture of another way rests when two things were won', () => {
    expect(layPrizes(new Set<PrizeId>(['egg', 'praise', 'gift'])).way).toBe(true);
    expect(layPrizes(new Set<PrizeId>(['growth', 'egg'])).way).toBe(true);
    expect(layPrizes(new Set<PrizeId>(['growth', 'badges'])).way).toBe(false);
  });
});
