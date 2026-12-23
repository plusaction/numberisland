/**
 * "내일은 ○○ 지도가 열려요" (V3 3.4, A5): after a round the calendar day fixes one locked map as tomorrow's
 * present. It is written into the profile as a promise, so what was announced is exactly what comes, and it opens
 * on the first visit of any later day — tomorrow or a month from now. No countdown, no luck, nothing to miss
 * (P2, expectation ethics); one present at a time, and only a day with play makes the next one.
 */
import { islandOpen } from './islands';
import { MAP_COUNT } from './maps';
import { hashText } from './meta';
import type { MapGift, Profile } from './profile';
import { islandOf, type StageId } from './stage/types';

type GiftProfile = Pick<Profile, 'gift' | 'maps' | 'stageStats' | 'settings'>;

const openMaps = (p: Pick<Profile, 'maps'>, s: StageId) => Math.max(1, p.maps[s] ?? 1);

/** The promise still stands: the child has not opened that very map themself in the meantime. */
export const giftStands = (p: Pick<Profile, 'gift' | 'maps'>): boolean =>
  p.gift !== null && p.gift.map >= openMaps(p, p.gift.stage);

/**
 * The present promised on `day`: the one already waiting, else one picked by the date alone among the next locked
 * maps of the games the child has played (any game on an open island when none is left there). Null = every map is open.
 */
export function planGift(p: GiftProfile, day: string, playable: readonly StageId[]): MapGift | null {
  if (p.gift && giftStands(p)) return p.gift;
  const locked = playable.filter((s) => islandOpen(p, islandOf(s)) && openMaps(p, s) < MAP_COUNT);
  const known = locked.filter((s) => p.stageStats[s].plays > 0);
  const pool = known.length ? known : locked;
  const stage = pool[hashText(day) % Math.max(1, pool.length)];
  return stage ? { day, stage, map: openMaps(p, stage) } : null;
}

/** The present that opens now: promised on an earlier day (days compare as text). */
export const giftDue = (p: Pick<Profile, 'gift' | 'maps'>, today: string): MapGift | null =>
  p.gift && giftStands(p) && today > p.gift.day ? p.gift : null;

/** Open the due present: that map is open for good. The same profile comes back when nothing is due. */
export function openGift<P extends Pick<Profile, 'gift' | 'maps'>>(p: P, today: string): P {
  const g = giftDue(p, today);
  return g ? { ...p, gift: null, maps: { ...p.maps, [g.stage]: g.map + 1 } } : p;
}
