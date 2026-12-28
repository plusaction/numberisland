/**
 * Economy simulation (SPEC §12.1, QUALITY96 P2; V2 R5). Virtual children play the real stage rules every day
 * for 15 minutes at a first-try accuracy of 70 % or 85 %, and every round goes through the real
 * `applyRoundResult`. Reported after 7, 30 and 60 days: gems per day, island decorations, monster-friend growth,
 * gift toys, badges, maps opened, rank. `TARGETS` are the design ranges (SPEC §12.1 mapped to this game, D81):
 * a few things new every day of the first week, most of it in a month, not all of it before two months.
 *
 *   pnpm sim:economy            → table + pass/fail (exit 1 when a number is out of its range)
 *   pnpm sim:economy --json     → the raw numbers
 */

import { BADGE_KINDS } from '../src/domain/badges';
import { BALANCE } from '../src/domain/balance';
import { DEX, dexOpen } from '../src/domain/dex/dex';
import { stageStep } from '../src/domain/edu/steps';
import { islandOpen } from '../src/domain/islands';
import { KEYRINGS, keyringsOpen } from '../src/domain/keyrings';
import { MAP_COUNT } from '../src/domain/maps';
import { DECOR_PER_ISLAND, decorOn, feedFriend, friendStage, snacksLeft } from '../src/domain/meta';
import { defaultProfile, type Profile } from '../src/domain/profile';
import { type ApplyOutcome, applyRoundResult, rankFor } from '../src/domain/progression/progression';
import { createRng } from '../src/domain/rng/rng';
import { islandOf, PLAYABLE, STAGE_STEP_CAP, type StageId } from '../src/domain/stage/types';
import { openGift } from '../src/domain/tomorrow';
import { TOY_IDS } from '../src/domain/toys';
import { type Any, MODULES, noise } from '../tests/replay/stage-noise';

export const DAY_MINUTES = 15;
/** Seconds around a round that are not play: the intro card, the result screen, walking on the island. */
const OVERHEAD_S = 40;
/** A 7-year-old's thinking time per puzzle and per wrong try (the bot itself answers at tap speed). */
const THINK_S = 7;
const WRONG_S = 4;
const MAX_TICKS = 60 * 60 * 6;

export interface DaySnapshot {
  day: number;
  rounds: number;
  coins: number;
  coinsPerDay: number;
  decor: number;
  decorFar: number;
  dex: number;
  keyrings: number;
  friend: 0 | 1 | 2;
  toys: number;
  badges: number;
  maps: number;
  rank: number;
  accuracy: number;
}

/** Totals the collection can reach. */
export const TOTALS = {
  decor: 2 * DECOR_PER_ISLAND,
  dex: DEX.length,
  keyrings: KEYRINGS.length,
  toys: TOY_IDS.length,
  badges: PLAYABLE.length * BADGE_KINDS.length,
  maps: PLAYABLE.length * MAP_COUNT,
  rank: BALANCE.ranks.length - 1,
};

/** Design ranges (D81): [min, max] by day, for the 70 % and the 85 % child alike unless split. */
export const TARGETS: Record<
  7 | 30 | 60,
  Partial<Record<keyof DaySnapshot | 'collected', [number, number]>>
> = {
  // SPEC §12.1, for 15 minutes a day (V3.1 4.1: dex and keyrings are measured too). Gems a day are the spec's own
  // 120–180, over several children (`weekGems`: one child's week swings by ± 10). The dex range is wider than the
  // spec's 8–10, because every game of the first island has a friend at once
  7: {
    decor: [5, 8],
    decorFar: [0, 1],
    coinsPerDay: [120, 180],
    dex: [8, 13],
    keyrings: [3, 5],
    friend: [1, 2],
  },
  // a month: about 60 % of the friends
  30: {
    dex: [36, 50],
    keyrings: [12, 28],
    decor: [11, 16],
    decorFar: [6, 13],
    rank: [8, 11],
    collected: [0.5, 0.85],
  },
  // two months: still something ahead
  60: { dex: [50, 71], keyrings: [24, 39], decor: [15, 19], decorFar: [12, 18], collected: [0.7, 0.97] },
};

