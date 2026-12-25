import type { Choice, Question } from '../../domain/edu/types';

/**
 * The answers for a stage with exactly three places (three lanes, three gates), in the order the question lists
 * them. A question offers up to four: the right one is always among the three shown (V3 7.3 — the shoal's gates
 * dropped the fourth, and with it, one time in four, the right answer).
 */
export function threeChoices(q: Pick<Question, 'choices' | 'answer'>): Choice[] {
  const seen = new Set<number>();
  const out: Choice[] = [];
  for (const c of q.choices) {
    if (c.display !== undefined || seen.has(c.value)) continue;
    seen.add(c.value);
    out.push(c);
  }
  const three = out.slice(0, 3);
  if (!three.some((c) => c.value === q.answer)) {
    const right = out.find((c) => c.value === q.answer);
    // which place it takes follows from the numbers (no fixed "always on the right")
    if (right) three[q.answer % 3] = right;
  }
  return three;
}
