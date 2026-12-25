/**
 * 숫자 축제 (V3 3.5, P6, D103): every star of an island's games is a number orb. When enough orbs are together, a
 * festival opens on that island — spring blossoms, then autumn leaves, then snow — and the island may wear that
 * season's outfit from then on. One chapter per island, three festivals each, all of them in the game from the start.
 *
 * Nothing here looks at a date: a "season" is reached by playing, never missed and never taken back (P2, no FOMO).
 * Orbs are not stored; they are the best stars already kept, which only ever grow.
 */
import { BALANCE } from './balance';
import { ISLAND_STAGES, type IslandId, type StageId } from './stage/types';

/** In the order they open. */
export const SEASONS = ['spring', 'autumn', 'winter'] as const;
export type SeasonId = (typeof SEASONS)[number];

/** What is kept per island: how many festivals were already held, and the outfit worn (0 = its own look). */
export interface FestivalState {
  held: number;
  worn: number;
}
export type Festivals = Record<IslandId, FestivalState>;
export const noFestivals = (): Festivals => ({
  1: { held: 0, worn: 0 },
  2: { held: 0, worn: 0 },
  3: { held: 0, worn: 0 },
  4: { held: 0, worn: 0 },
});

interface Starred {
  stageStats: Record<StageId, { stars: number }>;
}
interface Holder {
  festivals: Festivals;
}
type FestProfile = Starred & Holder;

/** The island's orbs: the best stars of all its games together. */
export const orbsOf = (p: Starred, island: IslandId): number =>
  ISLAND_STAGES[island].reduce((n, s) => n + p.stageStats[s].stars, 0);

/** How many of the island's festivals its orbs have reached (0–3). */
export const festivalsReached = (p: Starred, island: IslandId): number =>
  BALANCE.orbs.festivalAt[island].filter((mark) => orbsOf(p, island) >= mark).length;

/** The next festival and how the orbs stand toward it; null when all three were reached. */
export function nextFestival(
  p: Starred,
  island: IslandId,
): { season: SeasonId; orbs: number; at: number } | null {
  const orbs = orbsOf(p, island);
  const i = BALANCE.orbs.festivalAt[island].findIndex((mark) => orbs < mark);
  const at = BALANCE.orbs.festivalAt[island][i];
  const season = SEASONS[i];
  return at !== undefined && season ? { season, orbs, at } : null;
}

/** The festival waiting to be held on this island (one at a time, in order), or null. */
export const festivalDue = (p: FestProfile, island: IslandId): SeasonId | null =>
  p.festivals[island].held < festivalsReached(p, island) ? (SEASONS[p.festivals[island].held] ?? null) : null;

/** Hold the waiting festival: the island puts its outfit on. The same profile comes back when none waits. */
export function holdFestival<P extends FestProfile>(p: P, island: IslandId): P {
  if (!festivalDue(p, island)) return p;
  const held = p.festivals[island].held + 1;
  return { ...p, festivals: { ...p.festivals, [island]: { held, worn: held } } };
}

/** The season the island wears now. */
export const seasonWorn = (p: Holder, island: IslandId): SeasonId | null =>
  SEASONS[p.festivals[island].worn - 1] ?? null;

/** Put an outfit on, or take it off when it is the one worn. Only outfits of festivals already held. */
export function wearSeason<P extends Holder>(p: P, island: IslandId, season: SeasonId): P {
  const n = SEASONS.indexOf(season) + 1;
  const { held, worn } = p.festivals[island];
  if (n > held) return p;
  return { ...p, festivals: { ...p.festivals, [island]: { held, worn: worn === n ? 0 : n } } };
}
