/** The rank (새싹 … 전설) by the trophies ever won. */
import { BALANCE } from './balance';

export function rankFor(trophies: number): number {
  let r = 0;
  BALANCE.ranks.forEach((need, i) => {
    if (trophies >= need) r = i;
  });
  return r;
}
