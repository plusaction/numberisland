import { ko } from '../../i18n/ko';
import type { StageModule } from '../_shared/module';
import { isFinale } from '../_shared/round';
import {
  ADD_ONE,
  ADD_TEN,
  CASTLE_PHASES,
  CASTLE_PHASES_INITIAL,
  type CastleAction,
  type CastleState,
  castleRules,
  initCastle,
  solveCastle,
  TAKE_ONE,
  TAKE_TEN,
  towerValue,
} from './rules';
import { createCastleScene } from './scene';

/**
 * Goal line: "🏰 23 + ? = 47" while building. Right: "23 + 24 = 47". After a wrong "완성!" it tells the
 * truth about the tower ("23 + 21 = 44"), never a false "= 47".
 */
export function castleGoal(s: CastleState): string {
  const p = s.puzzle;
  if (!p) return '';
  const op = p.op === '+' ? '+' : '−';
  if (s.phase === 'play') return `🏰 ${p.start} ${op} ? = ${p.target}`;
  const v = towerValue(s);
  const d = v - p.start;
  return `🏰 ${p.start} ${d >= 0 ? '+' : '−'} ${Math.abs(d)} = ${v}`;
}

export const castleModule: StageModule<CastleState, CastleAction> = {
  id: 'castle',
  rules: { ...castleRules, init: (seed, level, opts) => initCastle(seed, level, opts) },
  bgm: 'pizza',
  createScene: createCastleScene,
  keyboard: {
    targets: (s) => (s.phase === 'play' && s.puzzle ? [ADD_TEN, ADD_ONE, TAKE_TEN, TAKE_ONE] : []),
    confirm: (_s, id) => ({ action: { t: 'block', id } }),
  },
  praise: (s) => (s.phase === 'raise' ? ko.stageHud.castleUp : null),
  hud: (s) => ({
    core: s.core,
    question: s.core.asked?.question ?? null,
    goal: castleGoal(s),
    wrong: s.phase === 'tumble' ? s.lastWrong : null,
    success: s.phase === 'raise',
    ...(s.phase === 'play' ? { primary: { label: ko.stageHud.castleDone, left: 0 } } : {}),
  }),
  primaryAction: { t: 'check' },
  glowTarget: (s) => {
    const first = solveCastle(s)[0];
    return first && first.t === 'block' ? first.id : null;
  },
  solution: (s) => solveCastle(s),
  phases: CASTLE_PHASES,
  initialPhase: CASTLE_PHASES_INITIAL,
  hudKey: (s) =>
    `${s.puzzle ? `${s.puzzle.start}${s.puzzle.op}${s.puzzle.target}` : '-'}|${s.tens}|${s.ones}|${s.phase}`,
  finale: (s) => isFinale(s.core),
  hintAction: { t: 'hint' },
  retryAction: { t: 'retry' },
};
