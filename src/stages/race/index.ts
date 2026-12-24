import { BALANCE } from '../../domain/balance';
import { fmt, ko } from '../../i18n/ko';
import type { HudView, StageModule } from '../_shared/module';
import {
  crossChoices,
  initRace,
  placeOf,
  RACE_PHASES,
  RACE_PHASES_INITIAL,
  type RaceAction,
  type RaceState,
  raceRules,
  STAR_SQUARES,
  solveRace,
} from './rules';
import { createRaceScene } from './scene';

/** Goal line: the question as a number sentence (□ for a missing term). */
function goal(s: RaceState): string {
  const q = s.core.asked?.question;
  if (!q) return '🏁';
  const shown = s.phase === 'boost' || s.phase === 'finish';
  const hole =
    q.form === 'MISSING' && q.missingIndex !== undefined && q.missingIndex >= 0 ? q.missingIndex : -1;
  const parts: string[] = [];
  q.operands.forEach((n, i) => {
    if (i > 0) parts.push(q.ops[i - 1] === '-' ? '−' : '+');
    parts.push(i === hole ? (shown ? String(q.answer) : '□') : String(n));
  });
  parts.push('=', hole >= 0 ? String(q.result) : shown ? String(q.answer) : '?');
  return `🏁 ${parts.join(' ')}`;
}

function say(s: RaceState): HudView['say'] {
  const at = s.core.index;
  if (s.phase === 'finish' && s.bubbleGem) return { key: 'finish', text: ko.race.kept };
  if (s.phase === 'finish')
    return { key: 'finish', text: s.place === 1 ? ko.race.win : fmt(ko.race.finish, { n: s.place ?? 2 }) };
  if (s.phase === 'slip') return { key: `slip-${s.core.wrong}`, text: ko.race.slip };
  // only right after the bubble took the banana (a later miss without it must not say so)
  if (s.phase === 'play' && s.core.wrong === s.blockedWrong && s.core.tick - s.blockedAt < 150)
    return { key: `blocked-${s.blocked}`, text: ko.race.blocked };
  if (s.phase === 'boost')
    return s.gain > 1
      ? { key: `turbo-${at}`, text: ko.race.turbo }
      : s.shield && s.streak % 3 === 0 && s.turboMode === 'shield'
        ? { key: `shield-${at}`, text: ko.race.gotShield }
        : { key: `boost-${at}`, text: ko.race.boost };
  if (s.phase === 'start' || (at === 0 && s.me < 0.5)) return { key: 'intro', text: ko.race.intro };
  if (s.core.puzzles - s.me <= 2) return { key: 'near', text: ko.race.near };
  if (s.fuel < 0.2) return { key: `fuel-${at}`, text: ko.race.lowFuel };
  // a rival is in front: cheer the child on (no line while leading — the boosts speak for themselves)
  return placeOf(s.me, s.rivals) > 1 ? { key: 'behind', text: ko.race.behind } : undefined;
}

const DIRS = ['left', 'up', 'right'] as const;

/** The next right answer in a row brings a turbo: now it matters what it is for. */
export const turboNext = (s: RaceState) =>
  s.phase !== 'finish' && s.streak % BALANCE.race.turboEvery === BALANCE.race.turboEvery - 1;

export const raceModule: StageModule<RaceState, RaceAction> = {
  id: 'race',
  rules: { ...raceRules, init: (seed, level, opts) => initRace(seed, level, opts) },
  bgm: 'race',
  createScene: createRaceScene,
  keyboard: {
    targets: () => [],
    confirm: () => ({}),
    // ← ↑ → steer into that lane's answer at once
    direct: (s, dir) => {
      const q = s.core.asked?.question;
      const c = q && dir !== 'down' ? crossChoices(q)[DIRS.indexOf(dir)] : undefined;
      return c ? { t: 'pick', value: c.value } : undefined;
    },
  },
  hud: (s) => {
    const q = s.core.asked?.question ?? null;
    const sayNow = say(s);
    return {
      core: s.core,
      question: q,
      goal: goal(s),
      wrong: s.phase === 'slip' ? s.lastWrong : null,
      success: s.phase === 'boost',
      hintMode: 'standard',
      ...(sayNow ? { say: sayNow } : {}),
      ...(s.phase === 'start' ? { cut: { key: 'ready', title: ko.race.ready } } : {}),
      // the two turbo keys come only when the next right answer is a turbo: until then they were two more
      // buttons with nothing to do (V3 7.3)
      ...(turboNext(s)
        ? {
            toggles: [
              { id: 'dash', label: ko.race.dash, on: s.turboMode === 'dash' },
              {
                id: 'shield',
                label: s.shield ? ko.race.shieldOn : ko.race.shield,
                on: s.turboMode === 'shield',
              },
            ],
          }
        : {}),
      ...(q && s.phase !== 'finish'
        ? { cross: { choices: crossChoices(q), tried: s.tried, off: s.phase !== 'play' } }
        : {}),
      race: {
        me: s.me,
        rivals: s.rivals,
        length: s.core.puzzles,
        place: s.place ?? placeOf(s.me, s.rivals),
        stars: STAR_SQUARES.filter((sq) => !s.stars.includes(sq)),
        fuel: s.phase === 'finish' ? 1 : s.fuel,
      },
    };
  },
  solution: (s) => (s.phase === 'play' || s.phase === 'start' ? solveRace(s) : []),
  phases: RACE_PHASES,
  initialPhase: RACE_PHASES_INITIAL,
  hudKey: (s) =>
    // positions change every tick: quarter squares / tenths of fuel are enough for the mini track
    `${s.turboMode}${s.shield ? 1 : 0}${turboNext(s) ? 1 : 0}|${s.core.wrong === s.blockedWrong && s.core.tick - s.blockedAt < 150 ? 1 : 0}|${s.tried.length}|${Math.round(s.me * 4)}|${s.rivals.map((r) => Math.round(r * 4)).join(',')}|${Math.round(s.fuel * 10)}`,
  hintAction: { t: 'hint' },
  retryAction: { t: 'retry' },
  crossAction: (value) => ({ t: 'pick', value }),
  toggleAction: (id) => ({ t: 'mode', mode: id === 'shield' ? 'shield' : 'dash' }),
  realtime: true,
};
