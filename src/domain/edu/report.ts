/**
 * Grown-up report + wrong-answer notebook (V2 6.2/6.3) — pure reads of the saved answer history.
 * Nothing here changes a profile; the notebook only hides a question once it was answered right again.
 */
import { dayKey } from '../day';
import type { AnswerLog } from '../profile';
import type { SkillId } from './types';

export interface SkillLine {
  skill: SkillId;
  n: number;
  correct: number;
  /** 0..1 */
  rate: number;
}

export interface DayLine {
  /** YYYY-MM-DD */
  date: string;
  n: number;
  correct: number;
}

export interface LearningReport {
  total: number;
  correct: number;
  skills: SkillLine[];
  days: DayLine[];
  misconceptions: { tag: string; n: number }[];
}

const DAY = 86_400_000;

/** Skills by how often they came up (most first), the last 7 days (oldest first), the 3 most frequent slips. */
export function learningReport(
  history: readonly AnswerLog[],
  nowIso: string,
  tzOffsetMin: number,
): LearningReport {
  const dayOf = (iso: string) => dayKey(iso, tzOffsetMin);
  const bySkill = new Map<SkillId, { n: number; correct: number }>();
  const tags = new Map<string, number>();
  let correct = 0;
  for (const a of history) {
    const s = bySkill.get(a.skill) ?? { n: 0, correct: 0 };
    s.n++;
    if (a.correct) {
      s.correct++;
      correct++;
    }
    bySkill.set(a.skill, s);
    if (!a.correct && a.misconception) tags.set(a.misconception, (tags.get(a.misconception) ?? 0) + 1);
  }
  const skills = [...bySkill.entries()]
    .map(([skill, s]) => ({ skill, n: s.n, correct: s.correct, rate: s.correct / s.n }))
    .sort((a, b) => b.n - a.n || a.skill.localeCompare(b.skill));
  const today = Date.parse(`${dayOf(nowIso)}T00:00:00Z`);
  const days: DayLine[] = [];
  for (let i = 6; i >= 0; i--)
    days.push({ date: new Date(today - i * DAY).toISOString().slice(0, 10), n: 0, correct: 0 });
  for (const a of history) {
    const d = days.find((x) => x.date === dayOf(a.at));
    if (!d) continue;
    d.n++;
    if (a.correct) d.correct++;
  }
  const misconceptions = [...tags.entries()]
    .map(([tag, n]) => ({ tag, n }))
    .sort((a, b) => b.n - a.n || a.tag.localeCompare(b.tag))
    .slice(0, 3);
  return { total: history.length, correct, skills, days, misconceptions };
}

/** A notebook question rebuilt from its id: the numbers in order, the signs, and which one is hidden. */
export interface NoteQuestion {
  qid: string;
  operands: number[];
  ops: ('+' | '-')[];
  /** Index of the hidden operand, or -1 for the result. */
  missing: number;
  answer: number;
  /** The number the child gave last time (one of the choices again, so the slip can be looked at). */
  given: number | null;
}

/**
 * Read `${level}:${skill}|${form}|operands|ops|missing|…` (see `mathKey`). Only plain expressions, story
 * sums (asked again as the bare sum) and fill-the-box questions can be asked again away from their stage; anything else returns null.
 */
export function parseQid(qid: string): Omit<NoteQuestion, 'answer' | 'given'> | null {
  const body = qid.slice(qid.indexOf(':') + 1);
  const [, form, nums, signs, miss, , word] = body.split('|');
  const story = form === 'WORD' && word !== 'GROUPS'; // so many bags of so many: not a sum to write out
  if ((form !== 'EXPR' && form !== 'MISSING' && !story) || !nums || signs === undefined) return null;
  const operands = nums.split(',').map(Number);
  const ops = [...signs].map((c) => (c === '+' ? '+' : '-')) as ('+' | '-')[];
  if (operands.some((n) => !Number.isInteger(n) || n < 0) || ops.length !== operands.length - 1) return null;
  const missing = form === 'MISSING' && miss !== undefined && miss !== '' ? Number(miss) : -1;
  if (!Number.isInteger(missing) || missing < -1 || missing >= operands.length) return null;
  // a plain sum reads big number first (the key stores it smallest first)
  if (missing === -1 && ops.every((o) => o === '+')) operands.sort((a, b) => b - a);
  return { qid, operands, ops, missing };
}

export const NOTEBOOK_SIZE = 12;

/**
 * Recent slips worth another go: newest first, one per question, without the ones answered right since
 * (in play or in the notebook — `done`).
 */
export function notebook(history: readonly AnswerLog[], done: readonly string[]): NoteQuestion[] {
  const fixed = new Set(done);
  const seen = new Set<string>();
  const out: NoteQuestion[] = [];
  for (let i = history.length - 1; i >= 0 && out.length < NOTEBOOK_SIZE; i--) {
    const a = history[i];
    if (!a || seen.has(a.qid)) continue;
    seen.add(a.qid);
    // the newest try decides: right this time means it is learned
    if (a.correct || fixed.has(a.qid)) continue;
    const q = parseQid(a.qid);
    if (q) out.push({ ...q, answer: a.answer, given: a.given });
  }
  return out;
}

/** The sum written out with the hidden slot as □ (`27 + □ = 42`, or `27 + 15 = □`). */
export function noteText(q: NoteQuestion): string {
  const value = q.operands.reduce((acc, n, i) => (i === 0 ? n : q.ops[i - 1] === '+' ? acc + n : acc - n), 0);
  const parts: string[] = [];
  q.operands.forEach((n, i) => {
    if (i > 0) parts.push(q.ops[i - 1] === '+' ? '+' : '−');
    parts.push(i === q.missing ? '□' : String(n));
  });
  return `${parts.join(' ')} = ${q.missing === -1 ? '□' : value}`;
}

/** Three choices: the answer, last time's slip (when it was a number) and a near neighbour, in a fixed order. */
export function noteChoices(q: NoteQuestion): number[] {
  const set = new Set<number>([q.answer]);
  if (q.given !== null && q.given >= 0) set.add(q.given);
  for (const d of [1, -1, 2, -2, 10, -10]) {
    if (set.size >= 3) break;
    const c = q.answer + d;
    if (c >= 0) set.add(c);
  }
  return [...set].sort((a, b) => a - b);
}

/** Keep the newest `limit` notebook ids (the list only grows until it is trimmed from the old end). */
export function markLearned(done: readonly string[], qid: string, limit = 200): string[] {
  if (done.includes(qid)) return [...done];
  const out = [...done, qid];
  return out.length > limit ? out.slice(out.length - limit) : out;
}
