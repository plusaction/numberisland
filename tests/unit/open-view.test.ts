import { describe, expect, it } from 'vitest';
import { openView } from '../../src/scenes/island/hero';

describe('[F5] a new thing is looked at from the side with nothing in front of it', () => {
  it('stays outside the island when the way is clear, whatever stands behind', () => {
    expect(openView([{ x: 1, z: 0, r: 0.6 }], 3, 0)).toBeCloseTo(0);
  });
  it('goes round what stands between', () => {
    const a = openView([{ x: 5, z: 0, r: 0.5 }], 3, 0);
    expect(Math.abs(a)).toBeGreaterThan(0.2);
  });
});
