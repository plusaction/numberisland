/** Result screen — fixed order (SPEC §12.2): ① stars one by one ② "새로 해낸 것" ③ next goal. */
import { motion } from 'motion/react';
import { type ReactNode, useEffect, useState } from 'react';
import { useStore } from 'zustand';
import type { GameStore } from '../../application/stores/game';
import type { BadgeKind } from '../../domain/badges';
import { bestStreak } from '../../domain/combo';
import { DEX, eggOf } from '../../domain/dex/dex';
import { KEYRINGS } from '../../domain/keyrings';
import type { Achievement, NextGoal } from '../../domain/progression/progression';
import { fmt, ko } from '../../i18n/ko';
import { audio } from '../../infra/audio/audio';
import { KeyringIcon } from '../bag/KeyringIcon';
import { Button } from '../components/Button';
import { GemIcon } from '../components/GemIcon';
import { SpeakButton } from '../components/SpeakButton';
import { EggHatch } from '../dex/EggHatch';
import { EggIcon } from '../dex/EggIcon';
import { GrowthIcon } from '../growth/GrowthIcon';
import { mapName } from '../mapName';

export function achievementText(a: Achievement): string {
  switch (a.kind) {
    case 'firstSkill':
      return fmt(ko.achievements.firstSkill, { skill: ko.skills[a.skill] });
    case 'firstClear':
      return fmt(ko.achievements.firstClear, { stage: ko.stages[a.stage].name });
    case 'moreStars':
      return fmt(ko.achievements.moreStars, { stars: a.stars });
    case 'fewerHints':
      return fmt(ko.achievements.fewerHints, { diff: a.diff });
    case 'moreCorrect':
      return fmt(ko.achievements.moreCorrect, { diff: a.diff });
    case 'perfect':
      return ko.achievements.perfect;
    case 'effort':
      return fmt(ko.achievements.effort, { correct: a.correct });
    case 'rankUp':
      return fmt(ko.achievements.rankUp, { rank: ko.ranks[a.rank] ?? '' });
  }
}

export function goalText(g: NextGoal): string {
  switch (g.kind) {
    case 'rank':
      return fmt(ko.goals.rank, { have: g.have, need: g.need, rank: ko.ranks[g.rank] ?? '' });
    case 'stars':
      return fmt(ko.goals.stars, { stage: ko.stages[g.stage].name, stars: g.stars });
    case 'tryStage':
      return fmt(ko.goals.tryStage, { stage: ko.stages[g.stage].name });
    case 'map':
      return fmt(ko.goals.map, { stage: ko.stages[g.stage].name, map: g.map });
    case 'allDone':
      return ko.goals.allDone;
  }
}

/** Gems counted up one by one with a soft clink (shown at once with reduced motion). */
function CountUp({ to, delay, still }: { to: number; delay: number; still: boolean }) {
  const [n, setN] = useState(still ? to : 0);
  useEffect(() => {
    if (still) {
      setN(to);
      return;
    }
    setN(0);
    const steps = Math.min(to, 20);
    const timers: number[] = [];
    for (let i = 1; i <= steps; i++)
      timers.push(
        window.setTimeout(
          () => {
            setN(Math.round((to * i) / steps));
            if (i % 3 === 0 || i === steps) audio.play('coin', { pitch: 1 + i * 0.02 });
          },
          delay * 1000 + i * 55,
        ),
      );
    return () => {
      for (const t of timers) window.clearTimeout(t);
    };
  }, [to, delay, still]);
  return <span data-testid="gem-count">{n}</span>;
}

/** A shower of paper confetti over the card for a three-star round (DOM only, skipped with reduced motion). */
function Confetti() {
  const bits = Array.from({ length: 28 }, (_, i) => i);
  const colours = ['#ff7fa8', '#ffd84d', '#3ddc97', '#4a9fe0', '#b18cff', '#ffb347'];
  return (
    <div className="result-confetti" aria-hidden="true">
      {bits.map((i) => (
        <i
          key={i}
          style={{
            left: `${(i * 37) % 100}%`,
            background: colours[i % colours.length],
            animationDelay: `${1.5 + (i % 7) * 0.08}s`,
            animationDuration: `${1.6 + (i % 5) * 0.25}s`,
            rotate: `${(i * 53) % 360}deg`,
          }}
        />
      ))}
    </div>
  );
}

