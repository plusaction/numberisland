/**
 * Applying a finished round to the profile + the result screen's "새로 해낸 것" line and "다음 목표"
 * (SPEC §12, §12.2). Pure: profile in → profile out. Nothing ever decreases (P2).
 */

import { newBadges } from '../badges';
import { BALANCE } from '../balance';
import { dexNewlyOpen } from '../dex/dex';
import type { SkillId } from '../edu/types';
import { festivalsReached, orbsOf, SEASONS, type SeasonId } from '../festival';
import { addRight, type GrowthStage, newGrowth, weekCompare } from '../growth';
import { keyringsNewlyOpen } from '../keyrings';
import { MAP_COUNT, mapsOpenAfter, missionMet } from '../maps';
import { dailyCourse, dailyDone, dayKey } from '../meta';
import { type MapGift, type Profile, pushHistory } from '../profile';
import { coinsForClear, type Stars, trophiesFor } from '../scoring/medals';
import { islandOf, type RoundResult, type StageId } from '../stage/types';
import { planGift } from '../tomorrow';
import { nextToy, type ToyId } from '../toys';
import type { Achievement } from './achievement';
import { type Ceremony, ceremonyFor } from './ceremony';

export type { Achievement } from './achievement';

export type NextGoal =
  | { kind: 'rank'; have: number; need: number; rank: number }
  | { kind: 'stars'; stage: StageId; stars: Stars }
  | { kind: 'tryStage'; stage: StageId }
  /** Open the next map (1-based `map`) of a stage by meeting its newest map's mission. */
  | { kind: 'map'; stage: StageId; map: number }
  /** Every star, stage, rank and map is done: nothing left to chase, just play. */
  | { kind: 'allDone' };

export function rankFor(trophies: number): number {
  let r = 0;
  BALANCE.ranks.forEach((need, i) => {
    if (trophies >= need) r = i;
  });
  return r;
}

export interface ApplyOutcome {
  profile: Profile;
  achievement: Achievement;
  /** The big moment shown before the result card (V3 4.1), at most one a round. */
  ceremony: Ceremony | null;
  next: NextGoal;
  coins: number;
  trophies: number;
  newFirsts: SkillId[];
  /** Bomb round cleared: the gift toy added to the shelf this time. */
  newToy?: ToyId;
  /** Challenge badges earned for the first time in this round. */
  newBadges: string[];
  /** Monster-dex guests this round opened (ids like `pizza.1`, V3 3.1). */
  newDex: string[];
  /** Keyrings the new badges opened (ids like `fruit.0`, V3 3.2). */
  newKeyrings: string[];
  /** Skills whose branch grew a leaf (1), a blossom (2) or a fruit (3) with this round (V3 3.3). */
  newGrowth: { skill: SkillId; stage: GrowthStage }[];
  /** This round took the week past the whole of the child's own last week: by how many right answers. */
  beatLastWeek?: number;
  /** The map this round promised for tomorrow (V3 3.4; the first round of a day, then the promise just waits). */
  newGift?: MapGift;
  /** Stars newly won here = number orbs, and the festival they opened (V3 3.5). */
  newOrbs: number;
  newFestival?: SeasonId;
  /** This round completed today's adventure (a new stamp). */
  stamped: boolean;
  /** This round's map mission was met. */
  missionMet: boolean;
  /** The map (0–4) this round opened, if any. */
  mapUnlocked?: number;
}

/**
 * The one "새로 해낸 것" line: the most meaningful thing compared with the child's *own* past only.
 * Order: first success of a skill > first clear > more stars > rank up > perfect > fewer hints > more correct > effort.
 */
export function pickAchievement(
  before: Profile,
  result: RoundResult,
  newFirsts: SkillId[],
  rankBefore: number,
  rankAfter: number,
): Achievement {
  const prev = before.stageStats[result.stage];
  if (newFirsts[0]) return { kind: 'firstSkill', skill: newFirsts[0] };
  if (result.cleared && prev.plays === 0) return { kind: 'firstClear', stage: result.stage };
  if (result.stars > prev.stars) return { kind: 'moreStars', stage: result.stage, stars: result.stars };
  if (rankAfter > rankBefore) return { kind: 'rankUp', rank: rankAfter };
  if (result.stars === 3 && result.wrong === 0) return { kind: 'perfect' };
  const lastHints = lastRoundHints(before, result.stage);
  if (lastHints !== null && result.hintsUsed < lastHints)
    return { kind: 'fewerHints', diff: lastHints - result.hintsUsed };
  if (result.correct > prev.bestCorrect && prev.plays > 0)
    return { kind: 'moreCorrect', diff: result.correct - prev.bestCorrect };
  return { kind: 'effort', correct: result.correct };
}

