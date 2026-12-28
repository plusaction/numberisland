import { BALANCE } from '../../domain/balance';
import { ko } from '../../i18n/ko';
import type { StageModule } from '../_shared/module';
import { isFinale } from '../_shared/round';
import {
  FROG_PHASES,
  FROG_PHASES_INITIAL,
  type FrogAction,
  type FrogState,
  frogRules,
  initFrog,
  landing,
  playable,
  solveFrog,
} from './rules';
import { createFrogScene } from './scene';

/**
 * Goal line: "🐸 7 + ? = 12". While the frog hops, the card fills the "?"; after a wrong card it shows the
 * true sentence of where the frog really went (7 + 3 = 10), never a false "= 12". Half a way is kept in the
 * sentence: 8 + 2 + ? = 13.
 */
export function frogGoal(s: FrogState): string {
  const p = s.puzzle;
  if (!p) return '';
  const card = s.jumped === null ? undefined : p.cards.find((c) => c.id === s.jumped);
  const op = p.op === '+' ? '+' : '−';
  const gone = s.used.map((id) => ` ${op} ${p.cards.find((c) => c.id === id)?.value ?? 0}`).join('');
  if (card) return `🐸 ${p.start}${gone} ${op} ${card.value} = ${landing({ ...p, start: s.at }, card.value)}`;
  return `🐸 ${p.start}${gone} ${op} ? = ${p.target}`;
}

export const frogModule: StageModule<FrogState, FrogAction> = {
  id: 'frog',
  rules: { ...frogRules, init: (seed, level, opts) => initFrog(seed, level, opts) },
  bgm: 'fishing',
  createScene: createFrogScene,
  keyboard: {
    targets: (s) => (s.phase === 'play' ? playable(s).map((c) => c.id) : []),
    confirm: (_s, id) => ({ action: { t: 'jump', id } }),
  },
  // five right jumps in a row: the golden frog says hello (a fixed rule, D65)
  praise: (s) => (s.core.streak === BALANCE.frog.goldenStreak ? ko.stageHud.goldFrog : null),
  hud: (s) => ({
    core: s.core,
    question: s.core.asked?.question ?? null,
    goal: frogGoal(s),
    wrong: s.phase === 'oops' ? s.lastWrong : null,
    success: s.phase === 'hop',
    hintMode: 'pair',
    ...(s.puzzle ? { target: s.puzzle.target, pairOp: s.puzzle.op } : {}),
  }),
  glowTarget: (s) => (s.puzzle ? (solveFrog(s.puzzle, s.at)[0] ?? null) : null),
  solution: (s) =>
    s.puzzle
      ? solveFrog(s.puzzle, s.at)
          .slice(0, 1)
          .map((id) => ({ t: 'jump' as const, id }))
      : [],
  phases: FROG_PHASES,
  initialPhase: FROG_PHASES_INITIAL,
  hudKey: (s) =>
    `${s.puzzle ? `${s.puzzle.start}${s.puzzle.op}${s.puzzle.target}` : '-'}|${s.jumped ?? ''}|${s.at}`,
  finale: (s) => isFinale(s.core),
  hintAction: { t: 'hint' },
  retryAction: { t: 'retry' },
};
