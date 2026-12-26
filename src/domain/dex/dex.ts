/**
 * 괴물 도감 (V3 3.1, P1·F2): every stage has three guests, 24 stages × 3 = 72. A stage's guests open one by
 * one as rounds of that stage are finished (BALANCE.dex.plays): a fixed order, no chance draw, and because
 * finished rounds only ever grow, a guest never closes again (P2, expectation ethics). Guests met under the
 * quicker marks before V3.1 are remembered in `profile.kept`.
 * The shapes were picked once from every body × top × side × low combination so that the closest two
 * silhouettes still differ by ≥ 12% (`tools/silhouette-diff.ts` measures it again, F2).
 */
import { BALANCE } from '../balance';
import type { Profile } from '../profile';
import { islandOf, STAGE_IDS, type StageId } from '../stage/types';
import type { Body, Look, Low, Side, Top } from './shapes';

const SHAPES: readonly (readonly [Body, Top, Side, Low])[] = [
  ['ball', 'ears', 'arms', 'feet'],
  ['tall', 'bunny', 'wings', 'none'],
  ['pear', 'bunny', 'arms', 'tail'],
  ['wide', 'none', 'wings', 'tail'],
  ['drop', 'crest', 'wings', 'none'],
  ['tall', 'ears', 'fins', 'tail'],
  ['ball', 'antenna', 'wings', 'tail'],
  ['box', 'antenna', 'fins', 'tail'],
  ['pear', 'antenna', 'wings', 'feet'],
  ['drop', 'antenna', 'arms', 'feet'],
  ['ball', 'bunny', 'fins', 'tail'],
  ['box', 'none', 'wings', 'feet'],
  ['wide', 'bunny', 'fins', 'feet'],
  ['drop', 'bunny', 'none', 'none'],
  ['tall', 'horn', 'none', 'feet'],
  ['pear', 'ears', 'none', 'none'],
  ['drop', 'ears', 'fins', 'tail'],
  ['ball', 'horn', 'none', 'none'],
  ['wide', 'pointy', 'none', 'feet'],
  ['box', 'bunny', 'none', 'feet'],
  ['tall', 'bunny', 'arms', 'tail'],
  ['pear', 'antenna', 'fins', 'tail'],
  ['ball', 'bunny', 'wings', 'feet'],
  ['box', 'pointy', 'arms', 'feet'],
  ['tall', 'antenna', 'arms', 'none'],
  ['ball', 'antenna', 'arms', 'tail'],
  ['wide', 'crest', 'arms', 'none'],
  ['tall', 'ears', 'wings', 'tail'],
  ['pear', 'bunny', 'wings', 'none'],
  ['drop', 'bunny', 'wings', 'tail'],
  ['box', 'bunny', 'wings', 'tail'],
  ['drop', 'crest', 'none', 'feet'],
  ['pear', 'none', 'arms', 'feet'],
  ['ball', 'ears', 'wings', 'feet'],
  ['pear', 'ears', 'wings', 'tail'],
  ['box', 'horn', 'none', 'none'],
  ['ball', 'pointy', 'none', 'tail'],
  ['ball', 'antenna', 'none', 'feet'],
  ['drop', 'horn', 'arms', 'tail'],
  ['tall', 'antenna', 'wings', 'feet'],
  ['tall', 'pointy', 'fins', 'feet'],
  ['wide', 'antenna', 'fins', 'tail'],
  ['tall', 'none', 'none', 'tail'],
  ['drop', 'pointy', 'fins', 'feet'],
  ['drop', 'antenna', 'none', 'tail'],
  ['drop', 'antenna', 'wings', 'tail'],
  ['ball', 'bunny', 'none', 'feet'],
  ['pear', 'crest', 'arms', 'tail'],
  ['drop', 'pointy', 'wings', 'feet'],
  ['wide', 'bunny', 'wings', 'tail'],
  ['tall', 'crest', 'none', 'none'],
  ['wide', 'ears', 'arms', 'tail'],
  ['pear', 'horn', 'fins', 'none'],
  ['ball', 'horn', 'wings', 'none'],
  ['ball', 'crest', 'arms', 'none'],
  ['tall', 'ears', 'arms', 'feet'],
  ['wide', 'ears', 'wings', 'feet'],
  ['drop', 'none', 'none', 'none'],
  ['box', 'ears', 'none', 'tail'],
  ['wide', 'none', 'fins', 'feet'],
  // 바닷속 산호 마을 (V3 5.1)
  ['tall', 'bunny', 'fins', 'feet'],
  ['tall', 'horn', 'fins', 'none'],
  ['wide', 'horn', 'none', 'tail'],
  ['drop', 'ears', 'arms', 'feet'],
  ['tall', 'crest', 'arms', 'tail'],
  ['pear', 'antenna', 'none', 'feet'],
  ['wide', 'antenna', 'none', 'feet'],
  ['pear', 'bunny', 'none', 'feet'],
  ['tall', 'antenna', 'fins', 'tail'],
  ['box', 'antenna', 'none', 'feet'],
  ['box', 'crest', 'fins', 'feet'],
  ['drop', 'pointy', 'arms', 'none'],
];

