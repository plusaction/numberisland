import { ko } from '../../i18n/ko';
import type { StageModule } from '../_shared/module';
import { isFinale } from '../_shared/round';
import {
  initScale,
  leftValue,
  rightValue,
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
 * "6 + 3 = 4 + 5" when level, "6 + 3 < 4 + 7" when the right side is heavier — never a false "=". With the first
 * of two small weights on: "6 + 3 = 4 + 2 + ?".
 */
export function scaleGoal(s: ScaleState): string {
  const p = s.puzzle;
  if (!p) return '';
  const op = p.op === '+' ? '+' : '−';
  const left = `${p.a} ${op} ${p.b}`;
  const right = [p.c, ...s.on.map((id) => p.weights.find((x) => x.id === id)?.value ?? 0)].join(' + ');
  if (s.phase === 'play') return `⚖️ ${left} = ${right} + ?`;
  const L = leftValue(p);
  const R = rightValue(p, s.on);
  const rel = L === R ? '=' : L < R ? '<' : '>';
  return `⚖️ ${left} ${rel} ${right}`;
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
    canUndo: s.phase === 'play' && s.on.length > 0,
    core: s.core,
    question: s.core.asked?.question ?? null,
    goal: scaleGoal(s),
    wrong: s.phase === 'tip' ? s.lastWrong : null,
    success: s.phase === 'level',
    hintMode: 'pair',
    ...(s.puzzle ? { target: leftValue(s.puzzle), pairOp: '+' as const } : {}),
  }),
  glowTarget: (s) => (s.puzzle ? (solveScale(s.puzzle, s.on)[0] ?? null) : null),
  solution: (s) =>
    s.puzzle
      ? solveScale(s.puzzle, s.on)
          .slice(0, 1)
          .map((id) => ({ t: 'put' as const, id }))
      : [],
  phases: SCALE_PHASES,
  initialPhase: SCALE_PHASES_INITIAL,
  hudKey: (s) =>
    `${s.puzzle ? `${s.puzzle.a}${s.puzzle.op}${s.puzzle.b}|${s.puzzle.c}` : '-'}|${s.on.join(',')}`,
  finale: (s) => isFinale(s.core),
  picks: (s) => s.on,
  undoAction: { t: 'undo' },
  hintAction: { t: 'hint' },
  retryAction: { t: 'retry' },
};
