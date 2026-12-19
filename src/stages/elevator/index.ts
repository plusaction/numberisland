import { ko } from '../../i18n/ko';
import type { StageModule } from '../_shared/module';
import { isFinale } from '../_shared/round';
import {
  BELL_ID,
  ELEVATOR_PHASES,
  ELEVATOR_PHASES_INITIAL,
  type ElevatorAction,
  type ElevatorState,
  elevatorRules,
  initElevator,
  keys,
  ridePlan,
} from './rules';
import { createElevatorScene } from './scene';

/**
 * Goal line: "🏢 347 + 25 = ?" (or "🏢 347 + ? = 372") while riding. After the bell it tells the truth about
 * the floor the lift is on ("347 + 20 = 367"), never a false "= 372".
 */
export function elevatorGoal(s: ElevatorState): string {
  const p = s.puzzle;
  if (!p) return '';
  const op = p.op === '+' ? '+' : '−';
  if (s.phase === 'play')
    return p.asksFloor ? `🏢 ${p.start} ${op} ${p.amount} = ?` : `🏢 ${p.start} ${op} ? = ${p.target}`;
  const d = s.floor - p.start;
  return `🏢 ${p.start} ${d >= 0 ? '+' : '−'} ${Math.abs(d)} = ${s.floor}`;
}

export const elevatorModule: StageModule<ElevatorState, ElevatorAction> = {
  id: 'elevator',
  rules: { ...elevatorRules, init: (seed, level, opts) => initElevator(seed, level, opts) },
  bgm: 'escape',
  createScene: createElevatorScene,
  keyboard: {
    targets: (s) => (s.phase === 'play' && s.puzzle ? [...keys(s.puzzle).map((k) => k.id), BELL_ID] : []),
    confirm: (_s, id) => ({ action: { t: 'press', id } }),
  },
  praise: (s) => (s.phase === 'arrive' ? ko.stageHud.liftArrive : null),
  hud: (s) => ({
    core: s.core,
    question: s.core.asked?.question ?? null,
    goal: elevatorGoal(s),
    wrong: s.phase === 'oops' ? s.lastWrong : null,
    success: s.phase === 'arrive',
    ...(s.phase === 'play' ? { primary: { label: ko.stageHud.liftRing, left: 0 } } : {}),
  }),
  primaryAction: { t: 'press', id: BELL_ID },
  glowTarget: (s) => (s.puzzle ? (ridePlan(s.puzzle, s.floor)[0] ?? null) : null),
  solution: (s) => (s.puzzle ? ridePlan(s.puzzle, s.floor).map((id) => ({ t: 'press' as const, id })) : []),
  phases: ELEVATOR_PHASES,
  initialPhase: ELEVATOR_PHASES_INITIAL,
  hudKey: (s) =>
    `${s.puzzle ? `${s.puzzle.start}${s.puzzle.op}${s.puzzle.amount}` : '-'}|${s.floor}|${s.phase}`,
  finale: (s) => isFinale(s.core),
  hintAction: { t: 'hint' },
  retryAction: { t: 'retry' },
};
