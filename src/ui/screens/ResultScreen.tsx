/** Result screen — fixed order (SPEC §12.2): ① stars one by one ② "새로 해낸 것" ③ next goal. */

import { motion } from 'motion/react';
import { type ReactNode, type Ref, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { useWorld } from '../../app/WorldHost';
import type { GameStore } from '../../application/stores/game';
import type { BadgeKind } from '../../domain/badges';
import { bestStreak } from '../../domain/combo';
import { DEX, eggOf } from '../../domain/dex/dex';
import { anotherWay } from '../../domain/edu/another-way';
import { favorJustReady, favorNow } from '../../domain/favors';
import { KEYRINGS } from '../../domain/keyrings';
import { islandOf } from '../../domain/stage/types';
import { fmt, ko } from '../../i18n/ko';
import { audio } from '../../infra/audio/audio';
import { landReady, loadLand } from '../../scenes/island/lands';
import { createPodium, type FreeArea, type Podium } from '../../scenes/result/podium';
import { achievementText } from '../achievementText';
import { KeyringIcon } from '../bag/KeyringIcon';
import { Ceremony } from '../ceremony/Ceremony';
import { Button } from '../components/Button';
import { GemIcon } from '../components/GemIcon';
import { SpeakButton } from '../components/SpeakButton';
import { DexPortrait } from '../dex/DexPortrait';
import { EggHatch } from '../dex/EggHatch';
import { EggIcon } from '../dex/EggIcon';
import { goalText } from '../goalText';
import { GrowthIcon } from '../growth/GrowthIcon';
import { Icon } from '../icons/Icon';
import { mapName } from '../mapName';
import { layPrizes, type PraiseId, type PrizeId } from '../result/prizes';
import { WayStrip } from '../result/WayStrip';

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

interface ResultProps {
  store: GameStore;
  /** The child's own setting, else the system's. */
  reducedMotion: boolean;
}

/** The round's big moment first, if it had one (V3 4.1), then the card beside its 3D podium (V3 4.3). */
export function ResultScreen(props: ResultProps) {
  const [moment, setMoment] = useState(() => props.store.getState().lastOutcome?.ceremony ?? null);
  const api = useWorld();
  const podium = useRef<Podium | null>(null);
  const card = useRef<HTMLDivElement | null>(null);
  const { store, reducedMotion } = props;
  // built while the big moment plays, so it is ready when the card comes up
  useEffect(() => {
    const r = store.getState().lastResult;
    if (!api || !r) return;
    let gone = false;
    const build = () => {
      const p = createPodium(api.world, { stage: r.stage, stars: r.stars, still: reducedMotion });
      podium.current = p;
      api.setController(p);
      if (card.current) {
        p.setFree(freeBeside(card.current));
        p.play();
      }
    };
    // the game's island is already here, unless the screen was opened straight away
    const home = islandOf(r.stage);
    if (landReady(home)) build();
    else
      void loadLand(home).then(() => {
        if (!gone) build();
      });
    return () => {
      gone = true;
      api.setController(null);
      podium.current = null;
    };
  }, [api, store, reducedMotion]);
  // the podium takes the room the card leaves, whatever the screen's shape and the card's height
  useLayoutEffect(() => {
    const el = card.current;
    if (moment || !el) return;
    const settle = () => podium.current?.setFree(freeBeside(el));
    settle();
    podium.current?.play();
    const seen = new ResizeObserver(settle);
    seen.observe(el);
    window.addEventListener('resize', settle);
    return () => {
      seen.disconnect();
      window.removeEventListener('resize', settle);
    };
  }, [moment]);
  return moment ? (
    <Ceremony moment={moment} still={reducedMotion} onDone={() => setMoment(null)} />
  ) : (
    <ResultCard {...props} cardRef={card} />
  );
}

/** The free part of the screen beside the card (a wide screen) or above it (a tall one), as fractions. */
function freeBeside(card: HTMLElement): FreeArea {
  const r = card.getBoundingClientRect();
  const w = window.innerWidth;
  const h = window.innerHeight;
  return w > h ? { x0: 0, y0: 0.03, x1: r.left / w, y1: 0.97 } : { x0: 0, y0: 0.01, x1: 1, y1: r.top / h };
}

function ResultCard({
  store,
  reducedMotion: reduce,
  cardRef,
}: ResultProps & { cardRef: Ref<HTMLDivElement> }) {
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
  const egg = eggOf(outcome.profile, result.stage);
  const gift = outcome.newGift;
  /** The friend whose favour this round finished (v4.0). */
  const favor = favorJustReady(outcome.profile, result.stage)
    ? favorNow(outcome.profile, islandOf(result.stage))?.favor
    : undefined;
  const asker = favor && DEX.find((e) => e.stage === favor.stage && e.k === favor.guest);
  const rings = KEYRINGS.filter((r) => outcome.newKeyrings.includes(r.id));
  const at = (i: number) => (reduce ? null : 1.6 + i * 0.25);
  const opened =
    outcome.mapUnlocked !== undefined ? ko.maps.stages[result.stage][outcome.mapUnlocked] : undefined;
  /** One sum of the round, done another way (v4.0): only to look at. */
  const way = anotherWay(
    result.answers,
    outcome.profile.stageStats[result.stage]?.plays ?? 0,
    outcome.profile.settings.term,
  );
  const kinds = outcome.newBadges.map((id) => id.split('.')[1] as BadgeKind);
  const hatched = DEX.filter((d) => outcome.newDex.includes(d.id));
  /** How the round went well, each with its picture: they stand together as one (D149). */
  const praise: Partial<Record<PraiseId, { e: string; says: string }>> = {
    ...(best >= 3 ? { streak: { e: '🔥', says: fmt(ko.result.best, { n: best }) } } : {}),
    ...(outcome.beatLastWeek !== undefined ? { week: { e: '🌟', says: ko.tree.beat } } : {}),
    ...(outcome.stamped ? { stamp: { e: '🧭', says: ko.daily.stamped } } : {}),
    ...(result.highlights.includes('otherWay')
      ? { otherWay: { e: '🔀', says: ko.result.highlights.otherWay ?? '' } }
      : {}),
  };
  const praised = Object.values(praise);
  const has: Record<PrizeId, boolean> = {
    hatch: hatched.length > 0,
    favor: !!asker,
    map: !!opened,
    festival: !!outcome.newFestival,
    toy: !!outcome.newToy,
    keyrings: rings.length > 0,
    growth: grew.length > 0,
    badges: kinds.length > 0,
    praise: praised.length > 0,
    egg: !!egg && !hatched.length,
    gift: !!gift,
  };
  const {
    big,
    small,
    way: roomForWay,
  } = layPrizes(new Set((Object.keys(has) as PrizeId[]).filter((id) => has[id])));
  const prize = (id: PrizeId, i: number): ReactNode => {
    const p = { id, at: at(i) };
    switch (id) {
      case 'hatch':
        return hatched.map((e) => <EggHatch key={e.id} entry={e} delay={delay(3)} still={reduce} />);
      case 'favor':
        return (
          asker && (
            <Prize
              key={id}
              {...p}
              id="favor-done"
              tone="pink"
              icon={<DexPortrait entry={asker} open size={64} />}
              label={ko.favors.done}
            />
          )
        );
      case 'map':
        return (
          opened && (
            <Prize
              key={id}
              {...p}
              id="map-mission"
              tone="sun"
              icon={opened.icon}
              label={fmt(ko.result.newMap, { name: opened.name })}
            />
          )
        );
      case 'festival':
        return (
          <Prize
            key={id}
            {...p}
            id="new-festival"
            tone="pink"
            icon={<Icon e="🎆" />}
            label={ko.festival.opens}
          />
        );
      case 'toy':
        return (
          outcome.newToy && (
            <Prize
              key={id}
              {...p}
              id="new-toy"
              tone="sun"
              icon={<Icon e="🧸" />}
              label={ko.toys[outcome.newToy]}
            />
          )
        );
      case 'keyrings':
        return (
          rings[0] && (
            <Prize
              key={id}
              {...p}
              id="new-keyrings"
              n={rings.length}
              tone="peach"
              icon={<KeyringIcon ring={rings[0]} />}
              label={rings.length > 1 ? `${ko.bag.fresh} ×${rings.length}` : ko.bag.fresh}
            />
          )
        );
      case 'growth':
        return (
          grew[0] && (
            <Prize
              key={id}
              {...p}
              id="new-growth"
              n={grew.length}
              tone="leaf"
              icon={<GrowthIcon stage={grew[0].stage} />}
              label={grew.length === 1 ? (ko.tree.grewShort[grew[0].stage] ?? '') : ko.tree.grewMany}
            />
          )
        );
      case 'badges':
        return (
          <Prize
            key={id}
            {...p}
            id="new-badges"
            n={kinds.length}
            tone="sun"
            icon={kinds.map((k) => <Icon key={k} e={ko.badges.icons[k]} />)}
            label={ko.badges.fresh}
          />
        );
      case 'praise':
        return (
          <Prize
            key={id}
            {...p}
            n={praised.length}
            tone="peach"
            icon={praised.map((x) => <Icon key={x.e} e={x.e} />)}
            label={praised.length === 1 ? (praised[0]?.says ?? '') : ko.result.praise}
            {...(praised.length > 1 ? { more: praised.map((x) => x.says).join(', ') } : {})}
          />
        );
      case 'egg':
        return (
          egg && (
            <Prize
              key={id}
              {...p}
              tone="mint"
              icon={<EggIcon cracks={egg.cracks} />}
              label={fmt(ko.dex.eggShort, { n: egg.left })}
            />
          )
        );
      case 'gift':
        return (
          gift && (
            <Prize
              key={id}
              {...p}
              id="new-gift"
              tone="pink"
              icon={<Icon e="🎁" />}
              label={fmt(ko.tomorrow.pill, { name: mapName(gift) })}
            />
          )
        );
    }
  };
  return (
    <div className="screen-center result-back" data-testid="result">
      <div className="card result-card" ref={cardRef}>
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
              <Icon e={i < result.stars ? '★' : '☆'} />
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
        {/* what was won: three big pictures at most, whatever else there is small beside them (D149) */}
        {big.length > 0 && (
          <div className="prize-row">
            <div className="prizes">{big.map(prize)}</div>
            {small.length > 0 && (
              <div className="prizes prizes-small">{small.map((id, i) => prize(id, big.length + i))}</div>
            )}
          </div>
        )}
        {way && roomForWay && <WayStrip way={way} />}
        <p className="result-goal" data-testid="next-goal">
          <Icon e="🎯" /> {ko.result.nextGoal}: <b>{goal}</b>
        </p>
        <div className="result-foot">
          <span className="result-got">
            <GemIcon />{' '}
            <span>
              +<CountUp to={outcome.coins} delay={delay(3)} still={reduce} />
            </span>
            <span className="sr-only">{ko.result.gems}</span>
            <Icon e="🏆" /> +{outcome.trophies}
            <span className="sr-only">{ko.hub.trophies}</span>
            {outcome.newOrbs > 0 && (
              <span data-testid="new-orbs">
                <Icon e="🔮" /> +{outcome.newOrbs}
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
  more,
}: {
  id: string;
  icon: ReactNode;
  label: string;
  tone: 'mint' | 'sun' | 'leaf' | 'peach' | 'sky' | 'pink';
  at: number | null;
  n?: number;
  /** Read out only: what the pictures stand for one by one. */
  more?: string;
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
      <span className="prize-label">{label}</span>
      {more && <span className="sr-only">{more}</span>}
    </motion.p>
  );
}
