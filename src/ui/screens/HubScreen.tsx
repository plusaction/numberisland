/** Hub overlay (SPEC §10): info card, stage arrows, next-reward bar, coins/trophies, random adventure. */
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { useWorld } from '../../app/WorldHost';
import type { GameStore } from '../../application/stores/game';
import { stageBadges } from '../../domain/badges';
import { BALANCE } from '../../domain/balance';
import { DEX, dexOpen, eggOf } from '../../domain/dex/dex';
import { growthSkills, growthStage } from '../../domain/growth';
import { boatRoutes, islandOpen, islandProgress } from '../../domain/islands';
import { KEYRINGS, keyringsOpen } from '../../domain/keyrings';
import {
  DECOR,
  DECOR_PER_ISLAND,
  dailyCourse,
  dailyDone,
  dayKey,
  decorOpen,
  feedFriend,
  friendStage,
  nextDecorAt,
  snacksLeft,
} from '../../domain/meta';
import type { MapGift, Profile } from '../../domain/profile';
import { rankFor, recommendedStage } from '../../domain/progression/progression';
import { dayDone, restDue } from '../../domain/rest';
import { STAGE_SKILLS } from '../../domain/stage/catalog';
import {
  ISLAND_STAGES,
  type IslandId,
  islandOf,
  PLAYABLE,
  STAGE_GROUP,
  STAGE_IDS,
  STAGE_STEP_CAP,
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
import { ProgressBar } from '../components/ProgressBar';
import { SpeakButton } from '../components/SpeakButton';
import { Stars } from '../components/Stars';
import { StepPicker } from '../components/StepPicker';
import { EggIcon } from '../dex/EggIcon';
import { MapRow } from '../hud/MapRow';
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
function islandMeta(p: Profile): IslandMeta {
  const stars: IslandMeta['stars'] = {};
  for (const s of STAGE_IDS) stars[s] = p.stageStats[s].stars;
  return { stars, decor: decorOpen(p.economy.coins), friendStage: friendStage(p.friendFed) };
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
  const dexKey = useRef<HTMLButtonElement | null>(null);
  const [bagShown, setBagShown] = useState(false);
  const bagKey = useRef<HTMLButtonElement | null>(null);
  const [treeShown, setTreeShown] = useState(false);
  const treeKey = useRef<HTMLButtonElement | null>(null);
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
  sheetRef.current = settingsOpen || dexShown || bagShown || treeShown || quiet || trip !== null;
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
    say(friendStage(fed.friendFed) > friendStage(p.friendFed) ? ko.friend.grew : ko.friend.yum);
  };
  const feedRef = useRef(feed);
  feedRef.current = feed;
  /** The boat: sail to the other island when it is open, else say how it opens (no pressure, no timer). */
  const boat = (pick?: IslandId) => {
    const p = store.getState().profile;
    if (!p || sheetRef.current) return;
    const here = islandOf(store.getState().selected);
    // the 3D boat and the B key take the first route; each top-bar key names its own island
    const to: IslandId = pick ?? boatRoutes(p, here)[0]?.to ?? (here === 1 ? 2 : 1);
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
        setTreeShown(true);
      },
      island: islandOf(store.getState().selected),
    });
    islandRef.current = island;
    const now = store.getState().profile;
    if (now) island.setMeta(islandMeta(now));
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
    if (profile) islandRef.current?.setMeta(islandMeta(profile));
  }, [profile]);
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
  /** Stages one can start on this island (the other island's are a boat ride away). */
  const here = PLAYABLE.filter((s) => islandOf(s) === island);
  const rec = recommendedStage(profile, STAGE_SKILLS, here.length ? here : PLAYABLE);
  const rank = rankFor(profile.trophies.total);
  const nextNeed = BALANCE.ranks[rank + 1];
  const step = (d: 1 | -1) => {
    const i = ORDER.indexOf(selected);
    // ▶ picks the portal on the right of the screen (ORDER goes right-to-left as seen from outside)
    store.getState().select(ORDER[(i - d + ORDER.length) % ORDER.length] as StageId);
  };
  const random = () => {
    const options = here.filter((s) => s !== selected);
    const pick = options[Math.floor(Math.random() * options.length)] ?? selected;
    store.getState().select(pick);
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
  const decorNext = nextDecorAt(profile.economy.coins);
  const decorNextId = DECOR[opened];
  const badges = stageBadges(profile.badges, selected);
  const egg = eggOf(stat.plays);
  const gift = profile.gift && giftStands(profile) ? mapName(profile.gift) : '';
  // one card at a time: rest first, then the easier offer, the boats, and last the present
  const calm = !rest && !easier && !trip;
  const boat3 = calm && island === 2 && !profile.island3Seen && islandOpen(profile, 3);
  const boat2 = calm && island === 1 && !profile.island2Seen && islandOpen(profile, 2);

  return (
    <div className="hub-overlay" data-testid="hub" data-calm={reducedMotion || undefined}>
      <header className="hub-top">
        <StepPicker store={store} />
        <div className="pill res-pill" data-testid="coins">
          <span className="res-icon res-gem">
            <GemIcon />
          </span>
          <span className="res-num">{profile.economy.coins}</span>
          <span className="sr-only">{ko.hub.coins}</span>
        </div>
        <div className="pill res-pill" data-testid="trophies">
          <span className="res-icon res-cup" aria-hidden="true">
            🏆
          </span>
          <span className="res-num">{profile.trophies.total}</span>
          <span className="sr-only">{ko.hub.trophies}</span>
          <span className="res-rank">{ko.ranks[rank]}</span>
        </div>
        {nextNeed !== undefined && (
          <div className="pill res-pill res-next" data-testid="next-reward">
            {/* narrow phones: the bar alone (with its aria label) leaves room for the ⚙ key on this row */}
            <span className="text-base max-[420px]:hidden">{ko.hub.nextReward}</span>
            <ProgressBar value={profile.trophies.total} max={nextNeed} label={ko.hub.nextReward} />
            <span className="text-base">{ko.ranks[rank + 1]}</span>
          </div>
        )}
        {store.getState().storageWarning && <div className="pill text-base">{ko.hub.storageWarning}</div>}
        <button
          type="button"
          className="pill hub-gear"
          aria-label={ko.settings.open}
          ref={gearRef}
          data-testid="open-settings"
          onClick={() => setSettingsOpen(true)}
        >
          <span aria-hidden="true">⚙️</span>
        </button>
      </header>
      <aside className="hub-meta" aria-label={ko.daily.title}>
        {boatRoutes(profile, island).map((r, i) => (
          <IslandPill key={r.to} profile={profile} to={r.to} first={i === 0} onClick={() => boat(r.to)} />
        ))}
        <button
          type="button"
          className="pill meta-pill"
          data-testid="daily"
          data-done={courseDone.filter(Boolean).length}
          onClick={() => {
            if (!courseNext) return;
            if (islandOf(courseNext) !== island) store.getState().sail(islandOf(courseNext));
            store.getState().select(courseNext);
          }}
        >
          <span aria-hidden="true">📅</span>
          <span className="meta-text">{courseNext ? ko.daily.title : ko.daily.done}</span>
          <span className="daily-dots" aria-hidden="true">
            {course.map((s, i) => (
              <span key={s} className={courseDone[i] ? 'daily-dot daily-on' : 'daily-dot'} />
            ))}
          </span>
          <span className="sr-only">
            {fmt(ko.daily.progress, { n: courseDone.filter(Boolean).length, all: course.length })}
          </span>
          {courseNext && <span className="meta-go">{ko.stages[courseNext].name} ▶</span>}
        </button>
        <div className="meta-pair">
          <button
            type="button"
            className={`pill meta-pill ${snacks > 0 ? 'meta-ready' : ''}`}
            data-testid="feed"
            data-snacks={snacks}
            data-fed={profile.friendFed}
            onClick={feed}
          >
            <span aria-hidden="true">🍪</span>
            <span className="meta-text">{fmt(ko.friend.bag, { n: snacks })}</span>
            <span className="meta-go">{ko.friend.feed}</span>
          </button>
          <button
            type="button"
            className="pill meta-pill"
            data-testid="open-tree"
            data-growth={growth}
            ref={treeKey}
            onClick={() => {
              if (sheetRef.current) return;
              audio.play('ui.tap');
              setTreeShown(true);
            }}
          >
            <span aria-hidden="true">🌳</span>
            <span className="meta-text">{ko.tree.open}</span>
            <span className="meta-go">{treeLine(growth)}</span>
          </button>
        </div>
        <div className="meta-pair">
          <button
            type="button"
            className="pill meta-pill"
            data-testid="open-dex"
            ref={dexKey}
            onClick={() => {
              if (sheetRef.current) return;
              audio.play('ui.tap');
              setDexShown(true);
            }}
          >
            <span aria-hidden="true">📖</span>
            <span className="meta-text">{ko.dex.open}</span>
            <span className="meta-go">
              {fmt(ko.dex.count, { n: dexOpen(profile.stageStats).length, all: DEX.length })}
            </span>
          </button>
          <button
            type="button"
            className="pill meta-pill"
            data-testid="open-bag"
            ref={bagKey}
            onClick={() => {
              if (sheetRef.current) return;
              audio.play('ui.tap');
              setBagShown(true);
            }}
          >
            <span aria-hidden="true">🎒</span>
            <span className="meta-text">{ko.bag.open}</span>
            <span className="meta-go">
              {fmt(ko.bag.count, { n: keyringsOpen(profile.badges.length).length, all: KEYRINGS.length })}
            </span>
          </button>
        </div>
        <p className="pill meta-pill meta-quiet" data-testid="decor-next">
          {decorNext !== null && decorNextId
            ? fmt(ko.decor.next, { n: decorNext, name: ko.decor.names[decorNextId] })
            : ko.decor.all}
        </p>
        {gift && (
          <p className="pill meta-pill meta-quiet" data-testid="tomorrow">
            🎁 {fmt(ko.tomorrow.pill, { name: gift })}
          </p>
        )}
        {profile.stamps.length > 0 && (
          <p className="pill meta-pill meta-quiet" data-testid="stamps">
            📅 {fmt(ko.daily.stamps, { n: profile.stamps.length })}
          </p>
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
              🎁 {fmt(ko.tomorrow.promise, { name: gift })}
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
          <p className="stage-name">⛵ {ko.islands.ready}</p>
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
          <p className="stage-name">⛵ {ko.islands.ready}</p>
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
      {present && calm && !boat2 && !boat3 && (
        <div className="rest-card card" role="status" data-testid="gift-open">
          <p className="stage-name">🎁 {ko.tomorrow.title}</p>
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
      {dexShown && (
        <Suspense fallback={null}>
          <DexSheet
            store={store}
            onClose={() => {
              setDexShown(false);
              dexKey.current?.focus();
            }}
          />
        </Suspense>
      )}
      {bagShown && (
        <Suspense fallback={null}>
          <BagSheet
            store={store}
            onClose={() => {
              setBagShown(false);
              bagKey.current?.focus();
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
              treeKey.current?.focus();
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
            <p className="stage-group">{ko.groups[STAGE_GROUP[selected]]}</p>
            <h2 className="stage-name">{name}</h2>
          </div>
          <SpeakButton text={name} />
        </div>
        {rec === selected && <p className="ribbon">{ko.hub.recommended}</p>}
        {/* the island is on ④/⑤ but this stage is built for up to ③: say so instead of surprising the child */}
        {playable && profile && profile.settings.numberStep > STAGE_STEP_CAP[selected] && (
          <p className="tag step-cap" data-testid="step-cap">
            {fmt(ko.hub.stepCap, { n: STAGE_STEP_CAP[selected] })}
          </p>
        )}
        {/* phones: the card stays short so the picked portal shows above it */}
        <div className="mt-2 flex flex-wrap gap-2 max-sm:hidden">
          {STAGE_SKILLS[selected].slice(0, 3).map((k) => (
            <span key={k} className="tag">
              {ko.skills[k]}
            </span>
          ))}
        </div>
        {/* a game still being built shows only its name and "coming soon" — no stars, medals or maps yet (D69) */}
        {playable && (
          <>
            <div className="mt-3 flex items-center gap-4">
              <Stars n={stat.stars} />
              {stat.plays > 0 && (
                <span className="text-lg">
                  {ko.hub.best}: {fmt(ko.hub.bestValue, { n: stat.bestCorrect })}
                </span>
              )}
            </div>
            <p className="egg-line" data-testid="egg" data-left={egg?.left ?? 0}>
              {egg ? (
                <>
                  <EggIcon cracks={egg.cracks} />
                  {fmt(ko.dex.egg, { n: egg.left })}
                </>
              ) : (
                <>
                  <span aria-hidden="true">📖</span> {ko.dex.eggDone}
                </>
              )}
            </p>
            <ul className="badge-row" aria-label={ko.badges.title} data-testid="badges">
              {badges.map((b) => {
                const label = b.kind === 'special' ? ko.badges.special[selected] : ko.badges.kinds[b.kind];
                return (
                  <li key={b.id} className={b.owned ? 'badge badge-on' : 'badge'} data-owned={b.owned}>
                    <span aria-hidden="true">{b.owned ? ko.badges.icons[b.kind] : '○'}</span>
                    {label}
                    {!b.owned && <span className="sr-only"> ({ko.badges.locked})</span>}
                  </li>
                );
              })}
            </ul>
            <MapRow store={store} stage={selected} />
            <p className="mt-1 text-lg max-sm:hidden">
              {fmt(ko.hub.rewardHint, { n: BALANCE.trophies.byStars[3] })}
            </p>
          </>
        )}
        {playable ? (
          <div className="mt-4 flex items-center gap-3 max-sm:gap-2">
            <Button
              tone="primary"
              big
              autoFocus
              className="max-sm:px-3 max-sm:text-[1.7rem]"
              data-testid="start"
              onClick={() => store.getState().go('intro')}
            >
              {ko.hub.start}
            </Button>
            <Button tone="sea" className="max-sm:px-3 max-sm:text-[1.2rem]" onClick={random}>
              {ko.hub.random}
            </Button>
          </div>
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

/** The top-bar boat key: where it goes, or how many first-island games are done until it can (D64). */
function IslandPill({
  profile,
  to,
  first,
  onClick,
}: {
  profile: Profile;
  to: IslandId;
  /** The first route keeps the plain `boat` test id (the 3D boat and the B key go there too). */
  first: boolean;
  onClick(): void;
}) {
  const open = islandOpen(profile, to);
  const prog = islandProgress(profile, to);
  return (
    <button
      type="button"
      className={`pill meta-pill island-pill${open ? ' island-open' : ''}`}
      data-testid={first ? 'boat' : `boat-${to}`}
      data-to={to}
      data-open={open}
      data-done={prog.done}
      onClick={onClick}
    >
      <span aria-hidden="true">{open ? '⛵' : '🔒'}</span>
      <span className="island-name">
        {to === 3 ? ko.islands.to3 : to === 2 ? ko.islands.to2 : ko.islands.to1}
      </span>
      {!open && (
        <span className="daily-dots" aria-hidden="true">
          {ISLAND_STAGES[(to - 1) as IslandId].map((s) => (
            <span key={s} className={profile.stageStats[s].plays > 0 ? 'daily-dot daily-on' : 'daily-dot'} />
          ))}
        </span>
      )}
      {!open && <span className="sr-only">{fmt(ko.islands.progress, { n: prog.done, all: prog.need })}</span>}
    </button>
  );
}
