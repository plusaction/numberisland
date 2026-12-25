import { ko } from '../../i18n/ko';
import type { StageModule } from '../_shared/module';
import { isFinale } from '../_shared/round';
import {
  initSubmarine,
  isClose,
  KEY_ID,
  KEYS,
  LIGHT_ID,
  SUBMARINE_PHASES,
  SUBMARINE_PHASES_INITIAL,
  type SubAction,
  type SubState,
  submarineRules,
  subPlan,
} from './rules';
import { createSubmarineScene } from './scene';

/** Down is deeper. */
const ARROW = { left: -1, right: 1, up: -10, down: 10 } as const;

export function submarineGoal(s: SubState): string {
  const p = s.puzzle;
  if (!p) return '';
  const known = s.phase === 'found' || s.phase === 'done';
  // the first step only asks where it is close to: "약 ?" (V3 7.3)
  const about = s.phase === 'pick' || s.phase === 'dive' ? `${ko.stageHud.about} ` : '';
  return `🤿 ${p.a} ${p.op === '-' ? '−' : '+'} ${p.b} = ${about}${known ? p.answer : '?'}`;
}

function say(s: SubState): { key: string; text: string } | null {
  const p = s.puzzle;
  if (!p) return null;
  if (s.phase === 'pick') return { key: `near-${s.core.index}`, text: ko.stageHud.subNear };
  const lamp = s.lamp === null ? undefined : p.lamps[s.lamp];
  if (s.phase === 'dive' && lamp !== undefined && isClose(p, lamp))
    return { key: `close-${s.core.index}`, text: ko.stageHud.subClose };
  return null;
}

export const submarineModule: StageModule<SubState, SubAction> = {
  id: 'submarine',
  rules: { ...submarineRules, init: (seed, level, opts) => initSubmarine(seed, level, opts) },
  bgm: 'fishing',
  createScene: createSubmarineScene,
  keyboard: {
    targets: (s) =>
      s.phase === 'pick' && s.puzzle
        ? s.puzzle.lamps.map((_, i) => i)
        : s.phase === 'play'
          ? [...KEYS.map((_, i) => KEY_ID + i), LIGHT_ID]
          : [],
    // the lamps are chosen with the arrows and Enter; then ↑↓ turn the 10-wheel, ←→ the 1-wheel, Enter lights
    direct: (s, dir) => (s.phase === 'pick' ? null : { t: 'press', id: KEY_ID + KEYS.indexOf(ARROW[dir]) }),
    confirm: (s, id) => ({ action: s.phase === 'pick' ? { t: 'lamp', id } : { t: 'press', id: LIGHT_ID } }),
  },
  praise: (s) => (s.phase === 'found' ? ko.stageHud.subFound : null),
  hud: (s) => {
    const line = say(s);
    return {
      core: s.core,
      question: s.core.asked?.question ?? null,
      goal: submarineGoal(s),
      wrong: s.phase === 'silly' ? s.lastWrong : null,
      success: s.phase === 'found',
      ...(line ? { say: line } : {}),
      ...(s.phase === 'play' ? { primary: { label: ko.stageHud.subLight, left: 0 } } : {}),
    };
  },
  primaryAction: { t: 'press', id: LIGHT_ID },
  glowTarget: (s) => {
    const a = subPlan(s)[0];
    return a && 'id' in a ? a.id : null;
  },
  solution: subPlan,
  phases: SUBMARINE_PHASES,
  initialPhase: SUBMARINE_PHASES_INITIAL,
  hudKey: (s) => `${submarineGoal(s)}|${s.core.index}|${s.depth}|${s.phase}`,
  finale: (s) => isFinale(s.core),
  hintAction: { t: 'hint' },
  retryAction: { t: 'retry' },
};
