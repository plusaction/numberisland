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
import { islandOf, type StageId } from './stage/types';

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
] as const;
/** The first island shows the first ten; the rainbow island the rest. */
export const DECOR_PER_ISLAND = 10;
export type DecorId = (typeof DECOR)[number];

type Decorated = Pick<Profile, 'economy' | 'kept'>;

/** How many decorations are open: by the coins ever earned (they only ever grow), or kept from before V3.1. */
export const decorOpen = (p: Decorated): number =>
  Math.max(p.kept.decor, BALANCE.decorAt.filter((mark) => p.economy.coins >= mark).length);

/** Coins needed for the next decoration, or null when all are open. */
export const nextDecorAt = (p: Decorated): number | null => BALANCE.decorAt[decorOpen(p)] ?? null;

/** Snacks still in the bag (earned minus fed). */
export const snacksLeft = (p: Pick<Profile, 'economy' | 'friendFed'>) =>
  Math.max(0, p.economy.snacks - p.friendFed);
/** 0 baby, 1 child, 2 grown. */
export function friendStage(fed: number): 0 | 1 | 2 {
  return fed >= BALANCE.evolution.stage3 ? 2 : fed >= BALANCE.evolution.stage2 ? 1 : 0;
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
