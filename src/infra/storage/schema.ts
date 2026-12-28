/** Valibot schema + migrations for saved profiles (SPEC §8.3). */
import * as v from 'valibot';
import { BALANCE } from '../../domain/balance';
import { LEVEL_IDS, SKILLS } from '../../domain/edu/types';
import { FAVORS, FAVORS_PER_ISLAND, freshFavors } from '../../domain/favors';
import { noFestivals } from '../../domain/festival';
import { seedGrowth } from '../../domain/growth';
import { KEYRINGS } from '../../domain/keyrings';
import { allMaps, defaultProfile, PROFILE_VERSION, type Profile } from '../../domain/profile';
import { ISLAND_IDS, STAGE_IDS } from '../../domain/stage/types';

const levelId = v.picklist(LEVEL_IDS);
const skillId = v.picklist(SKILLS);
const stageId = v.picklist(STAGE_IDS);
const nonNeg = v.pipe(v.number(), v.minValue(0));
const seasonNo = v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(3));
const festival = v.object({ held: seasonNo, worn: seasonNo });
const prob = v.pipe(v.number(), v.minValue(0), v.maxValue(1));

const settings = v.object({
  term: v.picklist(['1-1', '1-2', '2-1', '2-2']),
  challengeEnabled: v.boolean(),
  volumes: v.object({ bgm: prob, sfx: prob, voice: prob }),
  tts: v.boolean(),
  reducedMotion: v.union([v.boolean(), v.literal('system')]),
  highContrast: v.union([v.boolean(), v.literal('system')]),
  quality: v.picklist(['auto', 'ultra', 'high', 'balanced', 'low']),
  keymap: v.picklist(['A', 'B']),
  restMinutes: v.picklist([0, 10, 15, 20, 30]),
  dailyLimitMinutes: nonNeg,
  shakeIntensity: prob,
  numberStep: v.picklist([1, 2, 3, 4, 5]),
  haptics: v.boolean(),
  allIslands: v.boolean(),
});

const card = v.object({
  id: v.string(),
  stability: v.number(),
  difficulty: v.number(),
  due: v.number(),
  lapses: nonNeg,
  reps: nonNeg,
});

const adaptive = v.object({
  level: levelId,
  recent: v.array(v.boolean()),
  streak: nonNeg,
  wrongStreak: nonNeg,
  demoteChain: nonNeg,
  rescue: v.boolean(),
  mastery: v.record(skillId, prob),
  cards: v.array(card),
  best: levelId,
  holds: v.array(levelId),
});

const answerLog = v.object({
  qid: v.string(),
  skill: skillId,
  level: levelId,
  correct: v.boolean(),
  hints: nonNeg,
  ms: nonNeg,
  given: v.nullable(v.number()),
  answer: v.number(),
  misconception: v.optional(v.string()),
  at: v.string(),
  stage: stageId,
});

const stageStat = v.object({
  stars: v.picklist([0, 1, 2, 3]),
  plays: nonNeg,
  bestCorrect: nonNeg,
  lastPlayed: v.optional(v.string()),
});

const kept3 = v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(3));

const favor = v.object({
  done: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(FAVORS_PER_ISLAND)),
  from: nonNeg,
});

