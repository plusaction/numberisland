import { describe, expect, it } from 'vitest';
import { createRng } from '../../src/domain/rng/rng';
import { raceModule } from '../../src/stages/race/index';
import {
  crossChoices,
  type RaceAction,
  type RaceState,
  solveRace,
  stepRace,
} from '../../src/stages/race/rules';

/** 'smart' dashes in the first half and guards a bubble in the second. */
type Mode = 'dash' | 'shield' | 'smart';
const RACES = 160;
/** One race: `p` = chance of the right answer, about three seconds of thinking per question. */
function race(seed: number, p: number, mode: Mode): RaceState {
  const rng = createRng(`turbo-${seed}-${p}`);
  let s = raceModule.rules.init(`turbo-${seed}`, 'A2', { step: 3, term: '1-2' }) as RaceState;
  s = stepRace(s, { tick: 0, actions: [{ t: 'mode', mode: mode === 'shield' ? 'shield' : 'dash' }] });
  let wait = 150;
  for (let i = 0; i < 40_000 && s.phase !== 'done'; i++) {
    let actions: RaceAction[] = [];
    if (s.phase === 'play' && --wait <= 0) {
      const q = s.core.asked?.question;
      const wrong = q
        ? crossChoices(q).filter((c) => c.value !== q.answer && !s.tried.includes(c.value))
        : [];
      actions =
        wrong.length === 0 || rng.chance(p) ? solveRace(s) : [{ t: 'pick', value: rng.pick(wrong).value }];
      wait = rng.int(120, 210);
    }
    if (mode === 'smart' && s.turboMode === 'dash' && s.me > s.core.puzzles / 2)
      actions = [{ t: 'mode', mode: 'shield' }, ...actions];
    s = stepRace(s, { tick: i, actions });
  }
  return s;
}
const mean = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const measure = (p: number, mode: Mode) => {
  const all = Array.from({ length: RACES }, (_, i) => race(i, p, mode));
  return {
    place: mean(all.map((s) => s.place ?? 3)),
    win: mean(all.map((s) => (s.place === 1 ? 1 : 0))),
    gems: mean(all.map((s) => raceModule.rules.summary(s).stats?.gems ?? 0)),
    spins: mean(all.map((s) => s.core.wrong - s.blocked)),
    turbos: mean(all.map((s) => s.turbos)),
    ticks: mean(all.map((s) => s.core.tick)),
  };
};

describe('[G3:race] [V7] 레이스 터보: 쌩쌩과 방패는 서로 다른 것을 얻는다', () => {
  for (const p of [0.6, 0.8, 0.95])
    it(`accuracy ${p}`, () => {
      const dash = measure(p, 'dash');
      const shield = measure(p, 'shield');
      const smart = measure(p, 'smart');
      console.info(p, JSON.stringify({ dash, shield, smart }));
      // the gems come out even, so neither choice is the "right" one …
      expect(Math.abs(shield.gems - dash.gems)).toBeLessThan(0.25);
      // … a dash is the quicker race, a bubble the one with fewer spins
      expect(dash.ticks).toBeLessThan(shield.ticks);
      expect(shield.spins).toBeLessThan(dash.spins);
      // and choosing by the moment (dash early, guard late) is worth more than always the same
      expect(smart.gems).toBeGreaterThanOrEqual(Math.max(dash.gems, shield.gems) - 0.02);
    });
});
