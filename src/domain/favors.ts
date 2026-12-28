/**
 * 마을 친구의 부탁 (v4.0, D136): on every island five monster friends ask for something, one after the other. A
 * favour is a round or two of one game; when they are played the friend is thanked in person (the child walks
 * there) and one new thing stands on the island for good. After the fifth the whole island celebrates.
 *
 * The order is fixed and all of it is in the game from the start: no draw, no date, nothing to miss, and no game
 * waits for a favour (P2). Rounds count from the moment a favour is asked, whatever their result.
 */
import { BALANCE } from './balance';
import { ISLAND_IDS, ISLAND_STAGES, type IslandId, islandOf, type StageId } from './stage/types';

export type FavorId =
  | 'ducks'
  | 'picnic'
  | 'trampoline'
  | 'podium'
  | 'stage'
  | 'signal'
  | 'leafUmbrella'
  | 'honeyJar'
  | 'fruitCart'
  | 'blockTower'
  | 'telescope'
  | 'piggy'
  | 'hopscotch'
  | 'postbox'
  | 'clockTower'
  | 'pearl'
  | 'xylophone'
  | 'bubbleHoops'
  | 'lampBuoy'
  | 'coralHarp';

export interface Favor {
  /** The thing that stands on the island afterwards. */
  id: FavorId;
  /** The game to play; its guest (`guest` 0–2 of the monster dex) is the one who asks. */
  stage: StageId;
  guest: 0 | 1 | 2;
}

const F = (id: FavorId, stage: StageId, guest: 0 | 1 | 2 = 0): Favor => ({ id, stage, guest });

export const FAVORS: Record<IslandId, readonly Favor[]> = {
  1: [
    F('ducks', 'fishing'),
    F('picnic', 'pizza'),
    F('trampoline', 'slime'),
    F('podium', 'race'),
    F('stage', 'cardbattle'),
  ],
  2: [
    F('signal', 'train'),
    F('leafUmbrella', 'frog'),
    F('honeyJar', 'bee'),
    F('fruitCart', 'fruit'),
    F('blockTower', 'castle'),
  ],
  3: [
    F('telescope', 'elevator'),
    F('piggy', 'coins'),
    F('hopscotch', 'kangaroo'),
    F('postbox', 'parcel'),
    F('clockTower', 'elevator', 1),
  ],
  4: [
    F('pearl', 'shells'),
    F('xylophone', 'octopus'),
    F('bubbleHoops', 'shoal'),
    F('lampBuoy', 'submarine'),
    F('coralHarp', 'shells', 2),
  ],
};
export const FAVORS_PER_ISLAND = 5;

/** What is kept per island: favours thanked for, and the rounds its game had when the current one was asked. */
export interface FavorState {
  done: number;
  from: number;
}
export type Favors = Record<IslandId, FavorState>;

interface Played {
  stageStats: Record<StageId, { plays: number }>;
}
interface Holder extends Played {
  favors: Favors;
}

/** The first favours start counting from the rounds already played (a new save: from none). */
export function freshFavors(p?: Partial<Played>): Favors {
  const start = (i: IslandId): FavorState => {
    const first = FAVORS[i][0] as Favor;
    return { done: 0, from: p?.stageStats?.[first.stage]?.plays ?? 0 };
  };
  return Object.fromEntries(ISLAND_IDS.map((i) => [i, start(i)])) as Favors;
}

export interface FavorNow {
  favor: Favor;
  /** Which of the island's five (0–4). */
  k: number;
  /** Rounds it takes, and how many are played. */
  rounds: number;
  played: number;
  /** Played: the friend waits to say thank you. */
  ready: boolean;
}

/** The island's current favour, or null when all five are done. */
export function favorNow(p: Holder, island: IslandId): FavorNow | null {
  const { done, from } = p.favors[island];
  const favor = FAVORS[island][done];
  if (!favor) return null;
  const rounds = BALANCE.favorRounds[done] ?? 1;
  const played = Math.min(rounds, Math.max(0, p.stageStats[favor.stage].plays - from));
  return { favor, k: done, rounds, played, ready: played >= rounds };
}

/** The friend says thank you: the next favour is asked from here on. The same profile when nothing is ready. */
export function thankFavor<P extends Holder>(p: P, island: IslandId): P {
  if (!favorNow(p, island)?.ready) return p;
  const done = p.favors[island].done + 1;
  const next = FAVORS[island][done];
  const from = next ? p.stageStats[next.stage].plays : 0;
  return { ...p, favors: { ...p.favors, [island]: { done, from } } };
}

/** Was the round just played in this game the one that finishes its friend's favour? (For the result screen.) */
export function favorJustReady(after: Holder, stage: StageId): boolean {
  const island = islandOf(stage);
  const now = favorNow(after, island);
  if (!now?.ready || now.favor.stage !== stage) return false;
  return after.stageStats[stage].plays - after.favors[island].from === now.rounds;
}

/** Is this game what the island's friend asks for just now? */
export const favorAsks = (p: Holder, island: IslandId, stage: StageId): boolean => {
  const now = favorNow(p, island);
  return now !== null && !now.ready && now.favor.stage === stage && ISLAND_STAGES[island].includes(stage);
};