/** Eye counts cycle so that neighbours on the shelf rarely share a face. */
const EYES: readonly (1 | 2 | 3)[] = [2, 1, 2, 3, 2];

export const DEX_PER_STAGE = 3;

export interface DexEntry {
  /** `stage.k`, e.g. `pizza.0`. */
  id: string;
  stage: StageId;
  /** 0, 1, 2: which of the stage's guests. */
  k: number;
  /** Place on the shelf (0–71). */
  index: number;
  look: Look;
}

export const DEX: readonly DexEntry[] = STAGE_IDS.flatMap((stage, s) =>
  Array.from({ length: DEX_PER_STAGE }, (_, k): DexEntry => {
    const index = s * DEX_PER_STAGE + k;
    const [body, top, side, low] = SHAPES[index % SHAPES.length] as readonly [Body, Top, Side, Low];
    return {
      id: `${stage}.${k}`,
      stage,
      k,
      index,
      look: { body, top, side, low, eyes: EYES[index % EYES.length] ?? 2 },
    };
  }),
);

type Holder = Pick<Profile, 'stageStats' | 'kept'>;

/** The finished rounds each of a stage's guests waits for. */
export const dexNeeds = (stage: StageId): readonly number[] =>
  BALANCE.dex.plays[islandOf(stage) === 1 ? 'first' : 'later'];

/** How many of a stage's guests are open. */
export function dexOpenFor(p: Holder, stage: StageId): number {
  const plays = p.stageStats[stage]?.plays ?? 0;
  const had = p.kept.dex[stage] ?? 0;
  const egg = p.kept.eggs?.[stage];
  const kept = egg !== undefined && plays >= egg ? had + 1 : had;
  return Math.max(kept, dexNeeds(stage).filter((need) => plays >= need).length);
}

export const isDexOpen = (e: DexEntry, p: Holder): boolean => e.k < dexOpenFor(p, e.stage);

/** Every open guest, in shelf order. */
export const dexOpen = (p: Holder): DexEntry[] => DEX.filter((e) => isDexOpen(e, p));

/** The guests that opened between two states of a profile. */
export const dexNewlyOpen = (before: Holder, after: Holder): DexEntry[] =>
  DEX.filter((e) => isDexOpen(e, after) && !isDexOpen(e, before));

/** Rounds of its stage still to finish to meet this guest (0 = already met). */
export function dexRoundsFor(e: DexEntry, p: Holder): number {
  if (isDexOpen(e, p)) return 0;
  const need = dexNeeds(e.stage)[e.k] ?? 0;
  const egg = e.k === (p.kept.dex[e.stage] ?? 0) ? p.kept.eggs?.[e.stage] : undefined;
  return Math.max(1, Math.min(need, egg ?? need) - (p.stageStats[e.stage]?.plays ?? 0));
}

/** The stage's next guest in its egg (V3 3.4): rounds left until it hatches and its cracks (0–2; the last round shows 2). */
export function eggOf(p: Holder, stage: StageId): { left: number; cracks: 0 | 1 | 2 } | null {
  const next = DEX.find((e) => e.stage === stage && !isDexOpen(e, p));
  if (!next) return null;
  const left = dexRoundsFor(next, p);
  return { left, cracks: left <= 1 ? 2 : left === 2 ? 1 : 0 };
}
