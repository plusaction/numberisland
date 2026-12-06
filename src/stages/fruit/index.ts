import { ko } from '../../i18n/ko';
import type { StageModule } from '../_shared/module';
import { isFinale } from '../_shared/round';
import {
  FRUIT_PHASES,
  FRUIT_PHASES_INITIAL,
  type FruitAction,
  type FruitState,
  fruitRules,
  initFruit,
  needsCrate,
  PACK_ID,
  result,
  solveFruit,
} from './rules';
import { createFruitScene } from './scene';

/** Goal line: "🛒 27 + 15 = ?"; once sold, the answer fills in. */
export function fruitGoal(s: FruitState): string {
  const p = s.puzzle;
  if (!p) return '';
  const op = p.op === '+' ? '+' : '−';
  return `🛒 ${p.a} ${op} ${p.b} = ${s.phase === 'sold' ? result(p) : '?'}`;
}

export const fruitModule: StageModule<FruitState, FruitAction> = {
  id: 'fruit',
  rules: { ...fruitRules, init: (seed, level, opts) => initFruit(seed, level, opts) },
  bgm: 'pizza',
  createScene: createFruitScene,
  keyboard: {
    targets: (s) =>
      s.phase === 'pack' ? [PACK_ID] : s.phase === 'play' ? (s.puzzle?.tags.map((t) => t.id) ?? []) : [],
    confirm: (_s, id) => ({ action: id === PACK_ID ? { t: 'pack', id } : { t: 'pick', id } }),
  },
  hud: (s) => ({
    core: s.core,
    question: s.core.asked?.question ?? null,
    goal: fruitGoal(s),
    wrong: s.phase === 'oops' ? s.lastWrong : null,
    success: s.phase === 'sold',
    hintMode: 'standard',
    ...(s.phase === 'pack' && s.puzzle
      ? { primary: { label: s.puzzle.op === '+' ? ko.stageHud.fruitPack : ko.stageHud.fruitOpen, left: 1 } }
      : {}),
  }),
  glowTarget: (s) => (s.phase === 'pack' ? PACK_ID : s.puzzle ? (solveFruit(s.puzzle)[0] ?? null) : null),
  solution: (s) => {
    const p = s.puzzle;
    if (!p) return [];
    // while the order arrives, look ahead to the first thing the child will do (the tutorial hand needs it)
    const ahead = s.phase === 'arrive' ? (needsCrate(p, s.crates, s.loose) ? 'pack' : 'play') : s.phase;
    if (ahead === 'pack') return [{ t: 'pack', id: PACK_ID }];
    if (ahead === 'play')
      return solveFruit(p)
        .slice(0, 1)
        .map((id) => ({ t: 'pick' as const, id }));
    return [];
  },
  phases: FRUIT_PHASES,
  initialPhase: FRUIT_PHASES_INITIAL,
  hudKey: (s) =>
    `${s.puzzle ? `${s.puzzle.a}${s.puzzle.op}${s.puzzle.b}` : '-'}|${s.phase}|${s.picked ?? ''}`,
  finale: (s) => isFinale(s.core),
  hintAction: { t: 'hint' },
  retryAction: { t: 'retry' },
  primaryAction: { t: 'pack', id: PACK_ID },
};
