/** Hub overlay (SPEC §10): info card, stage arrows, next-reward bar, coins/trophies, random adventure. */

import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { useWorld } from '../../app/WorldHost';
import type { GameStore } from '../../application/stores/game';
import { BALANCE } from '../../domain/balance';
import { eggOf } from '../../domain/dex/dex';
import { favorNow, thankFavor } from '../../domain/favors';
import { festivalDue, holdFestival, seasonWorn } from '../../domain/festival';
import { growthSkills, growthStage } from '../../domain/growth';
import { boatRoutes, islandOpen, islandProgress } from '../../domain/islands';
import {
  dailyCourse,
  dailyDone,
  dayKey,
  decorOn,
  decorOpen,
  feedFriend,
  friendStage,
  friendWear,
  newestDecor,
  nextWear,
  snacksLeft,
  treatAt,
} from '../../domain/meta';
import type { MapGift, Profile } from '../../domain/profile';
import type { Ceremony as Moment } from '../../domain/progression/ceremony';
import { rankFor } from '../../domain/rank';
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
import type { PlaceId } from '../../scenes/island/hero';
import { createIsland, type IslandController, type IslandMeta } from '../../scenes/island/island';
import { landReady, loadLand } from '../../scenes/island/lands';
import { Button } from '../components/Button';
import { GemIcon } from '../components/GemIcon';
import { SpeakButton } from '../components/SpeakButton';
import { Stars } from '../components/Stars';
import { EggIcon } from '../dex/EggIcon';
import { AskCard, DockKey, PlaceCard, WalkHint } from '../hud/HubParts';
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

/** The friend with a favour: its picture bubble over the island and its card (v4.0). */
const Favor = lazy(() => retryImport(() => import('../hud/Favor')).then((m) => ({ default: m.Favor })));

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

/** The snacks in their turn (`treatAt`). */
const TREATS = ['🍓', '🍊', '🍌', '🍏', '🫐', '🍇'];
/** How far it is to the next thing the friend gets to wear. */
type Way = ReturnType<typeof nextWear>;

/** The friend has walked in this visit: the picture of the keys is not needed any more. */
let everWalked = false;

/** The next island along, and whether its "the boat is ready" card was seen. */
const NEXT_ISLAND = {
  1: { to: 2, seen: 'island2Seen' },
  2: { to: 3, seen: 'island3Seen' },
  3: { to: 4, seen: 'island4Seen' },
  4: null,
} as const;

/** What the island shows of the profile: star pennants, open decorations, how big the friend is. */
function islandMeta(p: Profile, island: IslandId): IslandMeta {
  const stars: IslandMeta['stars'] = {};
  for (const s of STAGE_IDS) stars[s] = p.stageStats[s].stars;
  return {
    stars,
    decor: decorOn(p, island),
    fed: p.friendFed,
    season: seasonWorn(p, island),
    favors: p.favors[island].done,
    ready: favorNow(p, island)?.ready ?? false,
  };
}

/** The best thing hanging on the tree and how many of them: "열매 2", else "꽃 3", else "잎 1", else "새싹". */
function treeLine(growth: string): string {
  const best = Math.max(0, ...[...growth].map(Number));
  const n = [...growth].filter((c) => Number(c) === best).length;
  const name = ko.tree.stages[best] ?? '';
  return best > 0 ? `${name} ${n}` : name;
}

