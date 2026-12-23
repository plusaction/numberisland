/** Hub overlay (SPEC §10): info card, stage arrows, next-reward bar, coins/trophies, random adventure. */

import { type ButtonHTMLAttributes, lazy, type Ref, Suspense, useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { useWorld } from '../../app/WorldHost';
import type { GameStore } from '../../application/stores/game';
import { BALANCE } from '../../domain/balance';
import { eggOf } from '../../domain/dex/dex';
import { festivalDue, holdFestival, seasonWorn } from '../../domain/festival';
import { growthSkills, growthStage } from '../../domain/growth';
import { boatRoutes, islandOpen, islandProgress } from '../../domain/islands';
import {
  DECOR,
  DECOR_PER_ISLAND,
  dailyCourse,
  dailyDone,
  dayKey,
  decorOpen,
  feedFriend,
  friendStage,
  snacksLeft,
} from '../../domain/meta';
import type { MapGift, Profile } from '../../domain/profile';
import type { Ceremony as Moment } from '../../domain/progression/ceremony';
import { rankFor } from '../../domain/progression/progression';
import { dayDone, restDue } from '../../domain/rest';
import {
  ISLAND_STAGES,
  type IslandId,
  islandOf,
  PLAYABLE,
  STAGE_GROUP,
  STAGE_IDS,
  type StageId,
} from '../../domain/stage/types';
import { giftDue, giftStands, openGift } from '../../domain/tomorrow';
import { fmt, ko } from '../../i18n/ko';
import { audio } from '../../infra/audio/audio';
import { retryImport } from '../../infra/platform/chunk';
import type { Store } from '../../infra/storage/store';
import { createIsland, type IslandController, type IslandMeta } from '../../scenes/island/island';
import { Button } from '../components/Button';
import { GemIcon } from '../components/GemIcon';
import { SpeakButton } from '../components/SpeakButton';
import { Stars } from '../components/Stars';
import { EggIcon } from '../dex/EggIcon';
import type { TreasureId } from '../hud/TreasureSheet';
import { Icon } from '../icons/Icon';
import { mapName } from '../mapName';

/** The monster dex is fetched when its key is first pressed — not in the first bundle. */
const DexSheet = lazy(() =>
  retryImport(() => import('../dex/DexSheet')).then((m) => ({ default: m.DexSheet })),
);

/** So is the bag with its keyrings (V3 3.2). */
const BagSheet = lazy(() =>
  retryImport(() => import('../bag/BagSheet')).then((m) => ({ default: m.BagSheet })),
);

/** And the number tree with last week's me (V3 3.3). */
const TreeSheet = lazy(() =>
  retryImport(() => import('../growth/TreeSheet')).then((m) => ({ default: m.TreeSheet })),
);

/** Everything collected, behind one key (D102). */
const TreasureSheet = lazy(() =>
  retryImport(() => import('../hud/TreasureSheet')).then((m) => ({ default: m.TreasureSheet })),
);

/** The number festival's orbs and outfits (V3 3.5). */
const FestivalSheet = lazy(() =>
  retryImport(() => import('../festival/FestivalSheet')).then((m) => ({ default: m.FestivalSheet })),
);

/** The friend grows up (V3 4.1). */
const Ceremony = lazy(() =>
  retryImport(() => import('../ceremony/Ceremony')).then((m) => ({ default: m.Ceremony })),
);

/** The settings and the boat crossing: not on the first screen either, but warmed up once the island is up. */
const loadSettings = () => retryImport(() => import('../components/SettingsSheet'));
const loadTrip = () => retryImport(() => import('../hud/BoatTrip'));
const SettingsSheet = lazy(() => loadSettings().then((m) => ({ default: m.SettingsSheet })));
const BoatTrip = lazy(() => loadTrip().then((m) => ({ default: m.BoatTrip })));

/** When play (or the last rest reminder) started in this visit — the reminder is per sitting, not saved. */
let restSince = performance.now();
/** The day the daily-play reminder was last shown (once a day, per visit). */
let dayShown = '';

/** What the island shows of the profile: star pennants, open decorations, how big the friend is. */
function islandMeta(p: Profile, island: IslandId): IslandMeta {
  const stars: IslandMeta['stars'] = {};
  for (const s of STAGE_IDS) stars[s] = p.stageStats[s].stars;
  return {
    stars,
    decor: decorOpen(p.economy.coins),
    friendStage: friendStage(p.friendFed),
    season: seasonWorn(p, island),
  };
}

/** Portals in the order the ◀ ▶ keys walk them, per island (anticlockwise round the island). */
const ORDERS: Record<IslandId, StageId[]> = {
  1: ['bomb', 'zombie', 'fishing', 'slime', 'escape', 'pizza', 'cardbattle', 'race'],
  2: ['frog', 'scale', 'fruit', 'bubble', 'train', 'bee', 'castle', 'rocket'],
  3: ['elevator', 'coins', 'kangaroo', 'parcel'],
};

/** The best thing hanging on the tree and how many of them: "열매 2", else "꽃 3", else "잎 1", else "새싹". */
function treeLine(growth: string): string {
  const best = Math.max(0, ...[...growth].map(Number));
  const n = [...growth].filter((c) => Number(c) === best).length;
  const name = ko.tree.stages[best] ?? '';
  return best > 0 ? `${name} ${n}` : name;
}

export function HubScreen({
  store,
  db,
  reducedMotion,
  quiet = false,
}: {
  store: GameStore;
  /** Device storage, for the save-file buttons in the settings sheet. */
  db?: Store;
  reducedMotion: boolean;
  /** Keep the 3D island alive but hide the hub's own UI and ignore input (the intro card is on top). */
  quiet?: boolean;
}) {
  const api = useWorld();
  const profile = useStore(store, (s) => s.profile);
  const selected = useStore(store, (s) => s.selected);
  const easier = useStore(
    store,
    (s) => s.lowRuns >= BALANCE.adapt.easierAfterRounds && (s.profile?.settings.numberStep ?? 1) > 1,
  );
  const island = islandOf(selected);
  const ORDER = ORDERS[island];
  /** The boat is crossing to this island (the crossing picture is on screen). */
  const [trip, setTrip] = useState<IslandId | null>(null);
  const tripRef = useRef(false);
  tripRef.current = trip !== null;
  const islandRef = useRef<IslandController | null>(null);
  /** One digit (0–3) per branch of the number tree. */
  const growth = profile
    ? growthSkills(profile.settings.term, profile.grown)
        .map((s) => growthStage(profile.grown[s]))
        .join('')
    : '';

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [dexShown, setDexShown] = useState(false);
  const [bagShown, setBagShown] = useState(false);
  const [treeShown, setTreeShown] = useState(false);
  const [festShown, setFestShown] = useState(false);
  const [grown, setGrown] = useState<Extract<Moment, { kind: 'evolve' }> | null>(null);
  /** "나중에" on the festival card: it asks again on the next visit to the island. */
  const [festLater, setFestLater] = useState(false);
  /** The treasure sheet: closed, just opened, or opened again when the child leaves one of its sheets. */
  const [treasure, setTreasure] = useState<false | 'new' | TreasureId>(false);
  const treasureKey = useRef<HTMLButtonElement | null>(null);
  /** The tree on the island opens its sheet directly: closing that one goes back to the island. */
  const treeFromIsland = useRef(false);
  /** Two islands to sail to: ask which one. */
  const [whereTo, setWhereTo] = useState(false);
  const boatKey = useRef<HTMLButtonElement | null>(null);
  const stay = () => {
    setWhereTo(false);
    boatKey.current?.focus();
  };
  // while the settings sheet is open the island ignores keys and taps
  const gearRef = useRef<HTMLButtonElement | null>(null);
  // back on the island after a while of play: suggest resting the eyes (never blocks, nothing counts down)
  const [rest, setRest] = useState<false | 'eyes' | 'day'>(() => {
    const p = store.getState().profile;
    const now = new Date().toISOString();
    if (p && dayShown !== now.slice(0, 10) && dayDone(p.dailyPlayMs, p.settings.dailyLimitMinutes, now)) {
      dayShown = now.slice(0, 10);
      return 'day';
    }
    return restDue(performance.now(), restSince, p?.settings.restMinutes ?? 0) ? 'eyes' : false;
  });
  const sheetRef = useRef(false);
  sheetRef.current =
    settingsOpen ||
    dexShown ||
    bagShown ||
    treeShown ||
    festShown ||
    grown !== null ||
    treasure !== false ||
    whereTo ||
    quiet ||
    trip !== null;
  /** A short cheer line over the island (fed, grew, new decoration). */
  const [note, setNote] = useState<{ key: number; text: string } | null>(null);
  const noteTimer = useRef(0);
  const say = (text: string) => {
    window.clearTimeout(noteTimer.current);
    setNote({ key: performance.now(), text });
    noteTimer.current = window.setTimeout(() => setNote(null), 2600);
  };
  useEffect(() => () => window.clearTimeout(noteTimer.current), []);
  const feed = () => {
    const p = store.getState().profile;
    if (!p || sheetRef.current) return;
    if (snacksLeft(p) <= 0) {
      say(ko.friend.empty);
      return;
    }
    const fed = feedFriend(p);
    store.getState().setProfile(fed);
    islandRef.current?.feed();
    audio.play('star', { pitch: 1.2 });
    const stage = friendStage(fed.friendFed);
    if (stage > friendStage(p.friendFed) && stage !== 0) setGrown({ kind: 'evolve', stage });
    else say(ko.friend.yum);
  };
  const feedRef = useRef(feed);
  feedRef.current = feed;
  /** The boat: sail to the other island when it is open, else say how it opens (no pressure, no timer). */
  const boat = (pick?: IslandId) => {
    const p = store.getState().profile;
    if (!p || (sheetRef.current && !pick)) return;
    const here = islandOf(store.getState().selected);
    const ways = boatRoutes(p, here);
    // the 3D boat and the boat key do the same: straight away with one route, else ask where to
    if (!pick && ways.length > 1) {
      audio.play('ui.tap');
      setWhereTo(true);
      return;
    }
    const to: IslandId = pick ?? ways[0]?.to ?? (here === 1 ? 2 : 1);
    if (!islandOpen(p, to)) {
      const prog = islandProgress(p, to);
      say(
        `${ko.islands.locked} · ${fmt(ko.islands.left, { names: prog.left.map((s) => ko.stages[s].name).join(', ') })}`,
      );
      audio.play('ui.tap');
      return;
    }
    audio.play('ui.tap');
    setTrip(to);
  };
  const boatRef = useRef(boat);
  boatRef.current = boat;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the scene is rebuilt when the island changes
  useEffect(() => {
    if (!api) return;
    const island = createIsland(api.world, {
      selected: store.getState().selected,
      growth: [...growth].map(Number),
      reducedMotion,
      onSelect: (s) => {
        if (!sheetRef.current) store.getState().select(s);
      },
      onEnter: (s) => {
        if (sheetRef.current) return;
        store.getState().select(s);
        store.getState().go('intro');
      },
      onFriend: () => feedRef.current(),
      onBoat: () => boatRef.current(),
      onTree: () => {
        if (sheetRef.current) return;
        audio.play('ui.tap');
        treeFromIsland.current = true;
        setTreeShown(true);
      },
      island: islandOf(store.getState().selected),
    });
    islandRef.current = island;
    const now = store.getState().profile;
    if (now) island.setMeta(islandMeta(now, islandOf(store.getState().selected)));
    api.setController(island);
    api.world.camera.fov = 40;
    api.world.camera.updateProjectionMatrix();
    return () => {
      api.setController(null);
      islandRef.current = null;
    };
    // the tree's growth is read once at mount; later changes only re-hang the tree (setGrowth below)
  }, [api, store, reducedMotion, island]);

  useEffect(() => islandRef.current?.setGrowth([...growth].map(Number)), [growth]);
  useEffect(() => {
    if (!api) return;
    return api.input.onAction((a) => {
      const st = store.getState();
      if (st.screen !== 'hub' || sheetRef.current) return;
      const order = ORDERS[islandOf(st.selected)];
      const i = order.indexOf(st.selected);
      // the order runs anticlockwise round the island, which is right-to-left on screen: ◀ / ← takes the next one
      if (a === 'left') st.select(order[(i + 1) % order.length] as StageId);
      if (a === 'right') st.select(order[(i - 1 + order.length) % order.length] as StageId);
    });
  }, [api, store]);
  useEffect(() => islandRef.current?.select(selected), [selected]);
  // the island has its own tune (stages and the result screen switch to theirs)
  useEffect(() => {
    audio.playBgm('island', store.getState().profile?.id ?? 0);
  }, [store]);
  useEffect(() => {
    if (profile) islandRef.current?.setMeta(islandMeta(profile, island));
  }, [profile, island]);
  // a decoration opened since the last visit: say so once, then remember it was seen
  const opened = profile ? decorOpen(profile.economy.coins) : 0;
  const seen = profile?.decorSeen ?? 0;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `say` is stable enough; only the counts matter
  useEffect(() => {
    if (quiet || opened <= seen) return;
    const p = store.getState().profile;
    const id = DECOR[opened - 1];
    if (!p || !id) return;
    // a rainbow-island decoration opened while on the first island: say where it went
    const there = opened > DECOR_PER_ISLAND && island === 1;
    say(fmt(there ? ko.decor.freshThere : ko.decor.fresh, { name: ko.decor.names[id] }));
    audio.play('star');
    store.getState().setProfile({ ...p, decorSeen: opened });
  }, [opened, seen, quiet, store, island]);

  /** Yesterday's promise (V3 3.4): the map opens on the first visit of any later day; the card only tells it. */
  const [present, setPresent] = useState<MapGift | null>(null);
  useEffect(() => {
    if (quiet) return;
    const look = () => {
      // leaving the page fires this too: the present waits until the child can see it
      if (document.hidden) return;
      const p = store.getState().profile;
      const day = dayKey(new Date().toISOString(), new Date().getTimezoneOffset());
      const due = p && giftDue(p, day);
      if (!due) return;
      store.getState().setProfile(openGift(p, day));
      setPresent(due);
      audio.play('levelup');
    };
    look();
    // left open overnight: look again when the child comes back to the page
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, [quiet, store]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadSettings();
      void loadTrip();
    }, 1500);
    return () => window.clearTimeout(t);
  }, []);

  if (!profile) return null;
  if (quiet) return null;
  // e2e hook: prove the error boundary catches a screen crash
  if ((globalThis as { __crashUi?: boolean }).__crashUi) throw new Error('test crash');
  const stat = profile.stageStats[selected];
  const playable = PLAYABLE.includes(selected);
  const rank = rankFor(profile.trophies.total);
  const step = (d: 1 | -1) => {
    const i = ORDER.indexOf(selected);
    // ▶ picks the portal on the right of the screen (ORDER goes right-to-left as seen from outside)
    store.getState().select(ORDER[(i - d + ORDER.length) % ORDER.length] as StageId);
  };
  const name = ko.stages[selected].name;
  const tz = new Date().getTimezoneOffset();
  const today = dayKey(new Date().toISOString(), tz);
  // the daily adventure walks the first island (always open), so it never asks for a locked boat
  const course = dailyCourse(
    today,
    PLAYABLE.filter((s) => islandOf(s) === 1),
  );
  const courseDone = dailyDone(course, profile, today, tz);
  const courseNext = course.find((_, i) => !courseDone[i]);
  const snacks = snacksLeft(profile);
  const doneCount = courseDone.filter(Boolean).length;
  const routes = boatRoutes(profile, island);
  const route = routes[0];
  const sail = islandProgress(profile, route?.to ?? island);
  const egg = eggOf(stat.plays);
  const gift = profile.gift && giftStands(profile) ? mapName(profile.gift) : '';
  // one card at a time: rest first, then the easier offer, the boats, and last the present
  const calm = !rest && !easier && !trip && !whereTo;
  const boat3 = calm && island === 2 && !profile.island3Seen && islandOpen(profile, 3);
  const boat2 = calm && island === 1 && !profile.island2Seen && islandOpen(profile, 2);
  const fest = calm && !boat2 && !boat3 && !festLater ? festivalDue(profile, island) : null;
  const openFestival = () => {
    const p = store.getState().profile;
    if (!p) return;
    store.getState().setProfile(holdFestival(p, island));
    islandRef.current?.festival();
    audio.play('levelup');
    for (const delay of reducedMotion ? [0.3] : [0.3, 1.1, 1.9, 2.7, 3.5, 4.3])
      audio.play('firework', { delay });
  };

  return (
    <div className="hub-overlay" data-testid="hub" data-calm={reducedMotion || undefined}>
      <header className="hub-top">
        <div className="pill res-pill" data-testid="coins">
          <span className="res-icon res-gem">
            <GemIcon />
          </span>
          <span className="res-num">{profile.economy.coins}</span>
          <span className="sr-only">{ko.hub.coins}</span>
        </div>
        <div className="pill res-pill" data-testid="trophies">
          <span className="res-icon res-cup" aria-hidden="true">
            <Icon e="🏆" />
          </span>
          <span className="res-num">{profile.trophies.total}</span>
          <span className="sr-only">{ko.hub.trophies}</span>
          <span className="res-rank">{ko.ranks[rank]}</span>
        </div>
        {store.getState().storageWarning && <div className="pill text-base">{ko.hub.storageWarning}</div>}
        <button
          type="button"
          className="pill hub-gear"
          aria-label={ko.settings.open}
          ref={gearRef}
          data-testid="open-settings"
          onClick={() => setSettingsOpen(true)}
        >
          <Icon e="⚙" />
        </button>
      </header>
      <aside className="hub-dock">
        <DockKey
          icon={route && !route.open ? '🔒' : '⛵'}
          label={routes.length > 1 || !route ? ko.islands.other : (ko.islands.names[route.to - 1] ?? '')}
          says={route && !route.open ? fmt(ko.daily.progress, { n: sail.done, all: sail.need }) : ''}
          data-testid="boat"
          ref={boatKey}
          data-to={route?.to}
          data-open={route?.open}
          data-done={sail.done}
          onClick={() => boat()}
        />
        <DockKey
          icon="🧭"
          label={ko.daily.title}
          says={courseNext ? fmt(ko.daily.progress, { n: doneCount, all: course.length }) : '✓'}
          data-testid="daily"
          data-done={doneCount}
          onClick={() => {
            if (!courseNext) {
              say(ko.daily.done);
              return;
            }
            if (islandOf(courseNext) !== island) store.getState().sail(islandOf(courseNext));
            store.getState().select(courseNext);
          }}
        />
        <DockKey
          icon="🎁"
          label={ko.treasure.title}
          data-testid="open-treasure"
          ref={treasureKey}
          onClick={() => {
            if (sheetRef.current) return;
            setTreasure('new');
          }}
        />
        {/* only while there is something to give */}
        {snacks > 0 && (
          <DockKey
            icon="🍪"
            label={ko.friend.feed}
            says={String(snacks)}
            data-testid="feed"
            data-snacks={snacks}
            data-fed={profile.friendFed}
            onClick={feed}
          />
        )}
      </aside>
      {note && (
        <p key={note.key} className="hub-note" role="status" data-testid="hub-note">
          {note.text}
        </p>
      )}
      {!rest && easier && (
        // V2 R2: a few hard rounds in a row → a friendly offer, never a forced drop
        <div className="rest-card card" role="status" data-testid="step-down">
          <p className="stage-name">{ko.easier.title}</p>
          <p className="mt-1 text-xl">
            {fmt(ko.easier.body, { a: profile.settings.numberStep, b: profile.settings.numberStep - 1 })}
          </p>
          <div className="mt-3 flex justify-center gap-3">
            <Button
              tone="primary"
              data-testid="step-down-yes"
              onClick={() => store.getState().answerEasier(true)}
            >
              {ko.easier.yes}
            </Button>
            <Button data-testid="step-down-no" onClick={() => store.getState().answerEasier(false)}>
              {ko.easier.no}
            </Button>
          </div>
        </div>
      )}
      {rest && (
        <div className="rest-card card" role="status" data-testid="rest" data-kind={rest}>
          <p className="stage-name">{rest === 'day' ? ko.rest.dayTitle : ko.rest.title}</p>
          <p className="mt-1 text-xl">{rest === 'day' ? ko.rest.dayBody : ko.rest.body}</p>
          {rest === 'day' && gift && (
            <p className="mt-1 text-xl font-bold" data-testid="rest-tomorrow">
              <Icon e="🎁" /> {fmt(ko.tomorrow.promise, { name: gift })}
            </p>
          )}
          <Button
            tone="primary"
            className="mt-3"
            data-testid="rest-ok"
            onClick={() => {
              restSince = performance.now();
              setRest(false);
            }}
          >
            {rest === 'day' ? ko.rest.dayOk : ko.rest.ok}
          </Button>
        </div>
      )}
      {boat3 && (
        <div className="rest-card card" role="status" data-testid="boat-ready-3">
          <p className="stage-name">
            <Icon e="⛵" /> {ko.islands.ready}
          </p>
          <p className="mt-1 text-xl">{ko.islands.readyBody3}</p>
          <div className="mt-3 flex justify-center gap-3">
            <Button
              tone="primary"
              data-testid="boat-go-3"
              onClick={() => {
                store.getState().setProfile({ ...profile, island3Seen: true });
                setTrip(3);
              }}
            >
              {ko.islands.go}
            </Button>
            <Button onClick={() => store.getState().setProfile({ ...profile, island3Seen: true })}>
              {ko.islands.later}
            </Button>
          </div>
        </div>
      )}
      {boat2 && (
        <div className="rest-card card" role="status" data-testid="boat-ready">
          <p className="stage-name">
            <Icon e="⛵" /> {ko.islands.ready}
          </p>
          <p className="mt-1 text-xl">{ko.islands.readyBody}</p>
          <div className="mt-3 flex justify-center gap-3">
            <Button
              tone="primary"
              data-testid="boat-go"
              onClick={() => {
                store.getState().setProfile({ ...profile, island2Seen: true });
                setTrip(2);
              }}
            >
              {ko.islands.go}
            </Button>
            <Button onClick={() => store.getState().setProfile({ ...profile, island2Seen: true })}>
              {ko.islands.later}
            </Button>
          </div>
        </div>
      )}
      {fest && (
        <div className="rest-card card" role="status" data-testid="festival-ready">
          <p className="stage-name">
            <Icon e="🎆" /> {ko.festival.names[fest]}
          </p>
          <p className="mt-1 text-xl">{ko.festival.ready}</p>
          <div className="mt-3 flex justify-center gap-3">
            <Button tone="primary" data-testid="festival-start" onClick={openFestival}>
              {ko.festival.start}
            </Button>
            <Button onClick={() => setFestLater(true)}>{ko.islands.later}</Button>
          </div>
        </div>
      )}
      {present && calm && !boat2 && !boat3 && !fest && (
        <div className="rest-card card" role="status" data-testid="gift-open">
          <p className="stage-name">
            <Icon e="🎁" /> {ko.tomorrow.title}
          </p>
          <p className="mt-1 text-xl">
            {fmt(ko.tomorrow.body, { stage: ko.stages[present.stage].name, name: mapName(present) })}
          </p>
          <div className="mt-3 flex justify-center gap-3">
            <Button
              tone="primary"
              data-testid="gift-go"
              onClick={() => {
                const to = islandOf(present.stage);
                if (to !== island) store.getState().sail(to);
                store.getState().select(present.stage);
                store.getState().pickMap(present.stage, present.map);
                setPresent(null);
              }}
            >
              {ko.tomorrow.go}
            </Button>
            <Button data-testid="gift-later" onClick={() => setPresent(null)}>
              {ko.tomorrow.later}
            </Button>
          </div>
        </div>
      )}
      {trip && (
        <Suspense fallback={null}>
          <BoatTrip
            to={trip}
            reducedMotion={reducedMotion}
            onDone={() => {
              store.getState().sail(trip);
              setTrip(null);
              say(fmt(ko.islands.arrived, { name: ko.islands.names[trip - 1] ?? '' }));
            }}
          />
        </Suspense>
      )}
      {whereTo && !trip && (
        <div
          className="rest-card card"
          role="dialog"
          aria-label={ko.islands.where}
          data-testid="where-to"
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return;
            e.stopPropagation();
            stay();
          }}
        >
          <p className="stage-name">
            <Icon e="⛵" /> {ko.islands.where}
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-3">
            {routes.map((r, i) => (
              <Button
                key={r.to}
                autoFocus={i === 0}
                tone={r.open ? 'primary' : 'secondary'}
                data-testid={`sail-${r.to}`}
                onClick={() => {
                  setWhereTo(false);
                  boat(r.to);
                }}
              >
                <Icon e={r.open ? (ko.islands.icons[r.to - 1] ?? '⛵') : '🔒'} /> {ko.islands.names[r.to - 1]}
              </Button>
            ))}
            <Button onClick={stay}>{ko.dex.close}</Button>
          </div>
        </div>
      )}
      {treasure && (
        <Suspense fallback={null}>
          <TreasureSheet
            store={store}
            treeSays={treeLine(growth)}
            growth={growth}
            from={treasure === 'new' ? null : treasure}
            onPick={(id) => {
              audio.play('ui.tap');
              setTreasure(false);
              if (id === 'dex') setDexShown(true);
              else if (id === 'bag') setBagShown(true);
              else if (id === 'festival') setFestShown(true);
              else setTreeShown(true);
            }}
            onClose={() => {
              setTreasure(false);
              treasureKey.current?.focus();
            }}
          />
        </Suspense>
      )}
      {grown && (
        <Suspense fallback={null}>
          <Ceremony
            moment={grown}
            still={reducedMotion}
            onDone={() => {
              setGrown(null);
              say(ko.friend.grew);
            }}
          />
        </Suspense>
      )}
      {festShown && (
        <Suspense fallback={null}>
          <FestivalSheet
            store={store}
            onClose={() => {
              setFestShown(false);
              setTreasure('festival');
            }}
            onHold={() => {
              setFestShown(false);
              openFestival();
            }}
          />
        </Suspense>
      )}
      {dexShown && (
        <Suspense fallback={null}>
          <DexSheet
            store={store}
            onClose={() => {
              setDexShown(false);
              setTreasure('dex');
            }}
            onPlay={() => setDexShown(false)}
          />
        </Suspense>
      )}
      {bagShown && (
        <Suspense fallback={null}>
          <BagSheet
            store={store}
            onClose={() => {
              setBagShown(false);
              setTreasure('bag');
            }}
          />
        </Suspense>
      )}
      {treeShown && (
        <Suspense fallback={null}>
          <TreeSheet
            store={store}
            onClose={() => {
              setTreeShown(false);
              if (!treeFromIsland.current) setTreasure('tree');
              treeFromIsland.current = false;
            }}
          />
        </Suspense>
      )}
      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsSheet
            store={store}
            {...(db ? { db } : {})}
            onClose={() => {
              setSettingsOpen(false);
              // focus goes back to the key that opened the sheet
              gearRef.current?.focus();
            }}
          />
        </Suspense>
      )}

      <section className="hub-card card" aria-live="polite" data-testid="info-card" data-stage={selected}>
        <div className="card-head flex items-start justify-between gap-3" data-group={STAGE_GROUP[selected]}>
          <div>
            <h2 className="stage-name">{name}</h2>
          </div>
          <SpeakButton text={name} />
        </div>
        <div className="card-stars">
          <Stars n={stat.stars} />
          {egg && (
            <span className="egg-line" data-testid="egg" data-left={egg.left}>
              <EggIcon cracks={egg.cracks} />
              {fmt(ko.dex.eggShort, { n: egg.left })}
            </span>
          )}
        </div>
        {playable ? (
          <Button
            tone="primary"
            big
            autoFocus
            className="card-start"
            data-testid="start"
            onClick={() => store.getState().go('intro')}
          >
            {ko.hub.start}
          </Button>
        ) : (
          <p className="mt-4 text-2xl font-bold" data-testid="soon">
            {ko.hub.soon}
          </p>
        )}
      </section>

      <div className="hub-arrows">
        <Button aria-label={ko.hub.prev} onClick={() => step(-1)}>
          ◀
        </Button>
        <Button aria-label={ko.hub.next} onClick={() => step(1)}>
          ▶
        </Button>
      </div>
      <nav className="sr-only" aria-label={ko.hub.regions}>
        {ISLAND_STAGES[island].map((s) => (
          <button key={s} type="button" onClick={() => store.getState().select(s)}>
            {ko.stages[s].name}
          </button>
        ))}
      </nav>
    </div>
  );
}

/** One big key at the island's left edge: a picture, a word or two, and a small count when there is one. */
function DockKey({
  icon,
  label,
  says = '',
  ...rest
}: {
  icon: string;
  label: string;
  says?: string;
  ref?: Ref<HTMLButtonElement>;
} & ButtonHTMLAttributes<HTMLButtonElement> &
  Record<`data-${string}`, unknown>) {
  return (
    <button type="button" className="dock-key" {...rest}>
      <span className="dock-icon" aria-hidden="true">
        <Icon e={icon} />
      </span>
      <span className="dock-label">{label}</span>
      {says && <span className="dock-says">{says}</span>}
    </button>
  );
}
