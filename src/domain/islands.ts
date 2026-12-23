/**
 * Opening the islands (D64, V2 7.3): island n opens once every stage of island n − 1 has been played through
 * once (the rainbow island after the first, then the toy city, then the coral village). Pure. Opening only ever
 * goes one way — nothing earned can close it again (P2) — and there is no timer or luck in it (the
 * anticipation rules): just "play each game once".
 */
import { ISLAND_IDS, ISLAND_STAGES, type IslandId, type StageId } from './stage/types';

interface Played {
  stageStats: Record<StageId, { plays: number }>;
  /** The grown-up "open every island" switch (D66). */
  settings?: { allIslands?: boolean };
}

/** Stages of the island before `island` finished at least once, of how many (island 1 needs nothing). */
export function islandProgress(p: Played, island: IslandId): { done: number; need: number; left: StageId[] } {
  if (island === 1) return { done: 0, need: 0, left: [] };
  const all = ISLAND_STAGES[(island - 1) as IslandId];
  const left = all.filter((s) => (p.stageStats[s]?.plays ?? 0) === 0);
  return { done: all.length - left.length, need: all.length, left };
}

/** First-island stages finished at least once, of how many (the rainbow island's opening). */
export const island2Progress = (p: Played) => islandProgress(p, 2);

export function islandOpen(p: Played, island: IslandId): boolean {
  if (island === 1 || p.settings?.allIslands) return true;
  return islandOpen(p, (island - 1) as IslandId) && islandProgress(p, island).left.length === 0;
}

/**
 * Where the boat can go from `here`: every open island, plus the next locked one (so its key can show how
 * it opens). In island order.
 */
export function boatRoutes(p: Played, here: IslandId): { to: IslandId; open: boolean }[] {
  const out: { to: IslandId; open: boolean }[] = [];
  for (const to of ISLAND_IDS) {
    if (to === here) continue;
    const open = islandOpen(p, to);
    if (open || islandOpen(p, (to - 1) as IslandId)) out.push({ to, open });
  }
  return out;
}
