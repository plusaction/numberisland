import type { StageModule } from '../_shared/module';
import { isFinale } from '../_shared/round';
import {
  BEE_PHASES,
  BEE_PHASES_INITIAL,
  type BeeAction,
  type BeeState,
  beeRules,
  initBee,
  solveBee,
} from './rules';
import { createBeeScene } from './scene';

/**
 * Goal line: "🐝 ? + ? = 13" (or "? + ? + ? = 13"), each visited flower's number dropping into the next "?".
 * After a miss it shows what those flowers really make — a true sentence, never a false "= 13".
 */
export function beeGoal(s: BeeState): string {
  const p = s.puzzle;
  if (!p) return '';
  const vals = s.picked.map((id) => p.flowers.find((f) => f.id === id)?.value);
  const slots = Array.from({ length: p.need }, (_, i) => (vals[i] !== undefined ? String(vals[i]) : '?'));
  const rhs = s.phase === 'buzz' && s.lastWrong ? s.lastWrong.made : p.target;
  return `🐝 ${slots.join(' + ')} = ${rhs}`;
}

export const beeModule: StageModule<BeeState, BeeAction> = {
  id: 'bee',
  rules: { ...beeRules, init: (seed, level, opts) => initBee(seed, level, opts) },
  bgm: 'fishing',
  createScene: createBeeScene,
  keyboard: {
    targets: (s) => (s.phase === 'play' ? (s.puzzle?.flowers.map((f) => f.id) ?? []) : []),
    confirm: (_s, id) => ({ action: { t: 'tap', id } }),
  },
  picks: (s) => s.picked,
  pickValue: (s, id) => s.puzzle?.flowers.find((f) => f.id === id)?.value,
  hud: (s) => ({
    canUndo: s.phase === 'play' && s.picked.length > 0,
    core: s.core,
    question: s.core.asked?.question ?? null,
    goal: beeGoal(s),
    wrong: s.phase === 'buzz' ? s.lastWrong : null,
    success: s.phase === 'fly',
    hintMode: 'pair',
    ...(s.puzzle ? { target: s.puzzle.target, pairOp: '+' as const } : {}),
    ...(s.puzzle?.need === 3 ? { pairWay: '★ + ★ + ★' } : {}),
  }),
  glowTarget: (s) => (s.puzzle ? (solveBee(s.puzzle)[0]?.[0] ?? null) : null),
  solution: (s) => {
    if (!s.puzzle) return [];
    const set = solveBee(s.puzzle)[0] ?? [];
    // first let go of any flower that is not in the set, then visit the rest of it
    const drop = s.picked.filter((id) => !set.includes(id)).map((id) => ({ t: 'tap' as const, id }));
    const add = set.filter((id) => !s.picked.includes(id)).map((id) => ({ t: 'tap' as const, id }));
    return [...drop, ...add];
  },
  undoAction: { t: 'undo' },
  phases: BEE_PHASES,
  initialPhase: BEE_PHASES_INITIAL,
  hudKey: (s) =>
    `${s.puzzle ? `${s.puzzle.target}|${s.puzzle.flowers.map((f) => f.value).join(',')}` : '-'}|${s.picked.join(',')}`,
  finale: (s) => isFinale(s.core),
  hintAction: { t: 'hint' },
  retryAction: { t: 'retry' },
};