function lastRoundHints(p: Profile, stage: StageId): number | null {
  const rows = p.history.filter((h) => h.stage === stage);
  if (rows.length === 0) return null;
  // last round = trailing rows with the same stage, up to one round of puzzles
  return rows.slice(-BALANCE.round.puzzles).reduce((s, h) => s + h.hints, 0);
}

export function nextGoal(p: Profile, justPlayed: StageId, playable: readonly StageId[]): NextGoal {
  const rank = rankFor(p.trophies.total);
  const nextNeed = BALANCE.ranks[rank + 1];
  const st = p.stageStats[justPlayed];
  if (st.stars < 3) return { kind: 'stars', stage: justPlayed, stars: (st.stars + 1) as Stars };
  const unplayed = playable.find((s) => p.stageStats[s].plays === 0);
  if (unplayed) return { kind: 'tryStage', stage: unplayed };
  if (nextNeed !== undefined) return { kind: 'rank', have: p.trophies.total, need: nextNeed, rank: rank + 1 };
  // Every goal above is met: the next map to open (this stage first), else nothing is left.
  const mapStage = [justPlayed, ...playable].find((s) => (p.maps[s] ?? 1) < MAP_COUNT);
  if (mapStage) return { kind: 'map', stage: mapStage, map: (p.maps[mapStage] ?? 1) + 1 };
  return { kind: 'allDone' };
}

export function applyRoundResult(
  before: Profile,
  result: RoundResult,
  nowIso: string,
  playable: readonly StageId[],
  /** For the daily adventure: the device's timezone offset in minutes (omit to skip the stamp). */
  tzOffsetMin?: number,
): ApplyOutcome {
  const coins = result.coins + coinsForClear(result.stars);
  const trophies = trophiesFor(result.stars);
  const rankBefore = rankFor(before.trophies.total);
  const history = logAnswers(before, result, nowIso);
  const today = dayKey(nowIso, tzOffsetMin ?? 0);
  const growth = addRight(before, result.answers, today);
  const newFirsts: SkillId[] = [];
  const firsts = new Set(before.firsts);
  for (const a of result.answers) {
    if (a.correct && !firsts.has(a.skill)) {
      firsts.add(a.skill);
      newFirsts.push(a.skill);
    }
  }
  const prev = before.stageStats[result.stage];
  const newToy = result.stage === 'bomb' && result.cleared ? nextToy(before.toys) : null;
  const earned = newBadges(before.badges, result);
  const mapsBefore = before.maps?.[result.stage] ?? 1;
  const mapsAfter = mapsOpenAfter(mapsBefore, result.stage, result);
  let profile: Profile = {
    ...before,
    badges: earned.length ? [...before.badges, ...earned] : before.badges,
    economy: {
      coins: before.economy.coins + coins,
      snacks: before.economy.snacks + Math.floor(result.correct / BALANCE.snacks.perCorrect),
    },
    trophies: { total: before.trophies.total + trophies },
    stageStats: {
      ...before.stageStats,
      [result.stage]: {
        stars: Math.max(prev.stars, result.stars) as Stars,
        plays: prev.plays + 1,
        bestCorrect: Math.max(prev.bestCorrect, result.correct),
        lastPlayed: nowIso,
      },
    },
    history,
    ...growth,
    firsts: [...firsts],
    toys: newToy ? [...before.toys, newToy] : before.toys,
    maps: { ...before.maps, [result.stage]: mapsAfter },
    // a cleared bomb round on the "쉽게" ladder opens the next step (picking a lower step never lowers it)
    bombEasyStep:
      result.stage === 'bomb' && result.cleared && result.easyStep
        ? Math.max(before.bombEasyStep, Math.min(BALANCE.bombEasySteps, result.easyStep + 1))
        : before.bombEasyStep,
    ...(result.adaptiveAfter ? { adaptive: result.adaptiveAfter } : {}),
  };
  // today's adventure: the course is fixed for the day; finishing its last stage stamps the calendar once
  let stamped = false;
  if (tzOffsetMin !== undefined) {
    const day = dayKey(nowIso, tzOffsetMin);
    const course = dailyCourse(day, playable);
    const done = dailyDone(course, profile, day, tzOffsetMin);
    if (course.length > 0 && done.every(Boolean) && !profile.stamps.includes(day)) {
      stamped = true;
      profile = { ...profile, stamps: [...profile.stamps, day] };
    }
  }
  // tomorrow's present: one at a time, fixed by today's date (V3 3.4)
  const gift = tzOffsetMin === undefined ? before.gift : planGift(profile, today, playable);
  if (gift !== profile.gift) profile = { ...profile, gift };
  const rankAfter = rankFor(profile.trophies.total);
  const isl = islandOf(result.stage);
  const reached = festivalsReached(profile, isl);
  const weekBefore = weekCompare(before.rightDays, today);
  const week = weekCompare(growth.rightDays, today);
  const achievement = pickAchievement(before, result, newFirsts, rankBefore, rankAfter);
  return {
    profile,
    achievement,
    ceremony: ceremonyFor(before.adaptive.best, profile.adaptive.best, achievement, prev.plays > 0),
    next: nextGoal(profile, result.stage, playable),
    coins,
    trophies,
    newFirsts,
    ...(newToy ? { newToy } : {}),
    newBadges: earned,
    newDex: dexNewlyOpen(result.stage, prev.plays, prev.plays + 1).map((e) => e.id),
    newKeyrings: keyringsNewlyOpen(before.badges.length, profile.badges.length).map((r) => r.id),
    newGrowth: newGrowth(before.grown, growth.grown),
    // said once a week, in the round that passes last week's count
    ...(week.more > 0 && weekBefore.more === 0 ? { beatLastWeek: week.more } : {}),
    ...(gift && gift !== before.gift ? { newGift: gift } : {}),
    newOrbs: orbsOf(profile, isl) - orbsOf(before, isl),
    ...(reached > festivalsReached(before, isl) ? { newFestival: SEASONS[reached - 1] as SeasonId } : {}),
    stamped,
    missionMet: missionMet(result.stage, result.map ?? 0, result),
    ...(mapsAfter > mapsBefore ? { mapUnlocked: mapsAfter - 1 } : {}),
  };
}

