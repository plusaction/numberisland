import { ko } from '../../i18n/ko';
import type { StageModule } from '../_shared/module';
import { isFinale } from '../_shared/round';
import { createBubbleCoopScene } from './coop-scene';
import {
  answerOf,
  BUBBLE_PHASES,
  BUBBLE_PHASES_INITIAL,
  type BubbleAction,
  type BubbleState,
  bubbleRules,
  initBubble,
  LEFT,
  RIGHT,
  sideText,
  sideValue,
  solveBubble,
  TWIN,
} from './rules';
import { createBubbleScene } from './scene';

/**
 * Goal line: "🫧 9 + 4 ? 12" while the child decides. Once a bubble is tapped it shows the true relation of
 * the two sides — "9 + 4 > 12", or "6 + 3 = 9" for twins — never a false sign.
 */
export function bubbleGoal(s: BubbleState): string {
  const p = s.puzzle;
  if (!p) return '';
  const [l, r] = p.sides;
  if (s.picked === null) return `🫧 ${sideText(l)} ? ${sideText(r)}`;
  const L = sideValue(l);
  const R = sideValue(r);
  const rel = L === R ? '=' : L > R ? '>' : '<';
  return `🫧 ${sideText(l)} ${rel} ${sideText(r)}`;
}

export const bubbleModule: StageModule<BubbleState, BubbleAction> = {
  id: 'bubble',
  rules: { ...bubbleRules, init: (seed, level, opts) => initBubble(seed, level, opts) },
  bgm: 'fishing',
  createScene: createBubbleScene,
  coop: { createScene: createBubbleCoopScene },
  keyboard: {
    // left, twin, right — the order they float on screen
    targets: (s) => (s.phase === 'play' && s.puzzle ? [LEFT, TWIN, RIGHT] : []),
    confirm: (_s, id) => ({ action: { t: 'pick', id } }),
  },
  praise: (s) => (s.phase === 'pop' && s.picked === TWIN ? ko.stageHud.twins : null),
  hud: (s) => ({
    core: s.core,
    question: s.core.asked?.question ?? null,
    goal: bubbleGoal(s),
    wrong: s.phase === 'wobble' ? s.lastWrong : null,
    success: s.phase === 'pop',
  }),
  glowTarget: (s) => (s.puzzle ? answerOf(s.puzzle) : null),
  solution: (s) => (s.puzzle ? solveBubble(s.puzzle).map((id) => ({ t: 'pick' as const, id })) : []),
  phases: BUBBLE_PHASES,
  initialPhase: BUBBLE_PHASES_INITIAL,
  hudKey: (s) =>
    `${s.puzzle ? s.puzzle.sides.map(sideText).join('|') : '-'}|${s.picked ?? ''}|${s.phase === 'wobble' ? 'w' : ''}`,
  finale: (s) => isFinale(s.core),
  hintAction: { t: 'hint' },
  retryAction: { t: 'retry' },
};
