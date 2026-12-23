/**
 * The islands past the first one, each fetched when the boat goes there (V3 5.1, D106): its landscape, its games'
 * portal models and its own decorations. The first island is in the first download; adding an island costs it
 * nothing. `loadLand` first, then `landOf` answers at once — the scene itself is built in one go, as before.
 */
import type { IslandId } from '../../../domain/stage/types';
import { retryImport } from '../../../infra/platform/chunk';
import type { Land } from './land';

const LOADERS: Partial<Record<IslandId, () => Promise<Land>>> = {
  2: () => import('./rainbow').then((m) => m.RAINBOW),
  3: () => import('./city').then((m) => m.CITY),
  4: () => import('./coral').then((m) => m.CORAL),
};
const loaded = new Map<IslandId, Land>();

/** Ready to build? (The first island always is.) */
export const landReady = (id: IslandId): boolean => !LOADERS[id] || loaded.has(id);
export const landOf = (id: IslandId): Land | null => loaded.get(id) ?? null;

export async function loadLand(id: IslandId): Promise<void> {
  const load = LOADERS[id];
  if (!load || loaded.has(id)) return;
  loaded.set(id, await retryImport(load));
}
