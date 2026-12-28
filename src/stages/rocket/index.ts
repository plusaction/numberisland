import type { StageModule } from '../_shared/module';
import { isFinale } from '../_shared/round';
import {
  answerOf,
  initRocket,
  playable,
  ROCKET_PHASES,
  ROCKET_PHASES_INITIAL,
  type RocketAction,
  type RocketState,
  rocketRules,
  solveRocket,
} from './rules';
import { createRocketScene, LEVER } from './scene';

/** Goal line: "🚀 15 − ? = 7"; with a card flown it is a true sentence (15 − 8 = 7, or 15 − 6 = 9). */
export function rocketGoal(s: RocketState): string {
  const p = s.puzzle;
  if (!p) return '';
  const c = s.picked === null ? undefined : p.cards.find((x) => x.id === s.picked);
  const gone = s.used.map((id) => ` − ${p.cards.find((x) => x.id === id)?.value ?? 0}`).join('');
  if (!c) return `🚀 ${p.from}${gone} − ? = ${p.pad}`;
  return `🚀 ${p.from}${gone} − ${c.value} = ${s.at - c.value}`;
}

export const rocketModule: StageModule<RocketState, RocketAction> = {
  id: 'rocket',
  rules: { ...rocketRules, init: (seed, level, opts) => initRocket(seed, level, opts) },
  bgm: 'race',
  createScene: createRocketScene,
  // the lever stands at the top until a key pulls it to a stop; further down = a bigger number
  keyboard: {
    rests: true,
    targets: (s) =>
      s.phase === 'play' && s.puzzle
        ? playable(s)
            .sort((x, y) => x.value - y.value)
            .map((c) => c.id)
        : [],
    confirm: (_s, id) => ({ action: { t: 'card', id } }),
  },
  hud: (s) => ({
    core: s.core,
    question: s.core.asked?.question ?? null,
    goal: rocketGoal(s),
    wrong: s.phase === 'hover' ? s.lastWrong : null,
    success: s.phase === 'land',
  }),
  glowTarget: (s) => (s.puzzle ? (solveRocket(s.puzzle, s.at)[0] ?? null) : null),
  solution: (s) =>
    s.puzzle
      ? solveRocket(s.puzzle, s.at)
          .slice(0, 1)
          .map((id) => ({ t: 'card' as const, id }))
      : [],
  phases: ROCKET_PHASES,
  initialPhase: ROCKET_PHASES_INITIAL,
  hudKey: (s) =>
    `${s.puzzle ? `${s.puzzle.from}|${s.puzzle.pad}|${answerOf(s.puzzle)}` : '-'}|${s.picked ?? ''}|${s.at}|${s.phase}`,
  finale: (s) => isFinale(s.core),
  dragFrom: LEVER,
  hintAction: { t: 'hint' },
  retryAction: { t: 'retry' },
};
