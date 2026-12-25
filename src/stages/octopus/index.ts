import { ko } from '../../i18n/ko';
import type { StageModule } from '../_shared/module';
import { isFinale } from '../_shared/round';
import {
  bestPair,
  fromTheLeft,
  initOctopus,
  OCTOPUS_PHASES,
  OCTOPUS_PHASES_INITIAL,
  type OctopusAction,
  type OctopusState,
  octopusPlan,
  octopusRules,
  openBaskets,
  PLATE_ID,
  sumsFor,
} from './rules';
import { createOctopusScene } from './scene';

const sign = (op: string) => (op === '-' ? '−' : '+');

/** "🐙 8 + 5 + 2 = ?" → "🐙 8 + 2 = ?" → "🐙 10 + 5 = ?" → the whole sentence with its answer. */
export function octopusGoal(s: OctopusState): string {
  const p = s.puzzle;
  if (!p) return '';
  const [a, b, c] = p.operands;
  const all = `🐙 ${a} ${sign(p.ops[0])} ${b} ${sign(p.ops[1])} ${c} =`;
  if (s.phase === 'pick' || s.picked.length < 2) return `${all} ?`;
  if (s.phase === 'sold' || s.phase === 'done') return `${all} ${p.answer}`;
  const { first, last } = sumsFor(p, [s.picked[0] as number, s.picked[1] as number]);
  if (s.made === null) return `🐙 ${first.x} ${sign(first.op)} ${first.y} = ?`;
  if (s.phase === 'join') return `🐙 ${first.x} ${sign(first.op)} ${first.y} = ${first.made}`;
  return `🐙 ${last.x} ${sign(last.op)} ${last.y} = ?`;
}

/** Did the child start with the pair that makes a round number? */
const clever = (s: OctopusState) => {
  const p = s.puzzle;
  if (!p || fromTheLeft(p) || s.made === null || s.made % 10 !== 0) return false;
  const best = bestPair(p);
  return best.every((id) => s.picked.includes(id));
};

function say(s: OctopusState): { key: string; text: string } | null {
  if (s.phase === 'pick' && s.early > 0)
    return { key: `left-${s.core.index}-${s.early}`, text: ko.stageHud.octoLeft };
  if (s.phase === 'pick' && s.core.index === 0) return { key: 'first', text: ko.stageHud.octoFirst };
  if ((s.phase === 'join' || s.phase === 'last') && clever(s))
    return { key: `ten-${s.core.index}`, text: ko.stageHud.octoTen };
  return null;
}

export const octopusModule: StageModule<OctopusState, OctopusAction> = {
  id: 'octopus',
  rules: { ...octopusRules, init: (seed, level, opts) => initOctopus(seed, level, opts) },
  bgm: 'fishing',
  createScene: createOctopusScene,
  keyboard: {
    targets: (s) => {
      if (!s.puzzle) return [];
      if (s.phase === 'pick') return openBaskets(s.puzzle);
      if (s.phase !== 'part' && s.phase !== 'last') return [];
      return (s.sum?.plates ?? []).flatMap((v, i) => (s.tried.includes(v) ? [] : [PLATE_ID + i]));
    },
    confirm: (_s, id) => ({ action: id >= PLATE_ID ? { t: 'plate', id } : { t: 'basket', id } }),
  },
  hud: (s) => {
    const line = say(s);
    return {
      core: s.core,
      // hints and the "try again" picture help with the little sum on the counter
      question: s.sum?.q ?? s.core.asked?.question ?? null,
      goal: octopusGoal(s),
      wrong:
        s.phase === 'ink' && s.lastWrong
          ? { value: s.lastWrong.value, ...(s.lastWrong.tag ? { tag: s.lastWrong.tag } : {}) }
          : null,
      success: s.phase === 'sold',
      canUndo: s.phase === 'part' || (s.phase === 'pick' && s.picked.length > 0),
      ...(line ? { say: line } : {}),
    };
  },
  undoAction: { t: 'undo' },
  glowTarget: (s) => {
    const next = octopusPlan(s)[0];
    return next && 'id' in next ? next.id : null;
  },
  solution: (s) => octopusPlan(s).slice(0, 1),
  phases: OCTOPUS_PHASES,
  initialPhase: OCTOPUS_PHASES_INITIAL,
  hudKey: (s) =>
    `${s.puzzle?.operands.join()}|${s.picked.join()}|${s.phase}|${s.made}|${s.early}|${s.sum?.q.key ?? ''}`,
  finale: (s) => isFinale(s.core),
  hintAction: { t: 'hint' },
  retryAction: { t: 'retry' },
};
