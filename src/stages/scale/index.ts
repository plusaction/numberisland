import { ko } from '../../i18n/ko';
import type { StageModule } from '../_shared/module';
import { isFinale } from '../_shared/round';
import {
  initScale,
  leftValue,
  SCALE_PHASES,
  SCALE_PHASES_INITIAL,
  type ScaleAction,
  type ScaleState,
  scaleRules,
  solveScale,
} from './rules';
import { createScaleScene } from './scene';

/**
 * Goal line: "⚖️ 6 + 3 = 4 + ?". With a weight on the pan it shows the real relation of the two sides —
 * "6 + 3 = 4 + 5" when level, "6 + 3 < 4 + 7" when the right side is heavier — never a false "=".
 */
export function scaleGoal(s: ScaleState): string {
  const p = s.puzzle;
  if (!p) return '';
  const op = p.op === '+' ? '+' : '−';
  const left = `${p.a} ${op} ${p.b}`;
  const w = s.placed === null ? undefined : p.weights.find((x) => x.id === s.placed);
  if (!w) return `⚖️ ${left} = ${p.c} + ?`;
  const L = leftValue(p);
  const R = p.c + w.value;
  const rel = L === R ? '=' : L < R ? '<' : '>';
  return `⚖️ ${left} ${rel} ${p.c} + ${w.value}`;
}

export const scaleModule: StageModule<ScaleState, ScaleAction> = {
  id: 'scale',
  rules: { ...scaleRules, init: (seed, level, opts) => initScale(seed, level, opts) },
  bgm: 'pizza',
  createScene: createScaleScene,
  keyboard: {
    targets: (s) => (s.phase === 'play' ? (s.puzzle?.weights.map((w) => w.id) ?? []) : []),
    confirm: (_s, id) => ({ action: { t: 'put', id } }),
  },
  praise: (s) => (s.phase === 'level' ? ko.stageHud.same : null),
  hud: (s) => ({
    core: s.core,
    question: s.core.asked?.question ?? null,
    goal: scaleGoal(s),
    wrong: s.phase === 'tip' ? s.lastWrong : null,
    success: s.phase === 'level',
    hintMode: 'pair',
    ...(s.puzzle ? { target: leftValue(s.puzzle), pairOp: '+' as const } : {}),
  }),
  glowTarget: (s) => (s.puzzle ? (solveScale(s.puzzle)[0] ?? null) : null),
  solution: (s) =>
    s.puzzle
      ? solveScale(s.puzzle)
          .slice(0, 1)
          .map((id) => ({ t: 'put' as const, id }))
      : [],
  phases: SCALE_PHASES,
  initialPhase: SCALE_PHASES_INITIAL,
  hudKey: (s) =>
    `${s.puzzle ? `${s.puzzle.a}${s.puzzle.op}${s.puzzle.b}|${s.puzzle.c}` : '-'}|${s.placed ?? ''}`,
  finale: (s) => isFinale(s.core),
  hintAction: { t: 'hint' },
  retryAction: { t: 'retry' },
};
