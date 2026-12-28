/**
 * What the child may be asked at all: the grown-up's settings, the stored learning state, the levels in range —
 * the part of the adaptive engine the first screen already needs (the learning itself is in `adaptive.ts`).
 */
import {
  CURRICULUM,
  type LevelSpec,
  levelIndex,
  levelSpec,
  TERM_RANGES,
  type TermSetting,
  termRank,
} from '../curriculum/curriculum';
import { type BktParams, DEFAULT_BKT } from './bkt';
import type { ReviewCard } from './fsrs';
import { type LevelId, SKILLS, type SkillId } from './types';

export interface AdaptiveSettings {
  term: TermSetting;
  /** C4 선행 도전 enabled. */
  challengeEnabled: boolean;
  /** Optional manual range (parent "학습 범위 직접 지정"). */
  floor?: LevelId;
  ceiling?: LevelId;
  mix: { current: number; review: number; challenge: number };
  bkt: BktParams;
}

export const DEFAULT_SETTINGS: AdaptiveSettings = {
  term: '1-2',
  challengeEnabled: true,
  mix: { current: 0.6, review: 0.25, challenge: 0.15 },
  bkt: DEFAULT_BKT,
};

export interface AdaptiveState {
  level: LevelId;
  /** Last ≤8 results at the current level (true = correct). */
  recent: boolean[];
  streak: number;
  wrongStreak: number;
  /** Demotions since the last correct answer. */
  demoteChain: number;
  rescue: boolean;
  mastery: Record<SkillId, number>;
  cards: ReviewCard[];
  /** Highest level ever reached (for "새 코스" ceremonies). */
  best: LevelId;
  /** Levels we were demoted from (re-entry needs the 8-window rule, not a 3-streak). */
  holds: LevelId[];
}

export function initialMastery(p: BktParams = DEFAULT_BKT): Record<SkillId, number> {
  return Object.fromEntries(SKILLS.map((s) => [s, p.pInit])) as Record<SkillId, number>;
}

export function createAdaptiveState(
  start: LevelId,
  settings: AdaptiveSettings = DEFAULT_SETTINGS,
): AdaptiveState {
  return {
    level: start,
    recent: [],
    streak: 0,
    wrongStreak: 0,
    demoteChain: 0,
    rescue: false,
    mastery: initialMastery(settings.bkt),
    cards: [],
    best: start,
    holds: [],
  };
}

export function allowedRange(settings: AdaptiveSettings): { floor: number; ceiling: number } {
  const t = TERM_RANGES[settings.term];
  return {
    floor: levelIndex(settings.floor ?? t.floor),
    ceiling: levelIndex(settings.ceiling ?? t.ceiling),
  };
}

export function isAllowed(spec: LevelSpec, settings: AdaptiveSettings): boolean {
  if (termRank(spec.term) > termRank(TERM_RANGES[settings.term].maxTerm)) return false;
  const { floor, ceiling } = allowedRange(settings);
  const i = levelIndex(spec.id);
  if (i < floor || i > ceiling) return false;
  return settings.challengeEnabled || !spec.challenge;
}

/** Nearest allowed level to `level` (prefer lower: never serve content above the child's grade). */
export function clampLevel(level: LevelId, settings: AdaptiveSettings): LevelId {
  if (isAllowed(levelSpec(level), settings)) return level;
  const i = levelIndex(level);
  for (let d = 1; d < CURRICULUM.length; d++) {
    for (const j of [i - d, i + d]) {
      const spec = CURRICULUM[j];
      if (spec && isAllowed(spec, settings)) return spec.id;
    }
  }
  return TERM_RANGES[settings.term].start;
}

/** Step to the next allowed level index in a direction, skipping disabled challenge levels. */
export function stepLevel(from: LevelId, dir: 1 | -1, settings: AdaptiveSettings): LevelId {
  const { floor, ceiling } = allowedRange(settings);
  let i = levelIndex(from) + dir;
  while (i >= floor && i <= ceiling) {
    const spec = CURRICULUM[i] as LevelSpec;
    if (isAllowed(spec, settings)) return spec.id;
    i += dir;
  }
  return from;
}