/** Weakest skill among a stage's trained skills → "오늘의 추천" ribbon. */
export function recommendedStage(
  p: Profile,
  stageSkills: Record<StageId, readonly SkillId[]>,
  playable: readonly StageId[],
): StageId {
  let best = playable[0] as StageId;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const s of playable) {
    const skills = stageSkills[s];
    const m = skills.reduce((sum, k) => sum + p.adaptive.mastery[k], 0) / Math.max(1, skills.length);
    if (m < bestScore) {
      bestScore = m;
      best = s;
    }
  }
  return best;
}

/** The answer log with a round's answers added. */
function logAnswers(before: Profile, result: RoundResult, nowIso: string): Profile['history'] {
  let history = before.history;
  for (const a of result.answers) {
    history = pushHistory(history, {
      qid: a.questionId,
      skill: a.skill,
      level: a.level,
      correct: a.correct,
      hints: a.hintsUsed,
      ms: Math.round((a.ticks / 60) * 1000),
      given: a.given,
      answer: a.answer,
      ...(a.misconception ? { misconception: a.misconception } : {}),
      at: nowIso,
      stage: result.stage,
    });
  }
  return history;
}

/**
 * Leaving mid-round keeps what was learned (adaptive state, answer log, the tree) but gives no clear reward.
 * Nothing decreases (P2).
 */
export function applyPartialRound(
  before: Profile,
  result: RoundResult,
  nowIso: string,
  tzOffsetMin: number,
): Profile {
  return {
    ...before,
    history: logAnswers(before, result, nowIso),
    ...addRight(before, result.answers, dayKey(nowIso, tzOffsetMin)),
    economy: { ...before.economy, coins: before.economy.coins + result.coins },
    ...(result.adaptiveAfter ? { adaptive: result.adaptiveAfter } : {}),
  };
}

/**
 * V2 1.3: gems earned so far in a round are put away the moment the page is hidden (a child may close the
 * tab mid-round). The round's later save then counts only what was not banked yet — never twice, never less.
 */
export function bankCoins(before: Profile, n: number): Profile {
  if (n <= 0) return before;
  return { ...before, economy: { ...before.economy, coins: before.economy.coins + n } };
}

/** The part of a round result not banked yet (`banked` gems already went into the profile). */
export function unbanked<R extends { coins: number }>(result: R, banked: number): R {
  return { ...result, coins: Math.max(0, result.coins - banked) };
}
