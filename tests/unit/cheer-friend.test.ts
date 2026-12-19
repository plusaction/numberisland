// [V2 5.4] island friends come to cheer — picked by rule (never chance), right friend per island
import { describe, expect, it } from 'vitest';
import { ISLAND_STAGES } from '../../src/domain/stage/types';
import { cheerWho } from '../../src/ui/hud/CheerFriend';

describe('[V2 5.4] cheering island friend', () => {
  it('the first island brings the jelly monster', () => {
    for (const s of ISLAND_STAGES[1]) for (const l of [1, 2, 3]) expect(cheerWho(s, l)).toBe('monster');
  });
  it('the rainbow island alternates sheep and bird by combo step (deterministic)', () => {
    for (const s of ISLAND_STAGES[2]) {
      expect(cheerWho(s, 1)).toBe('sheep');
      expect(cheerWho(s, 2)).toBe('bird');
      expect(cheerWho(s, 3)).toBe('sheep');
      expect(cheerWho(s, 2)).toBe(cheerWho(s, 2));
    }
  });
});