export const ProfileSchema = v.object({
  id: v.pipe(v.string(), v.minLength(1)),
  nickname: v.pipe(v.string(), v.maxLength(12)),
  createdAt: v.string(),
  settings,
  adaptive,
  placementDone: v.boolean(),
  economy: v.object({ coins: nonNeg, snacks: nonNeg }),
  trophies: v.object({ total: nonNeg }),
  stageStats: v.record(stageId, stageStat),
  tutorialSeen: v.record(stageId, v.boolean()),
  history: v.array(answerLog),
  dailyPlayMs: v.object({ date: v.string(), ms: nonNeg }),
  firsts: v.array(skillId),
  toys: v.array(v.pipe(v.string(), v.maxLength(24))),
  bombEasyStep: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(5)),
  maps: v.record(stageId, v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(5))),
  badges: v.array(v.pipe(v.string(), v.maxLength(40))),
  friendFed: nonNeg,
  decorSeen: nonNeg,
  stamps: v.array(v.pipe(v.string(), v.maxLength(10))),
  lastIsland: v.picklist(ISLAND_IDS),
  island2Seen: v.boolean(),
  island3Seen: v.boolean(),
  island4Seen: v.boolean(),
  notebookDone: v.array(v.pipe(v.string(), v.maxLength(80))),
  keyringsOn: v.array(v.pipe(v.string(), v.maxLength(12))),
  grown: v.record(skillId, nonNeg),
  rightDays: v.array(v.object({ d: v.pipe(v.string(), v.maxLength(10)), n: nonNeg })),
  gift: v.nullable(
    v.object({
      day: v.pipe(v.string(), v.maxLength(10)),
      stage: stageId,
      map: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(4)),
    }),
  ),
  festivals: v.object({ 1: festival, 2: festival, 3: festival, 4: festival }),
  favors: v.object({ 1: favor, 2: favor, 3: favor, 4: favor }),
  kept: v.object({
    dex: v.record(stageId, kept3),
    keyrings: nonNeg,
    decor: nonNeg,
    keyringsFrom: v.optional(nonNeg),
    eggs: v.optional(v.record(stageId, nonNeg)),
  }),
  version: v.literal(PROFILE_VERSION),
});

type Raw = Record<string, unknown>;

/** Ordered migrations: index n migrates version n → n+1. Version 0 = pre-release drafts. */
const MIGRATIONS: ((p: Raw, tzOffsetMin: number) => Raw)[] = [
  (p) => ({ ...p, firsts: Array.isArray(p.firsts) ? p.firsts : [], version: 1 }),
  (p) => ({ ...p, toys: Array.isArray(p.toys) ? p.toys : [], version: 2 }),
  (p) => ({ ...p, bombEasyStep: 1, version: 3 }),
  // v4: badges, friend feeding, decorations, daily stamps — all start empty, nothing earned is touched
  (p) => ({ ...p, badges: [], friendFed: 0, decorSeen: 0, stamps: [], version: 4 }),
  // v5: one number step for every stage (starts at ①, D61) and press vibration (on); other settings kept
  (p) => ({
    ...p,
    settings: { ...((p.settings as Raw | undefined) ?? {}), numberStep: 1, haptics: true },
    version: 5,
  }),
  // v6: five maps per stage, the first one open everywhere (D62)
  (p) => ({ ...p, maps: allMaps(), version: 6 }),
  // v7: the rainbow island (D64) — its three stages get empty records, the hub starts on the first island
  (p) => ({
    ...p,
    stageStats: fillStages(p.stageStats, () => ({ stars: 0, plays: 0, bestCorrect: 0 })),
    tutorialSeen: fillStages(p.tutorialSeen, () => false),
    maps: fillStages(p.maps, () => 1),
    lastIsland: 1,
    island2Seen: false,
    version: 7,
  }),
  (p) => ({ ...p, settings: { ...((p.settings as Raw | undefined) ?? {}), allIslands: false }, version: 8 }),
  // v8 → v9 (D70): five more rainbow-island stages get empty records; every existing entry is kept
  (p) => ({
    ...p,
    stageStats: fillStages(p.stageStats, () => ({ stars: 0, plays: 0, bestCorrect: 0 })),
    tutorialSeen: fillStages(p.tutorialSeen, () => false),
    maps: fillStages(p.maps, () => 1),
    version: 9,
  }),
  // v9 → v10 (V2 6.3): the wrong-answer notebook starts empty
  (p) => ({ ...p, notebookDone: [], version: 10 }),
  // v10 → v11 (V2 7.3): the toy-town cloud island — its stages get empty records, its boat card is unseen
  (p) => ({
    ...p,
    stageStats: fillStages(p.stageStats, () => ({ stars: 0, plays: 0, bestCorrect: 0 })),
    tutorialSeen: fillStages(p.tutorialSeen, () => false),
    maps: fillStages(p.maps, () => 1),
    island3Seen: false,
    version: 11,
  }),
  // v11 → v12 (V3 3.2): nothing hangs on the bag yet; the keyrings themselves come from the badges already kept
  (p) => ({ ...p, keyringsOn: [], version: 12 }),
  // v12 → v13 (V3 3.3): the number tree counts right answers — filled from the kept answers; old fruits stay
  (p, tz) => ({
    ...p,
    ...seedGrowth(p.history, (p.adaptive as Raw | undefined)?.mastery, tz),
    version: 13,
  }),
  // v13 → v14 (V3 3.4): no map is promised yet (the first finished round promises one)
  (p) => ({ ...p, gift: null, version: 14 }),
  // v14 → v15 (V3 3.5): no festival was held yet; the stars already won open them one by one on the island
  (p) => ({ ...p, festivals: noFestivals(), version: 15 }),
  // v15 → v16 (V3 5.1): the coral village — its four stages get empty records, its festivals none held yet
  (p) => ({
    ...p,
    stageStats: fillStages(p.stageStats, () => ({ stars: 0, plays: 0, bestCorrect: 0 })),
    tutorialSeen: fillStages(p.tutorialSeen, () => false),
    maps: fillStages(p.maps, () => 1),
    festivals: { ...noFestivals(), ...((p.festivals as Raw | undefined) ?? {}) },
    island4Seen: false,
    version: 16,
  }),
  // v16 → v17 (V3.1 4.2): new things come more slowly from now on — everything the old marks opened stays open
  (p) => ({ ...p, kept: keptFromOldMarks(p), version: 17 }),
  // v17 → v18 (v4.0): the village friends' first favours, counted from the rounds already played
  (p) => ({ ...p, favors: freshFavors(p), version: 18 }),
];