const MOD: Record<string, Any> = Object.fromEntries((MODULES as readonly Any[]).map((m) => [m.id, m]));

/** One round of a stage by a child who misses the first try of a puzzle with probability 1 − accuracy. */
function playRound(stage: StageId, profile: Profile, seed: string, accuracy: number) {
  const m = MOD[stage];
  const r = createRng(`sim:${seed}`);
  let s = m.rules.init(seed, profile.adaptive.level, {
    step: stageStep(profile.settings.numberStep, STAGE_STEP_CAP[stage]),
    term: profile.settings.term,
    adaptive: profile.adaptive,
  });
  let puzzle = '';
  let miss = false;
  let tick = 0;
  while (s.phase !== 'done' && tick < MAX_TICKS) {
    tick++;
    const key = `${s.core.index}:${s.core.asked?.question.id ?? ''}`;
    if (key !== puzzle) {
      puzzle = key;
      miss = !r.chance(accuracy);
    }
    let acts: unknown[] = [];
    if (m.phases[s.phase]?.input) {
      // a slip first (random taps until one wrong is on record), then the right way
      acts = miss && s.core.puzzleWrong === 0 ? (noise[stage]?.(s, r, m) ?? []) : m.solution(s);
      // a child taps about twice a second, not every frame
      if (tick % 30 !== 0) acts = [];
    }
    s = m.rules.step(s, { tick, actions: acts });
  }
  const result = m.rules.summary(s);
  return { result, seconds: tick / 60 + result.puzzles * THINK_S + result.wrong * WRONG_S };
}

/** The stage a child picks next: the first island in order, then everything open, least-played first. */
function pickStage(p: Profile, rng: ReturnType<typeof createRng>): StageId {
  const open = PLAYABLE.filter((s) => islandOpen(p, islandOf(s)));
  const least = Math.min(...open.map((s) => p.stageStats[s].plays));
  const fresh = open.filter((s) => p.stageStats[s].plays === least);
  // mostly the least-played (curiosity), sometimes a favourite again
  return rng.chance(0.7) ? rng.pick(fresh) : rng.pick(open);
}

export function simulate(
  days: number,
  accuracy: number,
  seed = 'sim',
  /** Sees every finished round (tests look at its goals). */
  onRound?: (o: ApplyOutcome, day: number) => void,
): DaySnapshot[] {
  let p: Profile = { ...defaultProfile('sim', '시뮬', '2026-01-01T09:00:00Z'), placementDone: true };
  p = { ...p, settings: { ...p.settings, numberStep: 2 } };
  const rng = createRng(`${seed}:${accuracy}`);
  const out: DaySnapshot[] = [];
  let rounds = 0;
  let right = 0;
  let asked = 0;
  for (let day = 1; day <= days; day++) {
    let left = DAY_MINUTES * 60;
    const coinsStart = p.economy.coins;
    // the island opens yesterday's promised map first (V3 3.4)
    p = openGift(p, new Date(Date.UTC(2026, 0, day)).toISOString().slice(0, 10));
    while (left > 60) {
      const stage = pickStage(p, rng);
      const { result, seconds } = playRound(stage, p, `${seed}-${accuracy}-${day}-${rounds}`, accuracy);
      const now = new Date(Date.UTC(2026, 0, day, 9, 0, rounds % 60)).toISOString();
      const map = Math.max(0, (p.maps[stage] ?? 1) - 1);
      const o = applyRoundResult(p, { ...result, map }, now, PLAYABLE, -540);
      onRound?.(o, day);
      p = o.profile;
      // the child feeds every snack in the bag to the monster friend
      while (snacksLeft(p) > 0) p = feedFriend(p);
      for (const a of result.answers) {
        asked++;
        if (a.correct) right++;
      }
      rounds++;
      left -= seconds + OVERHEAD_S;
    }
    out.push({
      day,
      rounds,
      coins: p.economy.coins,
      coinsPerDay: p.economy.coins - coinsStart,
      // the first two islands' twenty have the design ranges; the later islands' twenty (v4.0) come on top
      decor: decorOn(p, 1) + decorOn(p, 2),
      decorFar: decorOn(p, 3) + decorOn(p, 4),
      dex: dexOpen(p).length,
      keyrings: keyringsOpen(p).length,
      friend: friendStage(p.friendFed),
      toys: p.toys.length,
      badges: p.badges.length,
      maps: PLAYABLE.reduce((n, s) => n + (p.maps[s] ?? 1), 0),
      rank: rankFor(p.trophies.total),
      accuracy: asked ? right / asked : 0,
    });
  }
  return out;
}

