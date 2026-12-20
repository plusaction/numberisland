import { describe, expect, it } from 'vitest';
import type { LevelId } from '../../src/domain/edu/types';
import { createRng } from '../../src/domain/rng/rng';
import { BOTS, type BotPolicy } from '../../tools/autoplayer/policy';
import { type Any, MODULES, noise } from './stage-noise';

/**
 * V3 0.3 — G4 난이도 곡선, 20놀이 전부. One bot for every stage: when the child may act it plays the
 * stage's own solution with the policy's accuracy, otherwise a child's random tap for that stage (the same
 * taps the no-softlock test uses). Same reaction time for every bot, so stars and time differ only by
 * accuracy. QUALITY96 G4: stars rise and time falls with accuracy, and ≥ 4 wrong tries in a row on one
 * puzzle stay ≤ 5 % of puzzles even for the 60 % bot.
 */
const MAX_TICKS = 60 * 60 * 20;
const LEVELS: LevelId[] = ['A2', 'A3', 'A4'];
const N = 9;

function play(m: Any, seed: string, level: LevelId, policy: BotPolicy) {
  const rng = createRng(`bot-${seed}`);
  let s = m.rules.init(seed, level);
  let tick = 0;
  let wait = policy.reactionTicks;
  let queue: Any[] = [];
  let long = 0;
  let counted = -1;
  while (s.phase !== 'done' && tick < MAX_TICKS) {
    tick++;
    let actions: Any[] = [];
    if (m.phases[s.phase]?.input) {
      if (queue.length) actions = [queue.shift()];
      else if (--wait <= 0) {
        wait = policy.reactionTicks;
        queue = rng.chance(policy.accuracy) ? [...m.solution(s)] : (noise[m.id]?.(s, rng, m) ?? []);
        if (queue.length) actions = [queue.shift()];
      }
    } else queue = [];
    s = m.rules.step(s, { tick, actions });
    if (s.core.puzzleWrong >= 4 && counted !== s.core.index) {
      counted = s.core.index;
      long++;
    }
  }
  return { s, tick, long };
}

for (const m of MODULES as readonly Any[]) {
  describe(`[G4:${m.id}] 난이도 곡선 (정답률 60/80/95% 봇)`, () => {
    it('more stars and less time with accuracy; long wrong runs ≤ 5 %', () => {
      const res: Record<string, { stars: number; ticks: number; long: number; puzzles: number }> = {};
      for (const [name, policy] of Object.entries(BOTS)) {
        let stars = 0;
        let ticks = 0;
        let long = 0;
        let puzzles = 0;
        for (let i = 0; i < N; i++) {
          const r = play(m, `g4-${m.id}-${i}`, LEVELS[i % LEVELS.length] as LevelId, policy);
          expect(r.s.phase, `${name} #${i} finishes`).toBe('done');
          const sum = m.rules.summary(r.s);
          stars += sum.stars;
          ticks += r.tick;
          long += r.long;
          puzzles += sum.puzzles;
        }
        res[name] = { stars: stars / N, ticks: ticks / N, long, puzzles };
      }
      const { p60, p80, p95 } = res as Record<'p60' | 'p80' | 'p95', (typeof res)[string]>;
      console.info(`[G4:${m.id}]`, JSON.stringify(res));
      expect(p95.stars).toBeGreaterThanOrEqual(p80.stars);
      expect(p80.stars).toBeGreaterThanOrEqual(p60.stars);
      expect(p95.ticks).toBeLessThan(p60.ticks);
      expect(p60.long / p60.puzzles).toBeLessThanOrEqual(0.05);
    });
  });
}
