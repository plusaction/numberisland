import { fmt, ko } from '../../i18n/ko';
import type { StageModule } from '../_shared/module';
import { isFinale } from '../_shared/round';
import {
  gatesOf,
  initShoal,
  SHOAL_PHASES,
  SHOAL_PHASES_INITIAL,
  type ShoalAction,
  type ShoalState,
  shoalRules,
  solveShoal,
} from './rules';
import { createShoalScene } from './scene';

/** The sentence once it is found: "🐠 8 + 5 = ?", with its answer on the way home. */
export function shoalGoal(s: ShoalState): string {
  const p = s.puzzle;
  if (!p) return '';
  const plus = p.kind === 'join' || p.kind === 'whole';
  const [a, b] = s.turned ? [p.b, p.a] : [p.a, p.b];
  return `🐠 ${a} ${plus ? '+' : '−'} ${b} = ${s.phase === 'home' || s.phase === 'done' ? p.answer : '?'}`;
}

/** The three lines of the story (a story in the goal box until its sentence is found). */
export function storyLines(s: ShoalState): string[] {
  const p = s.puzzle;
  return p ? ko.stageHud.story[p.kind].map((l) => fmt(l, { a: p.a, b: p.b })) : [];
}

export const shoalModule: StageModule<ShoalState, ShoalAction> = {
  id: 'shoal',
  rules: { ...shoalRules, init: (seed, level, opts) => initShoal(seed, level, opts) },
  bgm: 'fishing',
  createScene: createShoalScene,
  keyboard: {
    targets: (s) =>
      s.phase === 'pick' || s.phase === 'last'
        ? gatesOf(s).flatMap((_, i) => (s.tried.includes(i) ? [] : [i]))
        : [],
    confirm: (_s, id) => ({ action: { t: 'gate', id } }),
  },
  praise: (s) => (s.phase === 'home' ? ko.stageHud.storyHome : null),
  hud: (s) => ({
    core: s.core,
    question: s.core.asked?.question ?? null,
    goal: shoalGoal(s),
    ...(!s.found && s.phase !== 'told' && s.puzzle
      ? { story: { key: `${s.core.index}-${s.puzzle.a}-${s.puzzle.b}`, lines: storyLines(s) } }
      : {}),
    wrong:
      s.phase === 'lost' && s.lastWrong
        ? { value: s.lastWrong.value, ...(s.lastWrong.tag ? { tag: s.lastWrong.tag } : {}) }
        : null,
    success: s.phase === 'home',
  }),
  glowTarget: (s) => solveShoal(s)[0] ?? null,
  solution: (s) =>
    s.phase === 'pick' || s.phase === 'last'
      ? solveShoal(s)
          .slice(0, 1)
          .map((id): ShoalAction => ({ t: 'gate', id }))
      : [],
  phases: SHOAL_PHASES,
  initialPhase: SHOAL_PHASES_INITIAL,
  hudKey: (s) => `${shoalGoal(s)}|${s.core.index}|${s.phase}|${s.found}|${s.tried.join()}`,
  finale: (s) => isFinale(s.core),
  hintAction: { t: 'hint' },
  retryAction: { t: 'retry' },
};
