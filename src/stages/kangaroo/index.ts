import { ko } from '../../i18n/ko';
import type { StageModule } from '../_shared/module';
import { isFinale } from '../_shared/round';
import {
  hopKeys,
  hopPlan,
  initKangaroo,
  KANGAROO_PHASES,
  KANGAROO_PHASES_INITIAL,
  type KangarooAction,
  type KangarooState,
  kangarooRules,
} from './rules';
import { createKangarooScene, PULL, ROO } from './scene';

const ARROW = { left: -1, right: 1, up: 10, down: -10 } as const;

/**
 * Goal line: "🦘 347 + 25 = ?" or "🦘 347 + ? = 372". After "여기!" it tells the truth about where the
 * kangaroo stands ("347 + 15 = 362"), never a false sum.
 */
export function kangarooGoal(s: KangarooState): string {
  const p = s.puzzle;
  if (!p) return '';
  const op = p.op === '+' ? '+' : '−';
  if (s.phase === 'play')
    return p.asksSpot ? `🦘 ${p.start} ${op} ${p.amount} = ?` : `🦘 ${p.start} ${op} ? = ${p.target}`;
  // hopped the other way? then the sign says so too ("9 − 2 = 7", not "9 + 2 = 7")
  const went = s.spot === p.start ? op : s.spot > p.start ? '+' : '−';
  return `🦘 ${p.start} ${went} ${Math.abs(s.spot - p.start)} = ${s.spot}`;
}

export const kangarooModule: StageModule<KangarooState, KangarooAction> = {
  id: 'kangaroo',
  rules: { ...kangarooRules, init: (seed, level, opts) => initKangaroo(seed, level, opts) },
  bgm: 'slime',
  createScene: createKangarooScene,
  keyboard: {
    targets: (s) => (s.phase === 'play' && s.puzzle ? hopKeys(s.puzzle).map((k) => k.id) : []),
    // tens and ones: each arrow is a hop (←→ 1, ↑↓ 10) and Enter says "here"; with 100 and 1000 on the keys the
    // arrows choose a key and Enter hops
    direct: (s, dir) => {
      if (s.phase !== 'play' || !s.puzzle) return undefined;
      if (s.puzzle.sizes.length > 2) return null;
      const id = hopKeys(s.puzzle).find((k) => k.step === ARROW[dir])?.id;
      return id === undefined ? undefined : { t: 'hop', id };
    },
    confirm: (s, id) => ({
      action: s.puzzle && s.puzzle.sizes.length > 2 ? { t: 'hop', id } : { t: 'stop' },
    }),
  },
  praise: (s) => (s.phase === 'land' ? ko.stageHud.hopRight : null),
  hud: (s) => ({
    core: s.core,
    question: s.core.asked?.question ?? null,
    goal: kangarooGoal(s),
    wrong: s.phase === 'oops' ? s.lastWrong : null,
    success: s.phase === 'land',
    ...(s.phase === 'play' ? { primary: { label: ko.stageHud.hopStop, left: 0 } } : {}),
  }),
  primaryAction: { t: 'stop' },
  glowTarget: (s) => {
    const first = s.puzzle ? hopPlan(s.puzzle, s.spot)[0] : undefined;
    return first && first.t === 'hop' ? first.id : null;
  },
  solution: (s) => (s.puzzle ? hopPlan(s.puzzle, s.spot) : []),
  phases: KANGAROO_PHASES,
  initialPhase: KANGAROO_PHASES_INITIAL,
  hudKey: (s) =>
    `${s.puzzle ? `${s.puzzle.start}${s.puzzle.op}${s.puzzle.amount}` : '-'}|${s.spot}|${s.phase}`,
  finale: (s) => isFinale(s.core),
  dragFrom: ROO,
  targetOf: (a) => (a.t === 'hop' ? PULL + a.id : null),
  hintAction: { t: 'hint' },
  retryAction: { t: 'retry' },
};
