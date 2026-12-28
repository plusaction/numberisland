import type { StageModule } from '../_shared/module';
import { isFinale } from '../_shared/round';
import {
  answerOf,
  carText,
  fromOf,
  initTrain,
  solveTrain,
  TRAIN_PHASES,
  TRAIN_PHASES_INITIAL,
  type TrainAction,
  type TrainState,
  trainRules,
} from './rules';
import { createTrainScene, GAP_SPOT } from './scene';

/**
 * Goal line: "🚂 7 + 4 = ?" — the car before the gap and the jump. With a car on the hook it shows a true
 * sentence: the right one fills the "?", a wrong one shows the jump that car would really need (7 + 5 = 12).
 */
export function trainGoal(s: TrainState): string {
  const p = s.puzzle;
  if (!p) return '';
  const from = fromOf(p);
  const jumpText = (to: number) => `${from} ${to >= from ? '+' : '−'} ${Math.abs(to - from)}`;
  const hooked = s.hooked === null ? undefined : p.choices.find((c) => c.id === s.hooked);
  if (!hooked) return `🚂 ${jumpText(answerOf(p))} = ?`;
  // a car loaded in two parts: 8 + 4 = 7 + 5
  return `🚂 ${jumpText(hooked.value)} = ${hooked.parts ? carText(hooked).replace(/[+−]/, ' $& ') : hooked.value}`;
}

export const trainModule: StageModule<TrainState, TrainAction> = {
  id: 'train',
  rules: { ...trainRules, init: (seed, level, opts) => initTrain(seed, level, opts) },
  bgm: 'race',
  createScene: createTrainScene,
  keyboard: {
    targets: (s) => (s.phase === 'play' ? (s.puzzle?.choices.map((c) => c.id) ?? []) : []),
    confirm: (_s, id) => ({ action: { t: 'hook', id } }),
  },
  hud: (s) => ({
    core: s.core,
    question: s.core.asked?.question ?? null,
    goal: trainGoal(s),
    wrong: s.phase === 'clunk' ? s.lastWrong : null,
    success: s.phase === 'go',
  }),
  glowTarget: (s) => (s.puzzle ? (solveTrain(s.puzzle)[0] ?? null) : null),
  solution: (s) =>
    s.puzzle
      ? solveTrain(s.puzzle)
          .slice(0, 1)
          .map((id) => ({ t: 'hook' as const, id }))
      : [],
  dragTo: GAP_SPOT,
  phases: TRAIN_PHASES,
  initialPhase: TRAIN_PHASES_INITIAL,
  hudKey: (s) => `${s.puzzle ? s.puzzle.cars.join(',') : '-'}|${s.hooked ?? ''}|${s.phase}`,
  finale: (s) => isFinale(s.core),
  hintAction: { t: 'hint' },
  retryAction: { t: 'retry' },
};
