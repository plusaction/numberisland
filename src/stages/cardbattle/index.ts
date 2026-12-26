import { fmt as fill, ko } from '../../i18n/ko';
import type { HudView, StageModule } from '../_shared/module';
import {
  bestPlay,
  CARD_PHASES,
  CARD_PHASES_INITIAL,
  type CardAction,
  type CardState,
  cardRules,
  distance,
  HAND,
  initCards,
  solveCards,
  WINS_NEEDED,
} from './rules';
import { createCardScene, TOGGLE_ANCHOR } from './scene';

/** Goal line: the pair being built ("8 + 5 = ?"), its result once revealed; − puts the bigger first. */
function goal(s: CardState): string {
  const d = s.duel;
  if (!d) return '';
  const vals = s.picked.map((id) => d.hand[id] as number);
  if (s.op === '-' && vals.length === 2) vals.sort((a, b) => b - a);
  const sign = s.op === '+' ? '+' : '−';
  const res = s.phase === 'reveal' && s.mine ? String(s.mine.result) : '?';
  if (vals.length === 0) return `🎯 ${d.target}`;
  // the target stays in view next to the pair being built
  return `🃏 ${vals[0]} ${sign} ${vals[1] ?? '?'} = ${res} 🎯 ${d.target}`;
}

/** What the friend says: the challenge, then the comparison as words ("1 차이 vs 2 차이"). */
function say(s: CardState): HudView['say'] {
  const d = s.duel;
  if (!d) return undefined;
  const name = ko.cards.bots[s.bot];
  const at = s.core.index;
  // the cards are flying: "pick two" would be late, the comparison comes when they lie open
  if (s.phase === 'reveal' && s.phaseLeft >= 120) return undefined;
  if (s.phase === 'reveal' && s.mine) {
    const v = {
      t: d.target,
      r: s.mine.result,
      b: d.bot.result,
      dr: distance(d.target, s.mine.result),
      db: distance(d.target, d.bot.result),
      bot: name,
    };
    const text =
      s.mine.result === d.target
        ? fill(ko.cards.perfect, v)
        : s.outcome === 1
          ? fill(ko.cards.win, v)
          : s.outcome === -1
            ? fill(ko.cards.lose, v)
            : fill(ko.cards.tie, v);
    return { key: `reveal-${at}`, text };
  }
  if (at === 0) return { key: 'intro', text: fill(ko.cards.intro, { bot: name, t: d.target }) };
  // the second duel gives the monster's habit away (a hint the child can use for the whole match)
  if (at === 1)
    return { key: 'habit', text: `${ko.cards.habits[s.bot]} ${fill(ko.cards.next, { t: d.target })}` };
  return { key: `duel-${at}`, text: fill(ko.cards.next, { t: d.target }) };
}

export const cardModule: StageModule<CardState, CardAction> = {
  id: 'cardbattle',
  rules: { ...cardRules, init: (seed, level, opts) => initCards(seed, level, opts) },
  bgm: 'cards',
  createScene: createCardScene,
  keyboard: {
    targets: () => Array.from({ length: HAND }, (_, i) => i),
    // ←→ choose a card, ↑ is + and ↓ is −
    direct: (_s, dir) => (dir === 'up' ? { t: 'op', op: '+' } : dir === 'down' ? { t: 'op', op: '-' } : null),
    confirm: (_s, id) => ({ action: { t: 'card', id } }),
  },
  hud: (s) => {
    const sayNow = say(s);
    return {
      core: s.core,
      question: s.core.asked?.question ?? null,
      goal: goal(s),
      wrong: null,
      success: s.phase === 'reveal' && s.outcome === 1,
      hintMode: 'standard',
      ...(sayNow ? { say: sayNow } : {}),
      ...(s.phase === 'deal' && s.core.index === 0
        ? { cut: { key: 'versus', title: fill(ko.cards.versus, { bot: ko.cards.bots[s.bot] }) } }
        : {}),
      // "내기!" sits in the row under the cards; dim until two cards are picked
      ...(s.phase === 'play' || s.phase === 'deal'
        ? { primary: { label: ko.cards.play, left: 0, off: s.phase !== 'play' || s.picked.length < 2 } }
        : {}),
      ...(s.phase === 'play' || s.phase === 'deal'
        ? {
            toggles: [
              { id: '+', label: '+', on: s.op === '+' },
              { id: '-', label: '−', on: s.op === '-' },
            ],
          }
        : {}),
    };
  },
  // hint step 3+: a card of the exact pair glows (then the right sign)
  glowTarget: (s) => {
    const d = s.duel;
    if (!d) return null;
    const best = bestPlay(d.hand, d.target);
    const next = best.cards.find((id) => !s.picked.includes(id));
    return next ?? null;
  },
  solution: (s) => (s.phase === 'play' || s.phase === 'deal' ? solveCards(s) : []),
  phases: CARD_PHASES,
  initialPhase: CARD_PHASES_INITIAL,
  hudKey: (s) => `${s.picked.join(',')}|${s.op}|${s.wins}`,
  // match point: one more win takes the match
  finale: (s) => s.wins === WINS_NEEDED - 1 && s.phase !== 'done',
  hintAction: { t: 'hint' },
  retryAction: { t: 'retry' },
  primaryAction: { t: 'play' },
  toggleAnchor: TOGGLE_ANCHOR,
  toggleAction: (id) => ({ t: 'op', op: id === '-' ? '-' : '+' }),
};