/** Counts what a save had open under the marks before V3.1 (dex guests, keyrings, island decorations). */
function keptFromOldMarks(p: Raw): Raw {
  const old = BALANCE.beforeV17;
  const num = (x: unknown) => (typeof x === 'number' && x > 0 ? x : 0);
  const dex: Record<string, number> = {};
  const eggs: Record<string, number> = {};
  const stats = (p.stageStats as Record<string, Raw | undefined> | undefined) ?? {};
  for (const s of STAGE_IDS) {
    const plays = num(stats[s]?.plays);
    const open = old.dexPlays.filter((n) => plays >= n).length;
    if (open > 0) dex[s] = open;
    // the next egg was already cracking: its promise stands
    const next = old.dexPlays[open];
    if (open > 0 && next !== undefined) eggs[s] = next;
  }
  const badges = Array.isArray(p.badges) ? p.badges.length : 0;
  const one = old.keyringsOneEach;
  const keyrings = Math.min(KEYRINGS.length, badges <= one ? badges : one + Math.floor((badges - one) / 2));
  const coins = num((p.economy as Raw | undefined)?.coins);
  const keyringsFrom = num((p.trophies as Raw | undefined)?.total);
  return { dex, eggs, keyrings, keyringsFrom, decor: old.decorAt.filter((n) => coins >= n).length };
}

/** Add a record entry for every stage that has none (keeps every existing entry as it is). */
function fillStages<T>(rec: unknown, make: () => T): Raw {
  const out: Raw = { ...((rec as Raw | undefined) ?? {}) };
  for (const s of STAGE_IDS) if (!(s in out)) out[s] = make();
  return out;
}

/** A favour counts from a number of rounds that was played: a lost count must not make the friend wait longer. */
function countFavors(p: Profile): Profile {
  const favors = { ...p.favors };
  for (const i of ISLAND_IDS) {
    const { done, from } = favors[i];
    const stage = FAVORS[i][done]?.stage;
    const plays = stage ? ((p.stageStats as Partial<Profile['stageStats']>)[stage]?.plays ?? 0) : from;
    if (from > plays) favors[i] = { done, from: plays };
  }
  return { ...p, favors };
}

export interface LoadResult {
  profile: Profile;
  /** What happened, for the parent log. */
  repaired: string[];
}

/**
 * Migrate + validate. Corrupt fields are repaired from defaults instead of throwing away progress:
 * counters never go down (P2) and unknown levels fall back to the nearest valid default.
 */
