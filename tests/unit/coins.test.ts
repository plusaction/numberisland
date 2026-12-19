import { describe, expect, it } from 'vitest';
import {
  type CoinPuzzle,
  coinKeys,
  moveCoin,
  payPlan,
  solveCoins,
  startTray,
  trayOf,
  trayValue,
} from '../../src/stages/coins/rules';

const P = (a: number, b: number, op: '+' | '-', kind: CoinPuzzle['kind'], target: number): CoinPuzzle => ({
  a,
  b,
  op,
  kind,
  target,
  coins: [100, 10, 1],
});

describe('[V2 7.4] 동전 시장 규칙', () => {
  it('trays hold at most 9 of each small coin', () => {
    expect(trayOf(P(1, 1, '+', 'total', 2), 245)).toEqual([2, 4, 5]);
    expect(trayOf(P(1, 1, '+', 'total', 2), 999)).toEqual([9, 9, 9]);
  });

  it('a tenth coin swaps up, a missing coin breaks a bigger one', () => {
    const p = P(9, 1, '+', 'total', 10);
    const one = coinKeys(p).find((k) => k.coin === 1 && k.dir === 1);
    const takeOne = coinKeys(p).find((k) => k.coin === 1 && k.dir === -1);
    if (!one || !takeOne) throw new Error('keys');
    expect(moveCoin(p, [0, 0, 9], one)).toEqual({ tray: [0, 1, 0], swaps: 1 });
    expect(moveCoin(p, [1, 0, 0], takeOne)).toEqual({ tray: [0, 9, 9], swaps: 1 });
    expect(moveCoin(p, [0, 0, 0], takeOne)).toEqual({ tray: [0, 0, 0], swaps: 0 }); // never below 0
  });

  it('totals and change start from the first number; the plan always reaches the answer', () => {
    for (const p of [
      P(245, 130, '+', 'total', 375),
      P(500, 347, '-', 'change', 153),
      P(245, 155, '+', 'missing', 155),
    ]) {
      const tray = startTray(p);
      expect(trayValue(p, tray)).toBe(p.kind === 'missing' ? 0 : p.a);
      let t = tray;
      for (const a of solveCoins(p)) {
        if (a.t !== 'coin') continue;
        const key = coinKeys(p).find((k) => k.id === a.id);
        if (key) t = moveCoin(p, t, key).tray;
      }
      expect(trayValue(p, t)).toBe(p.target);
      expect(payPlan(p, t)).toEqual([{ t: 'pay' }]);
    }
  });
});
