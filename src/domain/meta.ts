/**
 * The long game between rounds — all of it fixed-order, nothing random, nothing that can be lost (P2):
 * - island decorations open one by one as the coins ever earned pass set marks (coins are never spent);
 * - the monster friend grows when fed the snacks earned by right answers;
 * - "오늘의 모험": three stages picked by the date (same for the whole day); finishing them stamps the
 *   calendar. A missed day costs nothing and no streak is shown (no FOMO).
 */
import { BALANCE } from './balance';
import { dayKey } from './day';

import type { Profile } from './profile';
import { type IslandId, islandOf, type StageId } from './stage/types';

export { dayKey };

export const DECOR = [
  'flags',
  'lanterns',
  'balloons',
  'bench',
  'windmill',
  'swing',
  'fountain',
  'kite',
  'lighthouse',
  'rainbow',
  // the rainbow island's own ten (V2 R5 / D81): they open further on, as the gems keep growing
  'lollipops',
  'seesaw',
  'bubbler',
  'flowerArch',
  'drum',
  'slide',
  'starLamp',
  'carousel',
  'skyBalloon',
  'ferris',
  // the cloud city's and the coral village's own ten each (v4.0): they open in between, at marks of their own
  'lampPosts',
  'flowerBus',
  'iceStand',
  'robot',
  'pinwheel',
  'cloudSofa',
  'gumball',
  'plane',
  'miniRocket',
  'starBench',
  'coralArch',
  'treasure',
  'seahorse',
  'crab',
  'turtle',
  'jellyLamp',
  'whaleFountain',
  'bubbleMachine',
  'littleBoat',
  'pearlFountain',
] as const;
/** Ten an island, in island order. */
export const DECOR_PER_ISLAND = 10;
export type DecorId = (typeof DECOR)[number];

type Decorated = Pick<Profile, 'economy' | 'kept'>;

const openAt = (p: Decorated, i: number): boolean =>
  i < p.kept.decor || p.economy.coins >= (BALANCE.decorAt[i] ?? Number.POSITIVE_INFINITY);
/** All of them in the order they open (each island's ten go up on their own marks). */
const BY_MARK = DECOR.map((id, i) => ({ id, i, at: BALANCE.decorAt[i] ?? 0 })).sort((a, b) => a.at - b.at);

/** How many decorations are open: by the coins ever earned (they only ever grow), or kept from before V3.1. */
export const decorOpen = (p: Decorated): number => DECOR.filter((_, i) => openAt(p, i)).length;

/** How many of an island's own ten are open (always its first ones). */
export const decorOn = (p: Decorated, island: IslandId): number =>
  Array.from({ length: DECOR_PER_ISLAND }, (_, k) => (island - 1) * DECOR_PER_ISLAND + k).filter((i) =>
    openAt(p, i),
  ).length;

/** The one that opened last, and its island; null when there is none. */
export function newestDecor(p: Decorated): { id: DecorId; island: IslandId } | null {
  const last = BY_MARK.filter((d) => openAt(p, d.i)).at(-1);
  return last ? { id: last.id, island: (Math.floor(last.i / DECOR_PER_ISLAND) + 1) as IslandId } : null;
}

/** The next one and the coins it opens at, or null when all are open. */
export function nextDecor(p: Decorated): { id: DecorId; at: number } | null {
  const next = BY_MARK.find((d) => !openAt(p, d.i));
  return next ? { id: next.id, at: next.at } : null;
}

/** Snacks still in the bag (earned minus fed). */
export const snacksLeft = (p: Pick<Profile, 'economy' | 'friendFed'>) =>
  Math.max(0, p.economy.snacks - p.friendFed);
/** 0 baby, 1 child, 2 grown. */
export function friendStage(fed: number): 0 | 1 | 2 {
  return fed >= BALANCE.evolution.stage3 ? 2 : fed >= BALANCE.evolution.stage2 ? 1 : 0;
}
/** How big it is: a little more with every snack until it is grown. */
export function friendSize(fed: number): number {
  const { stage2, stage3 } = BALANCE.evolution;
  if (fed >= stage3) return 1.1;
  return fed < stage2 ? 0.75 + (0.17 * fed) / stage2 : 0.92 + (0.18 * (fed - stage2)) / (stage3 - stage2);
}
/** What the n-th snack is (0-based): six fruits in a fixed turn, so every snack looks different from the last. */
export const treatAt = (n: number): number => n % 6;
/** How many things to wear it has. */
export const friendWear = (fed: number): number => BALANCE.friendWear.filter((at) => fed >= at).length;
/** The way to the next one: how many of its snacks are eaten; null when it has them all. */
export function nextWear(fed: number): { have: number; need: number } | null {
  const i = friendWear(fed);
  const to = BALANCE.friendWear[i];
  if (to === undefined) return null;
  const from = BALANCE.friendWear[i - 1] ?? 0;
  return { have: fed - from, need: to - from };
}
/** Feed one snack if there is one (returns the same profile otherwise). */
export function feedFriend<P extends Pick<Profile, 'economy' | 'friendFed'>>(p: P): P {
  return snacksLeft(p) > 0 ? { ...p, friendFed: p.friendFed + 1 } : p;
}

/** A plain text hash (FNV-1a): the same day always picks the same things. */
export function hashText(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const DAILY_STAGES = 3;
/**
 * Today's three stages, chosen by the date alone: the course changes every day but stays the same all day
 * (it must not shift while the child is half-way through it) and for everyone replaying that day.
 * Only the first island (always open), so it never asks for a locked boat. The island screen and the stamp
 * both ask here: they once picked from different lists, and the stamp never came (V3 7.3).
 */
export function dailyCourse(day: string, playable: readonly StageId[]): StageId[] {
  const rest = playable.filter((s) => islandOf(s) === 1);
  const course: StageId[] = [];
  let h = hashText(day);
  while (course.length < DAILY_STAGES && rest.length) {
    course.push(...rest.splice(h % rest.length, 1));
    h = hashText(`${day}:${h}`);
  }
  return course;
}

/** Which of the course's stages were finished today. */
export function dailyDone(
  course: readonly StageId[],
  p: Pick<Profile, 'stageStats'>,
  day: string,
  tzOffsetMin: number,
): boolean[] {
  return course.map((s) => {
    const last = p.stageStats[s].lastPlayed;
    return !!last && dayKey(last, tzOffsetMin) === day;
  });
}
