import type { StageModule } from '../_shared/module';
import { isFinale } from '../_shared/round';
import { askedFirst } from '../_shared/ways';
import {
  BOMB_PHASES,
  BOMB_PHASES_INITIAL,
  type BombAction,
  type BombState,
  bombRules,
  initBomb,
  solveBomb,
} from './rules';
import { createBombScene } from './scene';

/** Goal line; every wire the child cuts fills the next "?" with its number (picked order; bigger first for −). */
function goal(s: BombState): string {
  const p = s.puzzle;
  if (!p) return '';
  const picked = s.cut.map((id) => p.wires.find((w) => w.id === id)?.value ?? 0);
  const slot = (i: number) => (picked[i] !== undefined ? String(picked[i]) : '?');
  // after a miss, show what the cut wires really make (a true sentence), never a false "= target"
  const rhs = s.phase === 'puff' && s.lastWrong ? s.lastWrong.made : p.target;
  switch (p.mode) {
    case 'SUM2':
      return `💣 ${slot(0)} + ${slot(1)} = ${rhs}`;
    case 'DIFF2': {
      picked.sort((a, b) => b - a);
      return `💣 ${slot(0)} − ${slot(1)} = ${rhs}`;
    }
    case 'SUM3':
      return `💣 ${slot(0)} + ${slot(1)} + ${slot(2)} = ${rhs}`;
    case 'PLACE':
      return `💣 ${p.target}`;
  }
}

/** Wires still to cut so that what is cut now becomes a right set; null = the current cuts cannot be part of one. */
function nextCuts(s: BombState): number[] | null {
  const p = s.puzzle;
  if (!p) return [];
  const sets = askedFirst(
    solveBomb(p),
    (id) => p.wires.find((w) => w.id === id)?.value,
    s.core.asked?.question,
  );
  // place-value boards: cutting a wire replaces the one already cut in its group, so any right set works
  if (p.mode === 'PLACE') return (sets[0] ?? []).filter((id) => !s.cut.includes(id));
  const fit = sets.find((set) => s.cut.every((id) => set.includes(id)));
  return fit ? fit.filter((id) => !s.cut.includes(id)) : null;
}

export const bombModule: StageModule<BombState, BombAction> = {
  id: 'bomb',
  rules: { ...bombRules, init: (seed, level, opts) => initBomb(seed, level, opts) },
  bgm: 'bomb',
  createScene: createBombScene,
  keyboard: {
    targets: (s) => s.puzzle?.wires.map((w) => w.id) ?? [],
    confirm: (_s, id) => ({ action: { t: 'cut', id } }),
  },
  hud: (s) => ({
    canUndo: s.phase === 'play' && s.cut.length > 0,
    core: s.core,
    question: s.core.asked?.question ?? null,
    goal: goal(s),
    wrong: s.phase === 'puff' ? s.lastWrong : null,
    success: s.phase === 'defuse',
    hintMode: s.puzzle && s.puzzle.mode !== 'PLACE' ? 'pair' : 'standard',
    ...(s.puzzle ? { target: s.puzzle.target, pairOp: s.puzzle.mode === 'DIFF2' ? '-' : '+' } : {}),
    ...(s.puzzle?.mode === 'SUM3' ? { pairWay: '★ + ★ + ★' } : {}),
  }),
  glowTarget: (s) => {
    if (!s.puzzle || s.puzzle.mode === 'PLACE') return null;
    const next = nextCuts(s);
    return next && next.length > 0 ? (next[0] as number) : null;
  },
  // from what is already cut: finish a right set, or take the last cut back first (V2 1.1 — a re-tap
  // reconnects, so replaying the whole answer over a half-cut bomb would only toggle wires on and off)
  solution: (s) => {
    const next = nextCuts(s);
    if (next === null) return s.cut.length > 0 ? [{ t: 'undo' as const }] : [];
    return next.map((id) => ({ t: 'cut' as const, id }));
  },
  phases: BOMB_PHASES,
  initialPhase: BOMB_PHASES_INITIAL,
  hudKey: (s) => `${s.puzzle ? 1 : 0}|${s.cut.join(',')}`,
  finale: (s) => isFinale(s.core),
  hintAction: { t: 'hint' },
  picks: (s) => s.cut,
  pickValue: (s, id) => s.puzzle?.wires.find((w) => w.id === id)?.value,
  undoAction: { t: 'undo' },
  retryAction: { t: 'retry' },
};