/** Share of everything collectable that is reached (decor, dex, keyrings, toys, badges, maps, rank — equal weight). */
export function collected(d: DaySnapshot): number {
  const parts = [
    d.decor / TOTALS.decor,
    d.dex / TOTALS.dex,
    d.keyrings / TOTALS.keyrings,
    d.toys / TOTALS.toys,
    d.badges / TOTALS.badges,
    (d.maps - PLAYABLE.length) / (TOTALS.maps - PLAYABLE.length),
    d.rank / TOTALS.rank,
  ];
  return parts.reduce((a, b) => a + b, 0) / parts.length;
}

/** Gems a day in the first week, over several simulated children. */
export const weekGems = (accuracy: number): number => {
  const seeds = ['sim', 'b', 'c', 'd', 'e', 'f'];
  const day = (seed: string) => simulate(7, accuracy, seed).reduce((n, d) => n + d.coinsPerDay, 0) / 7;
  return seeds.reduce((n, seed) => n + day(seed), 0) / seeds.length;
};

export interface Check {
  accuracy: number;
  day: 7 | 30 | 60;
  what: string;
  value: number;
  range: [number, number];
  ok: boolean;
}

export function checkTargets(runs: Record<number, DaySnapshot[]>): Check[] {
  const out: Check[] = [];
  for (const [acc, snaps] of Object.entries(runs)) {
    for (const day of [7, 30, 60] as const) {
      const d = snaps[day - 1];
      if (!d) continue;
      const t = TARGETS[day];
      const gems = day === 7 ? weekGems(Number(acc)) : d.coinsPerDay;
      for (const [k, range] of Object.entries(t) as [keyof DaySnapshot | 'collected', [number, number]][]) {
        const value = k === 'collected' ? collected(d) : k === 'coinsPerDay' ? gems : (d[k] as number);
        out.push({
          accuracy: Number(acc),
          day,
          what: k,
          value,
          range,
          ok: value >= range[0] && value <= range[1],
        });
      }
    }
  }
  return out;
}

const isMain = process.argv[1]?.endsWith('sim-economy.ts');
if (isMain) {
  const runs: Record<number, DaySnapshot[]> = { 0.7: simulate(60, 0.7), 0.85: simulate(60, 0.85) };
  if (process.argv.includes('--json')) {
    process.stdout.write(`${JSON.stringify(runs, null, 1)}\n`);
  } else {
    for (const [acc, snaps] of Object.entries(runs)) {
      process.stdout.write(
        `\n정답률 ${Number(acc) * 100}%\n일\t판\t보석\t오늘\t장식\t도감\t키링\t친구\t장난감\t배지\t지도\t랭크\t모음\n`,
      );
      for (const d of snaps.filter((x) => [1, 3, 7, 14, 30, 45, 60].includes(x.day)))
        process.stdout.write(
          `${d.day}\t${d.rounds}\t${d.coins}\t${d.coinsPerDay}\t${d.decor}/${TOTALS.decor}\t${d.dex}/${TOTALS.dex}\t${d.keyrings}/${TOTALS.keyrings}\t${d.friend}\t${d.toys}/${TOTALS.toys}\t${d.badges}/${TOTALS.badges}\t${d.maps}/${TOTALS.maps}\t${d.rank}\t${(collected(d) * 100).toFixed(0)}%\n`,
        );
    }
  }
  const checks = checkTargets(runs);
  for (const c of checks)
    process.stdout.write(
      `${c.ok ? 'OK ' : 'NG '} ${c.accuracy * 100}% ${c.day}일 ${c.what} = ${c.value.toFixed(2)} (목표 ${c.range[0]}~${c.range[1]})\n`,
    );
  if (checks.some((c) => !c.ok)) process.exit(1);
}
