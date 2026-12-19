import { describe, expect, it } from 'vitest';
import { gateCheck } from '../../src/domain/parent-gate';

describe('[S8] 어른 문 두 번째 잠금', () => {
  it('a two-digit × one-digit product, never a times-table fact, the same for the same seed', () => {
    for (let i = 0; i < 500; i++) {
      const { a, b } = gateCheck(`g-${i}`);
      expect(a).toBeGreaterThanOrEqual(12);
      expect(a).toBeLessThanOrEqual(19);
      expect(b).toBeGreaterThanOrEqual(3);
      expect(b).toBeLessThanOrEqual(9);
      expect(a * b).toBeGreaterThanOrEqual(36);
    }
    expect(gateCheck('x')).toEqual(gateCheck('x'));
  });
});
