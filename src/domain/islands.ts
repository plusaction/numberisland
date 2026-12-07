/**
 * The second island (D64): the rainbow island opens once every stage of the first island has been played
 * through once. Pure. Opening only ever goes one way — nothing earned can close it again (P2) — and there is
 * no timer or luck in it (the anticipation rules): just "play each game once".
 */
import { ISLAND_STAGES, type IslandId, type StageId } from './stage/types';

interface Played {
  stageStats: Record<StageId, { plays: number }>;
  /** The grown-up "open every island" switch (D66). */
  settings?: { allIslands?: boolean };
}

/** First-island stages finished at least once, of how many. */
export function island2Progress(p: Played): { done: number; need: number; left: StageId[] } {
  const all = ISLAND_STAGES[1];
  const left = all.filter((s) => (p.stageStats[s]?.plays ?? 0) === 0);
  return { done: all.length - left.length, need: all.length, left };
}

export function islandOpen(p: Played, island: IslandId): boolean {
  if (island === 1 || p.settings?.allIslands) return true;
  return island2Progress(p).left.length === 0;
}
