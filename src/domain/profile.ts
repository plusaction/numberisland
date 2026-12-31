/** Saved profile shape (SPEC §15) — pure types + defaults. Validation lives in infra/storage. */
import type { TermSetting } from './curriculum/curriculum';
import { dayKey } from './day';
import { type AdaptiveState, clampLevel, createAdaptiveState, DEFAULT_SETTINGS } from './edu/range';
import { DEFAULT_STEP, type NumberStep } from './edu/steps';
import type { LevelId, SkillId } from './edu/types';
import { type Favors, freshFavors } from './favors';
import { type Festivals, noFestivals } from './festival';
import { type DayCount, noGrowth } from './growth';
import type { Stars } from './scoring/medals';
import { type IslandId, STAGE_IDS, type StageId } from './stage/types';

export const PROFILE_VERSION = 18;
export const MAX_PROFILES = 3;
export const HISTORY_LIMIT = 500;

export type KeymapPreset = 'A' | 'B';
export type QualitySetting = 'auto' | 'ultra' | 'high' | 'balanced' | 'low';

export interface Settings {
  term: TermSetting;
  challengeEnabled: boolean;
  volumes: { bgm: number; sfx: number; voice: number };
  tts: boolean;
  reducedMotion: boolean | 'system';
  highContrast: boolean | 'system';
  quality: QualitySetting;
  keymap: KeymapPreset;
  restMinutes: 0 | 10 | 15 | 20 | 30;
  dailyLimitMinutes: number; // 0 = off
  shakeIntensity: number; // 0..1
  /** The island's number step for every stage (① one-digit, ② with a two-digit, ③ two-digit pairs, D61). */
  numberStep: NumberStep;
  /** No longer used (computer only, D156). It stays in the save: a tab still open on an older version needs it. */
  haptics: boolean;
  /** Grown-up switch: every island's boat is open whatever has been played (D66). */
  allIslands: boolean;
}

export interface AnswerLog {
  qid: string;
  skill: SkillId;
  level: LevelId;
  correct: boolean;
  hints: number;
  ms: number;
  given: number | null;
  answer: number;
  misconception?: string;
  at: string; // ISO time
  stage: StageId;
}

export interface StageStat {
  stars: Stars;
  plays: number;
  bestCorrect: number;
  lastPlayed?: string;
}

/** A map promised for a later day (V3 3.4, rules in `tomorrow.ts`). */
export interface MapGift {
  /** Local day it was promised ("YYYY-MM-DD"): it opens on any later day. */
  day: string;
  stage: StageId;
  /** The map (1–4, counted from 0) it opens. */
  map: number;
}

/** How many of each ordered collection are open at least. */
export interface Kept {
  dex: Partial<Record<StageId, number>>;
  keyrings: number;
  decor: number;
  /** Trophies when the save moved to V3.1: from there one more keyring every so many, on top of the kept ones. */
  keyringsFrom?: number;
  /** An egg already cracking then: it still hatches after as many rounds of its game as it was promised. */
  eggs?: Partial<Record<StageId, number>>;
}
export const noneKept = (): Kept => ({ dex: {}, keyrings: 0, decor: 0 });

export interface Profile {
  id: string;
  nickname: string;
  createdAt: string;
  settings: Settings;
  adaptive: AdaptiveState;
  placementDone: boolean;
  economy: { coins: number; snacks: number };
  trophies: { total: number };
  stageStats: Record<StageId, StageStat>;
  tutorialSeen: Record<StageId, boolean>;
  history: AnswerLog[];
  dailyPlayMs: { date: string; ms: number };
  /** Skills that have had a first success (for ceremonies / "새로 해낸 것"). */
  firsts: SkillId[];
  /** Gift toys collected in the bomb stage, in the order they were won (only ever grows). */
  toys: string[];
  /** Bomb "쉽게" ladder step reached (1–5): goes up one per cleared easy round, never down. */
  bombEasyStep: number;
  /** Open maps per stage (1–5, D62): the next opens when the newest map's mission is met; never closes. */
  maps: Record<StageId, number>;
  /** Challenge badges earned (`stage.kind`); only ever grows. */
  badges: string[];
  /** Snacks fed to the monster friend so far (it grows at set marks). */
  friendFed: number;
  /** How many island decorations the child has already been shown (the rest pop in with a cheer). */
  decorSeen: number;
  /** Days ("YYYY-MM-DD") on which the daily adventure was finished. */
  stamps: string[];
  /** The island the hub last showed (D64): the child comes back to where they were. */
  lastIsland: IslandId;
  /** The "the boat is ready!" card for the rainbow island has been shown (it shows once). */
  island2Seen: boolean;
  /** The same card for the toy-town cloud island (V2 7.3). */
  island3Seen: boolean;
  /** The same card for the coral village under the sea (V3 5.1). */
  island4Seen: boolean;
  /** Wrong-answer notebook (V2 6.3): questions answered right again from the notebook (newest 200). */
  notebookDone: string[];
  /** Keyrings hanging on the bag (V3 3.2; only decoration — which ones are owned comes from `badges`). */
  keyringsOn: string[];
  /** Right answers so far per skill (V3 3.3: the number tree); only ever grows. */
  grown: Record<SkillId, number>;
  /** Right answers per local day, oldest first, the newest 28 play days ("last week's me"). */
  rightDays: DayCount[];
  /** The map promised for "tomorrow" (V3 3.4): opens on the first visit of a later day, however late. */
  gift: MapGift | null;
  /** Number festivals held and the season worn, per island (V3 3.5). */
  festivals: Festivals;
  /** The village friends' favours, per island (v4.0). */
  favors: Favors;
  /** What the quicker marks before V3.1 had already opened: it stays open, whatever the marks say now (P2). */
  kept: Kept;
  version: number;
}

