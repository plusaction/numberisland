/**
 * Two tabs of the game may both have won something since they last agreed (V3.1 5.1). A three-way merge:
 * `base` is what both started from, `mine` this tab's profile, `theirs` what the other tab has saved.
 * What was earned on either side is kept (P2): counters add up both gains, records keep the better one,
 * collections keep both finds. Anything else (settings, the friend's name): the side that changed it wins.
 */
import { BALANCE } from './balance';
import { type AnswerLog, HISTORY_LIMIT, type Profile } from './profile';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Same content, whatever the order of the keys (an absent key equals an undefined one). */
export function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (!isObj(a) || !isObj(b)) return false;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => same(a[k], b[k]));
}

/** One rule for one field; only asked when both sides changed it. */
type Rule = (base: unknown, mine: unknown, theirs: unknown) => unknown;
const num = (v: unknown) => (typeof v === 'number' ? v : 0);
const list = <T>(v: unknown) => (Array.isArray(v) ? (v as T[]) : []);

const add: Rule = (b, m, t) => Math.max(0, num(m) + num(t) - num(b));
const best: Rule = (_b, m, t) => Math.max(num(m), num(t));
const either: Rule = (_b, m, t) => Boolean(m || t);
/** Mine first: used where it cannot be put together (a setting, the level the child is at). */
const mineWins: Rule = (_b, m) => m;
const later: Rule = (_b, m, t) => (String(m ?? '') > String(t ?? '') ? m : t);
/** Everything in their list, then what only this tab has found. */
const union: Rule = (_b, m, t) => {
  const out = [...list<unknown>(t)];
  for (const x of list<unknown>(m)) if (!out.some((y) => same(x, y))) out.push(x);
  return out;
};
/** An object whose fields each have their own rule. */
const each =
  (rules: Record<string, Rule> | Rule): Rule =>
  (b, m, t) => {
    const [bo, mo, to] = [b, m, t].map((v) => (isObj(v) ? v : {})) as [Obj, Obj, Obj];
    const out: Obj = {};
    for (const k of new Set([...Object.keys(to), ...Object.keys(mo)])) {
      const rule = typeof rules === 'function' ? rules : (rules[k] ?? mineWins);
      const v = field(rule, bo[k], mo[k], to[k]);
      if (v !== undefined) out[k] = v;
    }
    return out;
  };
/** Only one side changed it: that side. Both: the rule. */
const field = (rule: Rule, b: unknown, m: unknown, t: unknown) =>
  same(m, b) ? t : same(t, b) ? m : rule(b, m, t);

const history: Rule = (b, m, t) => {
  const known = new Set(list<AnswerLog>(b).map((x) => JSON.stringify(x)));
  const fresh = list<AnswerLog>(m).filter((x) => !known.has(JSON.stringify(x)));
  return [...list<AnswerLog>(t), ...fresh].sort((x, y) => x.at.localeCompare(y.at)).slice(-HISTORY_LIMIT);
};
const days: Rule = (b, m, t) => {
  const count = (v: unknown) => new Map(list<{ d: string; n: number }>(v).map((x) => [x.d, x.n]));
  const [bd, md, td] = [count(b), count(m), count(t)];
  return [...new Set([...td.keys(), ...md.keys()])]
    .sort()
    .map((d) => ({ d, n: add(bd.get(d), md.get(d), td.get(d)) as number }))
    .slice(-BALANCE.growth.keepDays);
};
/** Minutes played: both tabs' on the same day, else the newer day's. */
const played: Rule = (b, m, t) => {
  const [bp, mp, tp] = [b, m, t] as { date: string; ms: number }[];
  if (!bp || !mp || !tp) return m;
  if (mp.date !== tp.date) return mp.date > tp.date ? mp : tp;
  return { date: mp.date, ms: add(bp.date === mp.date ? bp.ms : 0, mp.ms, tp.ms) };
};

/** The friends' favours: the tab that got further; at the same one, the earlier start (rounds count on both). */
const further: Rule = (_b, m, t) => {
  const [mf, tf] = [m, t] as { done: number; from: number }[];
  if (!mf || !tf || mf.done === tf.done) return (mf?.from ?? 0) <= (tf?.from ?? 0) ? m : t;
  return mf.done > tf.done ? m : t;
};

const RULES: Partial<Record<keyof Profile, Rule>> = {
  settings: each({ volumes: each(mineWins) }),
  placementDone: either,
  economy: each(add),
  trophies: each(add),
  stageStats: each(each({ stars: best, plays: add, bestCorrect: best, lastPlayed: later })),
  tutorialSeen: each(either),
  history,
  dailyPlayMs: played,
  firsts: union,
  toys: union,
  bombEasyStep: best,
  maps: each(best),
  badges: union,
  friendFed: add,
  decorSeen: best,
  stamps: union,
  island2Seen: either,
  island3Seen: either,
  island4Seen: either,
  notebookDone: union,
  grown: each(add),
  rightDays: days,
  festivals: each(each({ held: best })),
  favors: each(further),
  kept: each({ dex: each(best), keyrings: best, decor: best, eggs: each(mineWins) }),
};

export function mergeProfiles(base: Profile, mine: Profile, theirs: Profile): Profile {
  if (same(mine, theirs) || same(theirs, base)) return mine;
  if (same(mine, base)) return theirs;
  return each(RULES as Record<string, Rule>)(base, mine, theirs) as Profile;
}
