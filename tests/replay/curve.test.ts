import { describe, expect, it } from 'vitest';
import type { LevelId } from '../../src/domain/edu/types';
import { createRng } from '../../src/domain/rng/rng';
import { BOTS, type BotPolicy } from '../../tools/autoplayer/policy';
import { type Any, MODULES, noise } from './stage-noise';

/**
 * V3 0.3 + V1 — G4 난이도 곡선, 20놀이 전부. One bot for every stage. Where the child could slip, it plays
 * the stage's own solution with the policy's accuracy and otherwise a real wrong try (a slip on the right
 * answer or a child's random taps, run ahead on the pure rules and kept only if the game judges it wrong);
 * taps with no wrong choice (a middle merge, packing a crate) are just made. After two misses the game's
 * picture help appears and the bot's error halves. Same reaction time for every bot. QUALITY96 G4: the bots
 * really hit 60/80/95 %, stars rise, wrong tries per puzzle and time fall with accuracy, and ≥ 4 wrong tries
 * on one puzzle stay ≤ 5 % of puzzles for the 60 % bot. 36 rounds per bot over levels A1–A6.
 */
const MAX_TICKS = 60 * 60 * 20;
const LEVELS: LevelId[] = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'];
const N = 36;

/** Feed `seq` one action per tick (as the play loop does) and run on until the child may act again. */
function simulate(m: Any, s0: Any, tick0: number, seq: Any[]) {
  let s = s0;
  let tick = tick0;
  const q = [...seq];
  for (let i = 0; i < 400 && s.phase !== 'done'; i++) {
    const input = m.phases[s.phase]?.input;
    if (!input) q.length = 0;
    if (input && q.length === 0 && i > 0) break;
    tick++;
    s = m.rules.step(s, { tick, actions: q.length ? [q.shift()] : [] });
    if (s.core.wrong > s0.core.wrong) return true;
  }
  return false;
}

/** The stage's right answer with one number changed: the slip a child makes (a neighbour, a wrong card). */
function slips(sol: Any[], rng: Any): Any[][] {
  const out: Any[][] = [];
  sol.forEach((a, i) => {
    for (const [k, v] of Object.entries(a ?? {})) {
      if (typeof v !== 'number') continue;
      const near = [
        v + 1,
        v - 1,
        v + 2,
        v - 2,
        v + 10,
        v - 10,
        ...Array.from({ length: 6 }, () => rng.int(0, 9)),
      ];
      for (const w of near)
        if (w !== v && w >= 0) out.push(sol.map((b, j) => (j === i ? { ...b, [k]: w } : b)));
    }
  });
  if (sol.length > 1) out.push(sol.slice(0, -1), [...sol].reverse());
  return out;
}

/**
 * A real wrong try (V3 V1): a slip on the right answer or a child's random taps for this stage, kept only
 * when it ends in a wrong answer. Rules are pure, so every candidate is run ahead on a copy; null when none
 * does.
 */
function wrongTry(m: Any, s: Any, tick: number, rng: Any): Any[] | null {
  const cands = rng.shuffle(slips(m.solution(s), rng));
  for (let k = 0; k < 30; k++) cands.push(noise[m.id]?.(s, rng, m) ?? []);
  for (const seq of cands) if (seq.length && simulate(m, s, tick, seq)) return seq;
  return null;
}

function play(m: Any, seed: string, level: LevelId, policy: BotPolicy) {
  const rng = createRng(`bot-${seed}`);
  let s = m.rules.init(seed, level);
  let tick = 0;
  let wait = policy.reactionTicks;
  let queue: Any[] = [];
  let long = 0;
  let counted = -1;
  let rights = 0;
  let wrongs = 0;
  while (s.phase !== 'done' && tick < MAX_TICKS) {
    tick++;
    let actions: Any[] = [];
    if (m.phases[s.phase]?.input) {
      if (queue.length) actions = [queue.shift()];
      else if (--wait <= 0) {
        wait = policy.reactionTicks;
        // a wrong try that really is wrong, or none: then this tap is no choice (packing a crate, a middle
        // merge) and the bot just makes it — accuracy is measured only where a child could slip
        const w = wrongTry(m, s, tick, rng);
        // two misses on one puzzle bring the picture help by itself (StageScreen auto-help): the bot reads it
        // and halves its error from then on — the help is part of the game, not of the bot
        const helped = s.core.puzzleWrong >= 2;
        if (!w) queue = [...m.solution(s)];
        else if (rng.chance(helped ? (1 + policy.accuracy) / 2 : policy.accuracy)) {
          queue = [...m.solution(s)];
          if (!helped) rights++;
        } else {
          queue = w;
          if (!helped) wrongs++;
        }
        if (queue.length) actions = [queue.shift()];
      }
    } else queue = [];
    s = m.rules.step(s, { tick, actions });
    if (s.core.puzzleWrong >= 4 && counted !== s.core.index) {
      counted = s.core.index;
      long++;
    }
  }
  return { s, tick, long, rights, wrongs };
}

for (const m of MODULES as readonly Any[]) {
  describe(`[G4:${m.id}] 난이도 곡선 (정답률 60/80/95% 봇)`, () => {
    it('more stars and less time with accuracy; long wrong runs ≤ 5 %', () => {
      const res: Record<
        string,
        { stars: number; ticks: number; long: number; puzzles: number; acc: number; wrongPer: number }
      > = {};
      for (const [name, policy] of Object.entries(BOTS)) {
        let stars = 0;
        let ticks = 0;
        let long = 0;
        let puzzles = 0;
        let rights = 0;
        let wrongs = 0;
        let wrongTries = 0;
        let n = 0;
        // a short round (🔐 4 puzzles) is played more often: under ~300 puzzles a 60 % bot strays by chance alone
        for (let i = 0; i < N || puzzles < 8 * N; i++) {
          n++;
          const r = play(m, `g4-${m.id}-${i}`, LEVELS[i % LEVELS.length] as LevelId, policy);
          expect(r.s.phase, `${name} #${i} finishes`).toBe('done');
          const sum = m.rules.summary(r.s);
          stars += sum.stars;
          ticks += r.tick;
          long += r.long;
          puzzles += sum.puzzles;
          rights += r.rights;
          wrongs += r.wrongs;
          wrongTries += r.s.core.wrong;
        }
        res[name] = {
          stars: stars / n,
          ticks: ticks / n,
          long,
          puzzles,
          acc: rights / (rights + wrongs),
          wrongPer: wrongTries / puzzles,
        };
      }
      const { p60, p80, p95 } = res as Record<'p60' | 'p80' | 'p95', (typeof res)[string]>;
      console.info(`[G4:${m.id}]`, JSON.stringify(res));
      expect(p95.stars).toBeGreaterThanOrEqual(p80.stars);
      expect(p80.stars).toBeGreaterThanOrEqual(p60.stars);
      expect(p95.ticks).toBeLessThan(p60.ticks);
      expect(p60.long / p60.puzzles).toBeLessThanOrEqual(0.05);
      // the bots really are 60/80/95 % where a slip is possible (not a solver with a few dead taps)
      for (const [name, x] of Object.entries(res))
        expect(
          Math.abs(x.acc - BOTS[name as keyof typeof BOTS].accuracy),
          `${name} acc ${x.acc}`,
        ).toBeLessThan(0.06);
      // stars floor at 2 for a finished round, so the curve is also read in wrong tries per puzzle
      expect(p60.wrongPer).toBeGreaterThan(p80.wrongPer);
      expect(p80.wrongPer).toBeGreaterThan(p95.wrongPer);
    });
  });
}
