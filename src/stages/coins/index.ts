import { ko } from '../../i18n/ko';
import type { StageModule } from '../_shared/module';
import { isFinale } from '../_shared/round';
import {
  COINS_PHASES,
  COINS_PHASES_INITIAL,
  type CoinsAction,
  type CoinsState,
  coinKeys,
  coinsRules,
  initCoins,
  payPlan,
  trayValue,
} from './rules';
import { createCoinsScene, TRAY } from './scene';

/**
 * Goal line: "💰 245 + 130 = ?" (the total), "💰 500 − 347 = ?" (the change) or "💰 245 + ? = 400" (what is
 * missing). After paying it tells the truth about the tray ("245 + 120 = 365" when b was asked), never a false one.
 */
export function coinsGoal(s: CoinsState): string {
  const p = s.puzzle;
  if (!p) return '';
  const op = p.op === '+' ? '+' : '−';
  const result = p.op === '+' ? p.a + p.target : p.a - p.target;
  if (s.phase === 'play')
    return p.kind === 'missing' ? `💰 ${p.a} ${op} ? = ${result}` : `💰 ${p.a} ${op} ${p.b} = ?`;
  const v = trayValue(p, s.tray);
  if (p.kind === 'missing') return `💰 ${p.a} ${op} ${v} = ${p.op === '+' ? p.a + v : p.a - v}`;
  // "1 + 38 = 1" would be a lie: the ? stays until the tray really holds the total
  return `💰 ${p.a} ${op} ${p.b} = ${v === p.target ? v : '?'}`;
}

export const coinsModule: StageModule<CoinsState, CoinsAction> = {
  id: 'coins',
  rules: { ...coinsRules, init: (seed, level, opts) => initCoins(seed, level, opts) },
  bgm: 'pizza',
  createScene: createCoinsScene,
  keyboard: {
    targets: (s) => (s.phase === 'play' && s.puzzle ? coinKeys(s.puzzle).map((k) => k.id) : []),
    confirm: (_s, id) => ({ action: { t: 'coin', id } }),
  },
  praise: (s) => (s.phase === 'paid' ? ko.stageHud.coinPaid : null),
  hud: (s) => ({
    core: s.core,
    question: s.core.asked?.question ?? null,
    goal: coinsGoal(s),
    wrong: s.phase === 'oops' ? s.lastWrong : null,
    success: s.phase === 'paid',
    ...(s.phase === 'play' ? { primary: { label: ko.stageHud.coinPay, left: 0 } } : {}),
    // the first swap of a puzzle: the shopkeeper says what happened (ten coins became one)
    ...(s.swaps > 0 && s.phase === 'play'
      ? { say: { key: `swap-${s.core.index}`, text: ko.stageHud.coinSwap } }
      : {}),
  }),
  primaryAction: { t: 'pay' },
  glowTarget: (s) => {
    const first = s.puzzle ? payPlan(s.puzzle, s.tray)[0] : undefined;
    return first && first.t === 'coin' ? first.id : null;
  },
  solution: (s) => (s.puzzle ? payPlan(s.puzzle, s.tray) : []),
  phases: COINS_PHASES,
  initialPhase: COINS_PHASES_INITIAL,
  hudKey: (s) =>
    `${s.puzzle ? `${s.puzzle.a}${s.puzzle.op}${s.puzzle.b}` : '-'}|${s.tray.join(',')}|${s.phase}|${s.swaps > 0}`,
  finale: (s) => isFinale(s.core),
  dragTo: TRAY,
  hintAction: { t: 'hint' },
  retryAction: { t: 'retry' },
};