/** The space bar jumps on the island; a sheet or a card over it gets the key back for its buttons (D153). */
function SpaceJumps({ input, on }: { input: { spacePlays: boolean } | undefined; on: boolean }) {
  useEffect(() => {
    if (!input) return;
    input.spacePlays = on;
    return () => {
      input.spacePlays = false;
    };
  }, [input, on]);
  return null;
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
  /** The boat is crossing to this island (the crossing picture is on screen). */
  const [trip, setTrip] = useState<IslandId | null>(null);
  const tripRef = useRef(false);
  tripRef.current = trip !== null;
  const islandRef = useRef<IslandController | null>(null);
  /** What the friend stands beside (or walks to): its card is up. Null while the child is out for a walk (v4.0). */
  const [place, setPlace] = useState<PlaceId | null>(selected);
  /** The keys-and-mouse picture stays until the friend has taken its first steps on this visit. */
  const [walked, setWalked] = useState(everWalked);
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
    const tz = new Date().getTimezoneOffset();
    const day = dayKey(now, tz);
    if (p && dayShown !== day && dayDone(p.dailyPlayMs, p.settings.dailyLimitMinutes, now, tz)) return 'day';
    return restDue(performance.now(), restSince, p?.settings.restMinutes ?? 0) ? 'eyes' : false;
  });
  // noted once the card is really on the screen: this screen loads on its own, and React may throw away its first
  // drawing and start again, which must not count as shown
  useEffect(() => {
    if (rest === 'day') dayShown = dayKey(new Date().toISOString(), new Date().getTimezoneOffset());
  }, [rest]);
  const sheetRef = useRef(false);
  const sheet =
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
  sheetRef.current = sheet;
  /** A short cheer line over the island (fed, grew, new decoration). */
  const [note, setNote] = useState<{ key: number; text: string; way: Way } | null>(null);
  const fedTimer = useRef(0);
  const growTimer = useRef(0);
  const noteTimer = useRef(0);
  const say = (text: string, way: Way = null) => {
    window.clearTimeout(noteTimer.current);
    setNote({ key: performance.now(), text, way });
    noteTimer.current = window.setTimeout(() => setNote(null), 2600);
  };
  useEffect(
    () => () => {
      window.clearTimeout(noteTimer.current);
      window.clearTimeout(fedTimer.current);
      window.clearTimeout(growTimer.current);
    },
    [],
  );
  const feed = () => {
    const p = store.getState().profile;
    if (!p || sheetRef.current) return;
    if (snacksLeft(p) <= 0) {
      say(ko.friend.empty);
      return;
    }
    const fed = feedFriend(p);
    const n = fed.friendFed;
    islandRef.current?.feed(n);
    store.getState().setProfile(fed);
    audio.play('ui.tap', { pitch: 1.2 });
    const way = nextWear(p.friendFed);
    say(
      fmt(ko.friend.yum, { name: ko.friend.treats[treatAt(n - 1)] ?? '' }),
      way && { ...way, have: way.have + 1 },
    );
    // what it turned into is seen on the island first, then told
    const stage = friendStage(n);
    const got = friendWear(n) > friendWear(p.friendFed) ? ko.friend.got[friendWear(n) - 1] : undefined;
    window.clearTimeout(fedTimer.current);
    fedTimer.current = window.setTimeout(() => {
      if (got) say(got);
    }, 1600);
    if (stage > friendStage(p.friendFed) && stage !== 0) {
      // the next snack does not take this one away, and it waits for an open sheet
      const show = () => {
        if (sheetRef.current) growTimer.current = window.setTimeout(show, 800);
        else setGrown({ kind: 'evolve', stage });
      };
      growTimer.current = window.setTimeout(show, 2900);
    }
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
    void loadLand(to); // while the boat sails
    setTrip(to);
  };
  /** The number tree, straight from the island. */
  const openTree = () => {
    if (sheetRef.current) return;
    audio.play('ui.tap');
    treeFromIsland.current = true;
    setTreeShown(true);
  };
  const treeRef = useRef(openTree);
  treeRef.current = openTree;
  const boatRef = useRef(boat);
  boatRef.current = boat;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the scene is rebuilt when the island changes
  useEffect(() => {
    if (!api) return;
    const here = islandOf(store.getState().selected);
    let gone = false;
    const build = () => {
      const island = createIsland(api.world, {
        selected: store.getState().selected,
        growth: [...growth].map(Number),
        reducedMotion,
        busy: () => sheetRef.current,
        onPlace: (id) => {
          setPlace(id);
          everWalked = true;
          setWalked(true);
          if (id && id !== 'tree' && id !== 'boat' && id !== 'favor') store.getState().select(id);
        },
        onJump: (landed) => audio.play(landed ? 'land' : 'jump'),
        onBite: (last) => audio.play(last ? 'gulp' : 'bite'),
        onEnter: (s) => {
          if (sheetRef.current) return;
          store.getState().select(s);
          store.getState().go('intro');
        },
        onFriend: () => feedRef.current(),
        onBoat: () => boatRef.current(),
        onTree: () => treeRef.current(),
        island: here,
      });
      islandRef.current = island;
      // test hook: where the friend is (e2e walks it with the real keys)
      Object.assign(globalThis, { __hub: island.hero, __island: island });
      setPlace(store.getState().selected);
      const now = store.getState().profile;
      if (now) island.setMeta(islandMeta(now, here));
      api.setController(island);
      api.world.camera.fov = 40;
      api.world.camera.updateProjectionMatrix();
    };
    // the other islands are fetched on the way there (the boat trip starts it), so this is usually at once
    if (landReady(here)) build();
    else
      void loadLand(here).then(() => {
        if (!gone) build();
      });
    return () => {
      gone = true;
      api.setController(null);
      islandRef.current = null;
    };
    // the tree's growth is read once at mount; later changes only re-hang the tree (setGrowth below)
  }, [api, store, reducedMotion, island]);

  useEffect(() => islandRef.current?.setGrowth([...growth].map(Number)), [growth]);
  useEffect(() => islandRef.current?.select(selected), [selected]);
  /** Choose a game and walk there — also when it is the one chosen already and the friend has strolled off. */
  const visit = (id: StageId) => {
    if (islandOf(id) !== islandOf(store.getState().selected)) store.getState().sail(islandOf(id));
    store.getState().select(id);
    islandRef.current?.goTo(id);
  };
  // the island has its own tune (stages and the result screen switch to theirs)
  useEffect(() => {
    audio.playBgm('island', store.getState().profile?.id ?? 0);
  }, [store]);
  useEffect(() => {
    if (profile) islandRef.current?.setMeta(islandMeta(profile, island));
  }, [profile, island]);
  // a decoration opened since the last visit: say so once, then remember it was seen
  const opened = profile ? decorOpen(profile) : 0;
  const seen = profile?.decorSeen ?? 0;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `say` is stable enough; only the counts matter
  useEffect(() => {
    if (quiet || opened <= seen) return;
    const p = store.getState().profile;
    const got = p && newestDecor(p);
    if (!p || !got) return;
    // opened on another island: say where it went
    say(
      fmt(got.island === island ? ko.decor.fresh : ko.decor.freshThere, {
        name: ko.decor.names[got.id],
        island: ko.islands.names[got.island - 1] ?? '',
      }),
    );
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
  const name = ko.stages[selected].name;
  const tz = new Date().getTimezoneOffset();
  const today = dayKey(new Date().toISOString(), tz);
  const course = dailyCourse(today, PLAYABLE);
  const courseDone = dailyDone(course, profile, today, tz);
  const courseNext = course.find((_, i) => !courseDone[i]);
  const snacks = snacksLeft(profile);
  const doneCount = courseDone.filter(Boolean).length;
  const routes = boatRoutes(profile, island);
  const route = routes[0];
  const sail = islandProgress(profile, route?.to ?? island);
  const egg = eggOf(profile, selected);
  const gift = profile.gift && giftStands(profile) ? mapName(profile.gift) : '';
  // one card at a time: rest first, then the easier offer, the boats, and last the present
  const calm = !rest && !easier && !trip && !whereTo;
  // shown once per island, on the island before it
  const next = NEXT_ISLAND[island];
  const boatTo = calm && next && !profile[next.seen] && islandOpen(profile, next.to) ? next : null;
  const fest = calm && !boatTo && !festLater ? festivalDue(profile, island) : null;
  /** A card with keys of its own is up. */
  const card = !!(rest || easier || boatTo || fest || (present && calm));
  const openFestival = () => {
    const p = store.getState().profile;
    if (!p) return;
    store.getState().setProfile(holdFestival(p, island));
    islandRef.current?.festival();
    audio.play('levelup');
    for (const delay of reducedMotion ? [0.3] : [0.3, 1.1, 1.9, 2.7, 3.5, 4.3])
      audio.play('firework', { delay });
  };

  const favor = favorNow(profile, island);
  /** The rounds are played: the friend says thank you and its thing pops up; the fifth is a feast. */
  const thank = () => {
    const p = store.getState().profile;
    if (!p || !favor) return;
    const next = thankFavor(p, island);
    if (next === p) return;
    store.getState().setProfile(next);
    audio.play('levelup');
    if (favorNow(next, island)) say(fmt(ko.favors.made, { thing: ko.favors.things[favor.favor.id] }));
    else {
      islandRef.current?.party();
      say(ko.favors.party[island - 1] ?? '');
      for (const delay of reducedMotion ? [0.3] : [0.3, 1.1, 1.9, 2.7, 3.5])
        audio.play('firework', { delay });
    }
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
            visit(courseNext);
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
            // the fruit it eats next: the colour it will take
            icon={TREATS[treatAt(profile.friendFed)] ?? ''}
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
          {note.way && (
            <span className="note-way" aria-hidden="true">
              {Array.from({ length: note.way.need }, (_, i) => i).map((i) => (
                <i key={i} data-on={i < (note.way?.have ?? 0)} />
              ))}
            </span>
          )}
        </p>
      )}
      {!rest && easier && (
        // V2 R2: a few hard rounds in a row → a friendly offer, never a forced drop
        <AskCard
          id="step-down"
          title={ko.easier.title}
          body={fmt(ko.easier.body, {
            a: profile.settings.numberStep,
            b: profile.settings.numberStep - 1,
          })}
          yes={[ko.easier.yes, 'step-down-yes', () => store.getState().answerEasier(true)]}
          no={[ko.easier.no, 'step-down-no', () => store.getState().answerEasier(false)]}
        />
      )}
      {rest && (
        <AskCard
          id="rest"
          data-kind={rest}
          title={rest === 'day' ? ko.rest.dayTitle : ko.rest.title}
          body={rest === 'day' ? ko.rest.dayBody : ko.rest.body}
          yes={[
            rest === 'day' ? ko.rest.dayOk : ko.rest.ok,
            'rest-ok',
            () => {
              restSince = performance.now();
              setRest(false);
            },
          ]}
        >
          {rest === 'day' && gift && (
            <p className="mt-1 text-xl font-bold" data-testid="rest-tomorrow">
              <Icon e="🎁" /> {fmt(ko.tomorrow.promise, { name: gift })}
            </p>
          )}
        </AskCard>
      )}
      {boatTo && (
        <AskCard
          id="boat-ready"
          data-to={boatTo.to}
          icon="⛵"
          title={ko.islands.ready}
          body={ko.islands.readyBody[boatTo.to]}
          yes={[
            ko.islands.go,
            'boat-go',
            () => {
              store.getState().setProfile({ ...profile, [boatTo.seen]: true });
              void loadLand(boatTo.to);
              setTrip(boatTo.to);
            },
          ]}
          no={[
            ko.islands.later,
            'boat-later',
            () => store.getState().setProfile({ ...profile, [boatTo.seen]: true }),
          ]}
        />
      )}
      {fest && (
        <AskCard
          id="festival-ready"
          icon="🎆"
          title={ko.festival.names[fest]}
          body={ko.festival.ready}
          yes={[ko.festival.start, 'festival-start', openFestival]}
          no={[ko.islands.later, 'festival-later', () => setFestLater(true)]}
        />
      )}
      {present && calm && !boatTo && !fest && (
        <AskCard
          id="gift-open"
          icon="🎁"
          title={ko.tomorrow.title}
          body={fmt(ko.tomorrow.body, { stage: ko.stages[present.stage].name, name: mapName(present) })}
          yes={[
            ko.tomorrow.go,
            'gift-go',
            () => {
              visit(present.stage);
              store.getState().pickMap(present.stage, present.map);
              setPresent(null);
            },
          ]}
          no={[ko.tomorrow.later, 'gift-later', () => setPresent(null)]}
        />
      )}
      {trip && (
        <Suspense fallback={null}>
          <BoatTrip
            to={trip}
            from={island}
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
            onPlay={(stage) => {
              visit(stage);
              setDexShown(false);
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

      {(place === 'tree' || place === 'boat') && (
        <PlaceCard
          id={place}
          title={place === 'tree' ? ko.tree.title : ko.islands.other}
          go={place === 'tree' ? ko.tree.look : ko.islands.go}
          onGo={place === 'tree' ? openTree : () => boat()}
        />
      )}
      {favor && (
        <Suspense fallback={null}>
          <Favor
            now={favor}
            near={place === 'favor'}
            hidden={sheet}
            where={() => islandRef.current?.asker() ?? null}
            onCall={() => islandRef.current?.goTo('favor')}
            onPlay={() => visit(favor.favor.stage)}
            onTake={thank}
          />
        </Suspense>
      )}
      {place && place !== 'tree' && place !== 'boat' && place !== 'favor' && (
        <section className="hub-card card" aria-live="polite" data-testid="info-card" data-stage={selected}>
          <div
            className="card-head flex items-start justify-between gap-3"
            data-group={STAGE_GROUP[selected]}
          >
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
              // coming up behind a sheet (the friend was still on its way) it leaves the focus there
              autoFocus={!sheet}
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
      )}

      <SpaceJumps input={api?.input} on={!sheet && !card} />
      {!walked && !sheet && <WalkHint />}
      <nav className="sr-only" aria-label={ko.hub.regions}>
        {ISLAND_STAGES[island].map((s) => (
          <button key={s} type="button" onClick={() => visit(s)}>
            {ko.stages[s].name}
          </button>
        ))}
      </nav>
    </div>
  );
}
