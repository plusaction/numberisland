import { ko } from '../../i18n/ko';
import type { StageModule } from '../_shared/module';
import { isFinale } from '../_shared/round';
import {
  initShells,
  SHELLS_PHASES,
  SHELLS_PHASES_INITIAL,
  type ShellsAction,
  type ShellsState,
  shellsPlan,
  shellsRules,
} from './rules';
import { createShellsScene } from './scene';

/** The fact the family comes from: "🐚 8 + 5 = 13" (the sentences to make stand on the tray in the scene). */
export function shellsGoal(s: ShellsState): string {
  const f = s.puzzle?.fact;
  return f ? `🐚 ${f.a} ${f.op === '-' ? '−' : '+'} ${f.b} = ${f.c}` : '';
}

function say(s: ShellsState): { key: string; text: string } | null {
  if (s.phase === 'twice') return { key: `twice-${s.core.index}`, text: ko.stageHud.shellTwice };
  if (s.phase === 'first') return { key: `next-${s.core.index}`, text: ko.stageHud.shellNext };
  return null;
}

export const shellsModule: StageModule<ShellsState, ShellsAction> = {
  id: 'shells',
  rules: { ...shellsRules, init: (seed, level, opts) => initShells(seed, level, opts) },
  bgm: 'fishing',
  createScene: createShellsScene,
  keyboard: {
    targets: (s) => (s.phase === 'play' && s.puzzle ? s.puzzle.pearls.map((_, i) => i) : []),
    confirm: (_s, id) => ({ action: { t: 'pearl', id } }),
  },
  praise: (s) => (s.phase === 'family' ? ko.stageHud.shellFamily : null),
  hud: (s) => {
    const line = say(s);
    return {
      core: s.core,
      question: s.core.asked?.question ?? null,
      goal: shellsGoal(s),
      wrong:
        s.phase === 'spit' && s.lastWrong
          ? { value: s.lastWrong.value, ...(s.lastWrong.tag ? { tag: s.lastWrong.tag } : {}) }
          : null,
      success: s.phase === 'family',
      canUndo: s.phase === 'play' && s.placed.length > 0,
      ...(line ? { say: line } : {}),
    };
  },
  undoAction: { t: 'undo' },
  glowTarget: (s) => {
    const a = shellsPlan(s)[0];
    return a?.t === 'pearl' ? a.id : null;
  },
  solution: (s) => shellsPlan(s),
  phases: SHELLS_PHASES,
  initialPhase: SHELLS_PHASES_INITIAL,
  hudKey: (s) => `${shellsGoal(s)}|${s.placed.join()}|${s.phase}|${s.made.length}`,
  finale: (s) => isFinale(s.core),
  hintAction: { t: 'hint' },
  retryAction: { t: 'retry' },
};
