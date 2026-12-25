/**
 * The number tree and "last week's me" (V3 3.3, SPEC §12.2) — pure rules.
 * Every skill grows by the right answers it has had so far, a count that only ever rises, so the tree never
 * shrinks and a slip changes nothing (P2). The weekly line compares the child with their own last week only.
 */
import { BALANCE } from './balance';
import { dayKey } from './day';
import { maxStepForTerm, NUMBER_STEPS, STEP_SOURCES } from './edu/steps';
import { SKILLS, type SkillId } from './edu/types';

/** 0 nothing yet, 1 a leaf, 2 a blossom, 3 a fruit. */
export type GrowthStage = 0 | 1 | 2 | 3;

/** Right answers given on one local calendar day. */
export interface DayCount {
  /** YYYY-MM-DD */
  d: string;
  n: number;
}

/** The two saved fields this module owns. */
export interface Growth {
  grown: Record<SkillId, number>;
  rightDays: DayCount[];
}

export const noGrowth = (): Record<SkillId, number> =>
  Object.fromEntries(SKILLS.map((s) => [s, 0])) as Record<SkillId, number>;

export function growthStage(right: number): GrowthStage {
  let s: GrowthStage = 0;
  BALANCE.growth.at.forEach((need, i) => {
    if (right >= need) s = (i + 1) as GrowthStage;
  });
  return s;
}

/** Right answers still to go until the next leaf / blossom / fruit; null once the fruit is there. */
export function toNextStage(right: number): number | null {
  const need = BALANCE.growth.at.find((n) => right < n);
  return need === undefined ? null : need - right;
}

/** Add a round's right answers to the skills and to that day (wrong ones change nothing). */
export function addRight(
  before: Growth,
  answers: readonly { skill: SkillId; correct: boolean }[],
  day: string,
): Growth {
  const right = answers.filter((a) => a.correct);
  if (right.length === 0) return { grown: before.grown, rightDays: before.rightDays };
  const grown = { ...before.grown };
  for (const a of right) grown[a.skill] = (grown[a.skill] ?? 0) + 1;
  const was = before.rightDays.find((x) => x.d === day)?.n ?? 0;
  const rightDays = [...before.rightDays.filter((x) => x.d !== day), { d: day, n: was + right.length }]
    .sort((a, b) => (a.d < b.d ? -1 : 1))
    .slice(-BALANCE.growth.keepDays);
  return { grown, rightDays };
}

/** Skills that reached a new stage between two states, in tree order. */
export function newGrowth(
  before: Record<SkillId, number>,
  after: Record<SkillId, number>,
): { skill: SkillId; stage: GrowthStage }[] {
  return SKILLS.filter((s) => growthStage(after[s] ?? 0) > growthStage(before[s] ?? 0)).map((skill) => ({
    skill,
    stage: growthStage(after[skill] ?? 0),
  }));
}

const DAY = 86_400_000;
const at = (day: string) => Date.parse(`${day}T00:00:00Z`);
const key = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The Monday of a day's week. */
export function weekStart(day: string): string {
  const ms = at(day);
  return key(ms - ((new Date(ms).getUTCDay() + 6) % 7) * DAY);
}

export interface WeekCompare {
  /** Right answers this week so far (from Monday). */
  now: number;
  /** Right answers in the whole of last week. */
  last: number;
  /** How many more than last week — only when it is more and there was a last week; else 0 (never a shortfall). */
  more: number;
}

export function weekCompare(days: readonly DayCount[], today: string): WeekCompare {
  const monday = weekStart(today);
  const lastMonday = key(at(monday) - 7 * DAY);
  const nextMonday = key(at(monday) + 7 * DAY);
  let now = 0;
  let last = 0;
  for (const x of days) {
    if (x.d >= monday && x.d < nextMonday) now += x.n;
    else if (x.d >= lastMonday && x.d < monday) last += x.n;
  }
  return { now, last, more: last > 0 && now > last ? now - last : 0 };
}

/** In the question sources, but no stage puts it on screen (tests/unit/growth.test.ts checks this by playing). */
const NEVER_ASKED: readonly SkillId[] = ['COMPARE_EXPR'];

/**
 * The branches a child's tree has: the skills the stages can really ask at the grown-up's term (so no branch
 * stays bare for ever), plus any skill that already grew — in the fixed order of `SKILLS`. What only the fourth
 * island asks (RELATION, WORD) joins with its first leaf: before the island opens it could not grow.
 */
export function growthSkills(term: '1-1' | '1-2' | '2-1' | '2-2', grown: Record<SkillId, number>): SkillId[] {
  const asked = new Set<SkillId>();
  for (const step of NUMBER_STEPS)
    if (step <= maxStepForTerm(term))
      for (const src of [...STEP_SOURCES[step].easy, ...STEP_SOURCES[step].carry]) asked.add(src.skill);
  for (const s of NEVER_ASKED) asked.delete(s);
  return SKILLS.filter((s) => asked.has(s) || (grown[s] ?? 0) > 0);
}

/**
 * The tree of a profile saved before it was counted (v12 → v13): what the kept answers show, and a skill whose
 * fruit already hung on the old tree (mastery at the old mark) keeps it. Tolerates broken rows.
 */
export function seedGrowth(history: unknown, mastery: unknown, tzOffsetMin: number): Growth {
  let g: Growth = { grown: noGrowth(), rightDays: [] };
  const perDay = new Map<string, { skill: SkillId; correct: boolean }[]>();
  for (const row of Array.isArray(history) ? history : []) {
    const a = (row ?? {}) as { skill?: unknown; correct?: unknown; at?: unknown };
    if (a.correct !== true || !SKILLS.includes(a.skill as SkillId)) continue;
    if (typeof a.at !== 'string' || Number.isNaN(Date.parse(a.at))) continue;
    const day = dayKey(a.at, tzOffsetMin);
    perDay.set(day, [...(perDay.get(day) ?? []), { skill: a.skill as SkillId, correct: true }]);
  }
  for (const [day, rows] of perDay) g = addRight(g, rows, day);
  const known = (mastery ?? {}) as Partial<Record<SkillId, unknown>>;
  const fruit = BALANCE.growth.at[2];
  for (const s of SKILLS) {
    const m = known[s];
    if (typeof m === 'number' && m >= BALANCE.growth.oldFruitMastery)
      g.grown[s] = Math.max(g.grown[s], fruit);
  }
  return g;
}