export function defaultSettings(): Settings {
  return {
    term: '1-2',
    challengeEnabled: true,
    volumes: { bgm: 0.5, sfx: 0.8, voice: 0.8 },
    tts: true,
    reducedMotion: 'system',
    highContrast: 'system',
    quality: 'auto',
    keymap: 'B',
    restMinutes: 15,
    dailyLimitMinutes: 40,
    shakeIntensity: 0.5,
    numberStep: DEFAULT_STEP,
    haptics: true,
    allIslands: false,
  };
}

export function defaultProfile(id: string, nickname: string, now: string): Profile {
  const stageStats = Object.fromEntries(
    STAGE_IDS.map((s) => [s, { stars: 0, plays: 0, bestCorrect: 0 }]),
  ) as Record<StageId, StageStat>;
  const tutorialSeen = Object.fromEntries(STAGE_IDS.map((s) => [s, false])) as Record<StageId, boolean>;
  return {
    id,
    nickname,
    createdAt: now,
    settings: defaultSettings(),
    adaptive: createAdaptiveState('A1'),
    placementDone: false,
    economy: { coins: 0, snacks: 0 },
    trophies: { total: 0 },
    stageStats,
    tutorialSeen,
    history: [],
    dailyPlayMs: { date: now.slice(0, 10), ms: 0 },
    firsts: [],
    toys: [],
    bombEasyStep: 1,
    maps: allMaps(),
    badges: [],
    friendFed: 0,
    decorSeen: 0,
    stamps: [],
    lastIsland: 1,
    island2Seen: false,
    island3Seen: false,
    island4Seen: false,
    notebookDone: [],
    keyringsOn: [],
    grown: noGrowth(),
    rightDays: [],
    gift: null,
    festivals: noFestivals(),
    favors: freshFavors(),
    kept: noneKept(),
    version: PROFILE_VERSION,
  };
}

/** Append to the history ring buffer (keeps the newest HISTORY_LIMIT). */
export function pushHistory(history: readonly AnswerLog[], entry: AnswerLog): AnswerLog[] {
  const out = [...history, entry];
  return out.length > HISTORY_LIMIT ? out.slice(out.length - HISTORY_LIMIT) : out;
}

/**
 * Keep a stored profile inside its school term (D15): a level saved before the grade-1 cap (e.g. B1)
 * is moved to the nearest allowed level. Nothing earned is touched (P2).
 */
export function fitProfileToTerm(p: Profile): Profile {
  const settings = {
    ...DEFAULT_SETTINGS,
    term: p.settings.term,
    challengeEnabled: p.settings.challengeEnabled,
  };
  const level = clampLevel(p.adaptive.level, settings);
  const best = clampLevel(p.adaptive.best, settings);
  if (level === p.adaptive.level && best === p.adaptive.best) return p;
  return { ...p, adaptive: { ...p.adaptive, level, best, recent: [], streak: 0, wrongStreak: 0 } };
}

/**
 * Count play time for today's total (the grown-up menu shows it; nothing is ever blocked by it).
 * A new day (the child's own midnight, not UTC's) starts the count again.
 */
export function addPlayTime(p: Profile, ms: number, nowIso: string, tzOffsetMin: number): Profile {
  const date = dayKey(nowIso, tzOffsetMin);
  const add = Math.max(0, Math.round(ms));
  const base = p.dailyPlayMs.date === date ? p.dailyPlayMs.ms : 0;
  return { ...p, dailyPlayMs: { date, ms: base + add } };
}

/** Every stage starts with its first map open. */
export function allMaps(): Record<StageId, number> {
  const m = {} as Record<StageId, number>;
  for (const s of STAGE_IDS) m[s] = 1;
  return m;
}