export function ResultScreen({
  store,
  reducedMotion: reduce,
}: {
  store: GameStore;
  /** The child's own setting, else the system's. */
  reducedMotion: boolean;
}) {
  const result = useStore(store, (s) => s.lastResult);
  const outcome = useStore(store, (s) => s.lastOutcome);
  useEffect(() => {
    if (!result) return;
    audio.playBgm('result', result.correct);
    for (let i = 0; i < result.stars; i++)
      audio.play('star', { delay: 0.35 + i * 0.45, pitch: 1 + i * 0.12 });
    if (store.getState().lastOutcome?.mapUnlocked !== undefined) audio.play('levelup', { delay: 2.2 });
  }, [result, store]);
  if (!result || !outcome) return null;
  const newThing = achievementText(outcome.achievement);
  const goal = goalText(outcome.next);
  const delay = (i: number) => (reduce ? 0 : 0.35 + i * 0.45);
  const best = bestStreak(result.answers);
  const grew = outcome.newGrowth;
  /** The next guest of this stage, still in its egg. */
  const egg = eggOf(outcome.profile.stageStats[result.stage].plays);
  const gift = outcome.newGift;
  const rings = KEYRINGS.filter((r) => outcome.newKeyrings.includes(r.id));
  const at = (i: number) => (reduce ? null : 1.6 + i * 0.25);
  const opened =
    outcome.mapUnlocked !== undefined ? ko.maps.stages[result.stage][outcome.mapUnlocked] : undefined;
  const kinds = outcome.newBadges.map((id) => id.split('.')[1] as BadgeKind);
  return (
    <div className="screen-center" data-testid="result">
      <div className="card result-card">
        {result.stars === 3 && !reduce && <Confetti />}
        <SpeakButton text={`${newThing}. ${ko.result.nextGoal}: ${goal}`} className="result-speak" />
        <h2 className="sr-only">{ko.result.title}</h2>
        <div
          className="result-stars"
          data-testid="result-stars"
          data-stars={result.stars}
          role="img"
          aria-label={fmt(ko.a11y.stars, { n: result.stars })}
        >
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              aria-hidden="true"
              className={i < result.stars ? 'star-on' : 'star-off'}
              initial={reduce ? false : { scale: 0, rotate: -40 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 12, delay: delay(i) }}
            >
              {i < result.stars ? '★' : '☆'}
            </motion.span>
          ))}
        </div>
        <motion.p
          className="result-new"
          data-testid="new-thing"
          initial={reduce ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: delay(3) }}
        >
          {newThing}
        </motion.p>
        {/* everything won in this round: one picture and a word or two each (D102) */}
        <div className="prizes">
          {outcome.newDex.map((id) => {
            const e = DEX.find((d) => d.id === id);
            return e ? <EggHatch key={id} entry={e} delay={delay(3)} still={reduce} /> : null;
          })}
          {egg && outcome.newDex.length === 0 && (
            <Prize
              id="egg"
              tone="mint"
              at={at(0)}
              icon={<EggIcon cracks={egg.cracks} />}
              label={fmt(ko.dex.eggShort, { n: egg.left })}
            />
          )}
          {opened && (
            <Prize
              id="map-mission"
              tone="sun"
              at={at(1)}
              icon={opened.icon}
              label={fmt(ko.result.newMap, { name: opened.name })}
            />
          )}
          {outcome.newFestival && (
            <Prize id="new-festival" tone="pink" at={at(1)} icon="🎆" label={ko.festival.opens} />
          )}
          {outcome.newToy && (
            <Prize id="new-toy" tone="sun" at={at(1)} icon="🧸" label={ko.toys[outcome.newToy]} />
          )}
          {grew[0] && (
            <Prize
              id="new-growth"
              n={grew.length}
              tone="leaf"
              at={at(2)}
              icon={<GrowthIcon stage={grew[0].stage} />}
              label={grew.length === 1 ? (ko.tree.grewShort[grew[0].stage] ?? '') : ko.tree.grewMany}
            />
          )}
          {kinds[0] && (
            <Prize
              id="new-badges"
              n={kinds.length}
              tone="sun"
              at={at(3)}
              icon={kinds.map((k) => ko.badges.icons[k]).join('')}
              label={ko.badges.fresh}
            />
          )}
          {rings[0] && (
            <Prize
              id="new-keyrings"
              n={rings.length}
              tone="peach"
              at={at(3)}
              icon={<KeyringIcon ring={rings[0]} />}
              label={rings.length > 1 ? `${ko.bag.fresh} ×${rings.length}` : ko.bag.fresh}
            />
          )}
          {outcome.beatLastWeek !== undefined && (
            <Prize id="beat-last-week" tone="sky" at={at(4)} icon="🌟" label={ko.tree.beat} />
          )}
          {outcome.stamped && <Prize id="stamped" tone="sky" at={at(4)} icon="🧭" label={ko.daily.stamped} />}
          {best >= 3 && (
            <Prize
              id="best-streak"
              tone="peach"
              at={at(4)}
              icon="🔥"
              label={fmt(ko.result.best, { n: best })}
            />
          )}
          {gift && (
            <Prize
              id="new-gift"
              tone="pink"
              at={at(5)}
              icon="🎁"
              label={fmt(ko.tomorrow.pill, { name: mapName(gift) })}
            />
          )}
        </div>
        <p className="result-goal" data-testid="next-goal">
          🎯 {ko.result.nextGoal}: <b>{goal}</b>
        </p>
        <div className="result-foot">
          <span className="result-got">
            <GemIcon /> +<CountUp to={outcome.coins} delay={delay(3)} still={reduce} />
            <span className="sr-only">{ko.result.gems}</span>
            <span aria-hidden="true">🏆</span> +{outcome.trophies}
            <span className="sr-only">{ko.hub.trophies}</span>
            {outcome.newOrbs > 0 && (
              <span data-testid="new-orbs">
                <span aria-hidden="true">🔮</span> +{outcome.newOrbs}
                <span className="sr-only">{ko.festival.orb}</span>
              </span>
            )}
          </span>
          <Button onClick={() => store.getState().go('hub')} data-testid="to-hub">
            {ko.result.home}
          </Button>
          <Button tone="primary" big autoFocus data-testid="again" onClick={() => store.getState().restart()}>
            {ko.result.again}
          </Button>
        </div>
      </div>
    </div>
  );
}

/** One won thing: a big picture over a word or two; it pops in at `at` seconds (null: it is simply there). */
function Prize({
  id,
  icon,
  label,
  tone,
  at,
  n,
}: {
  id: string;
  icon: ReactNode;
  label: string;
  tone: 'mint' | 'sun' | 'leaf' | 'peach' | 'sky' | 'pink';
  at: number | null;
  n?: number;
}) {
  return (
    <motion.p
      className={`prize prize-${tone}`}
      data-testid={id}
      data-n={n}
      initial={at === null ? false : { scale: 0 }}
      animate={{ scale: 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 14, delay: at ?? 0 }}
    >
      <span className="prize-icon" aria-hidden="true">
        {icon}
      </span>
      {label}
    </motion.p>
  );
}
