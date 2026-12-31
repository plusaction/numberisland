/**
 * What the result card shows big and what small (v4.1, D149). Pure: nothing won is ever left out, it only changes
 * places. What the child keeps for good stands big, three at most; how the round went is one picture together.
 */

/** Things won for good, the rarest first. */
export const WINS = ['hatch', 'favor', 'map', 'festival', 'toy', 'keyrings', 'growth', 'badges'] as const;
/** News that are not a win of their own: praise for the round, the next egg, tomorrow's present. */
export const NEWS = ['praise', 'egg', 'gift'] as const;
/** Ways a round can have gone well; together they are one picture. */
export const PRAISE = ['streak', 'week', 'stamp', 'otherWay'] as const;

export type PrizeId = (typeof WINS)[number] | (typeof NEWS)[number];
export type PraiseId = (typeof PRAISE)[number];

/** At most so many big pictures. */
export const BIG = 3;
/** With this many big wins the "another way" picture rests: it comes with a later round. */
const WAY_RESTS = 2;

export interface PrizeLayout {
  big: PrizeId[];
  small: PrizeId[];
  /** Room for the "이렇게도 풀 수 있어!" picture. */
  way: boolean;
}

export function layPrizes(has: ReadonlySet<PrizeId>): PrizeLayout {
  const wins = WINS.filter((id) => has.has(id));
  const news = NEWS.filter((id) => has.has(id));
  // a round without a win of its own: its news are what there is to see
  if (!wins.length) return { big: news, small: [], way: true };
  return { big: wins.slice(0, BIG), small: [...wins.slice(BIG), ...news], way: wins.length < WAY_RESTS };
}
