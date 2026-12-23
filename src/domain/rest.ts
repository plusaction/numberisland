import { dayKey } from './day';

/**
 * Gentle rest reminder (SPEC §12 well-being): after `minutes` of play since the last reminder, the island
 * suggests resting the eyes. It never blocks play and nothing counts down (no pressure).
 */
export function restDue(nowMs: number, sinceMs: number, minutes: number): boolean {
  return minutes > 0 && nowMs - sinceMs >= minutes * 60_000;
}

/** Today's play has reached the grown-up's daily reminder (V2 6.4) — a suggestion card, never a lock. */
export function dayDone(
  played: { date: string; ms: number },
  limitMinutes: number,
  nowIso: string,
  tzOffsetMin: number,
): boolean {
  return (
    limitMinutes > 0 && played.date === dayKey(nowIso, tzOffsetMin) && played.ms >= limitMinutes * 60_000
  );
}
