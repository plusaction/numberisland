import { ko } from '../../i18n/ko';
import type { StageModule } from '../_shared/module';
import { isFinale } from '../_shared/round';
import {
  actionFor,
  boxValue,
  deliverPlan,
  initParcel,
  PARCEL_PHASES,
  PARCEL_PHASES_INITIAL,
  type ParcelAction,
  type ParcelState,
  parcelRules,
  parcelTargets,
  targetOf,
} from './rules';
import { createParcelScene } from './scene';

/** Goal line: "📦 347 + 25 = ?"; the sum shows once it is right (the wrong digits stand in the boxes). */
export function parcelGoal(s: ParcelState): string {
  const p = s.puzzle;
  if (!p) return '';
  const op = p.op === '+' ? '+' : '−';
  return `📦 ${p.a} ${op} ${p.b} = ${s.phase === 'sent' || s.phase === 'done' ? boxValue(s.boxes) : '?'}`;
}

export const parcelModule: StageModule<ParcelState, ParcelAction> = {
  id: 'parcel',
  rules: { ...parcelRules, init: (seed, level, opts) => initParcel(seed, level, opts) },
  bgm: 'pizza',
  createScene: createParcelScene,
  keyboard: {
    targets: (s) => (s.phase === 'play' && s.puzzle ? parcelTargets(s.puzzle) : []),
    confirm: (_s, id) => {
      const action = actionFor(id);
      return action ? { action } : {};
    },
  },
  praise: (s) => (s.phase === 'sent' ? ko.stageHud.parcelSent : null),
  hud: (s) => ({
    core: s.core,
    question: s.core.asked?.question ?? null,
    goal: parcelGoal(s),
    wrong: s.phase === 'oops' ? s.lastWrong : null,
    success: s.phase === 'sent',
    ...(s.phase === 'play' ? { primary: { label: ko.stageHud.parcelSend, left: 0 } } : {}),
  }),
  primaryAction: { t: 'send' },
  glowTarget: (s) => {
    if (!s.puzzle) return null;
    for (const a of deliverPlan(s.puzzle, s)) {
      // picking the box the cursor is already on needs no glow: show the parcel to put in
      if (a.t === 'box' && a.i === s.cursor) continue;
      const id = targetOf(a);
      if (id !== null) return id;
    }
    return null;
  },
  solution: (s) => (s.puzzle ? deliverPlan(s.puzzle, s) : []),
  targetOf,
  phases: PARCEL_PHASES,
  initialPhase: PARCEL_PHASES_INITIAL,
  hudKey: (s) =>
    `${s.puzzle ? `${s.puzzle.a}${s.puzzle.op}${s.puzzle.b}` : '-'}|${s.boxes.join(',')}|${s.marks.join(',')}|${s.cursor}|${s.phase}`,
  finale: (s) => isFinale(s.core),
  hintAction: { t: 'hint' },
  retryAction: { t: 'retry' },
};