export function parseProfile(
  input: unknown,
  now = new Date().toISOString(),
  tzOffsetMin = new Date().getTimezoneOffset(),
): LoadResult {
  const repaired: string[] = [];
  if (typeof input !== 'object' || input === null) throw new Error('profile is not an object');
  let raw = { ...(input as Raw) };
  let version = typeof raw.version === 'number' ? raw.version : 0;
  if (version > PROFILE_VERSION) throw new Error(`profile from a newer app version (${version})`);
  while (version < PROFILE_VERSION) {
    const m = MIGRATIONS[version];
    if (!m) throw new Error(`no migration from ${version}`);
    raw = m(raw, tzOffsetMin);
    version++;
    repaired.push(`migrated to v${version}`);
  }
  const first = v.safeParse(ProfileSchema, raw);
  if (first.success) return { profile: countFavors(first.output as Profile), repaired };

  // Field-level repair: keep every valid piece, replace only what is broken (P2: progress never lost).
  const base = defaultProfile(
    typeof raw.id === 'string' && raw.id ? raw.id : `p-${Date.now()}`,
    '탐험대원',
    now,
  );
  const fixed = repairEntries(
    ProfileSchema.entries as Record<string, v.GenericSchema>,
    raw,
    base as unknown as Raw,
    '',
    repaired,
  );
  const second = v.safeParse(ProfileSchema, fixed);
  if (!second.success) throw new Error('profile could not be repaired');
  return { profile: countFavors(second.output as Profile), repaired };
}

type Schemaish = v.GenericSchema & {
  type?: string;
  entries?: Record<string, v.GenericSchema>;
  item?: v.GenericSchema;
  value?: v.GenericSchema;
};

/** Picked, not earned: a broken choice goes back to its default, never to the hardest step or a far island. */
const CHOICES = /^(settings\.(numberStep|restMinutes)|lastIsland)$/;

/** Repair one value against its schema, recursing into objects, arrays (drop bad items) and records (per key). */
function repairValue(
  schema: v.GenericSchema,
  value: unknown,
  fallback: unknown,
  path: string,
  log: string[],
): unknown {
  const ok = v.safeParse(schema, value);
  if (ok.success) return ok.output;
  const sch = schema as Schemaish;
  if (
    sch.type === 'object' &&
    sch.entries &&
    value &&
    typeof value === 'object' &&
    fallback &&
    typeof fallback === 'object'
  ) {
    return repairEntries(sch.entries, value as Raw, fallback as Raw, `${path}.`, log);
  }
  if (sch.type === 'array' && sch.item && Array.isArray(value)) {
    const item = sch.item;
    const kept = value.filter((x) => v.safeParse(item, x).success);
    log.push(`dropped ${value.length - kept.length} bad ${path} item(s)`);
    return kept.map((x) => v.parse(item, x));
  }
  if (
    sch.type === 'record' &&
    sch.value &&
    value &&
    typeof value === 'object' &&
    fallback &&
    typeof fallback === 'object'
  ) {
    const out: Raw = { ...(fallback as Raw) };
    for (const [k, def] of Object.entries(fallback as Raw)) {
      out[k] = repairValue(sch.value, (value as Raw)[k], def, `${path}.${k}`, log);
    }
    return out;
  }
  // a number out of its range goes to the nearest one that fits instead of being wiped (six open maps → five, not one)
  if (typeof value === 'number' && Number.isFinite(value) && typeof fallback === 'number') {
    const floor = Math.floor(Math.max(0, value));
    const near = CHOICES.test(path)
      ? []
      : Array.from({ length: Math.min(floor, 5) + 1 }, (_, i) => Math.min(floor, 5) - i);
    for (const n of [Math.max(0, value), floor, ...near]) {
      if (!v.safeParse(schema, n).success) continue;
      log.push(`clamped ${path}`);
      return n;
    }
  }
  log.push(`reset ${path}`);
  return fallback;
}

function repairEntries(
  entries: Record<string, v.GenericSchema>,
  raw: Raw,
  fallback: Raw,
  prefix: string,
  log: string[],
): Raw {
  const out: Raw = { ...fallback };
  for (const [key, schema] of Object.entries(entries)) {
    out[key] = repairValue(schema, raw[key], fallback[key], `${prefix}${key}`, log);
  }
  return out;
}
