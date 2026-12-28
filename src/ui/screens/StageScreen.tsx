/** Hosts a stage plugin: runtime + 3D scene + HUD + hints + tutorial + result hand-off. */

import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { useWorld } from '../../app/WorldHost';
import { SESSION, type SessionEvent, type SessionState, sessionFlags } from '../../application/machines';
import { currentMap, type GameStore } from '../../application/stores/game';
import { stageFixes, WATCH_START, watch } from '../../application/usecases/watchdog';
import { BALANCE } from '../../domain/balance';
import { comboHit } from '../../domain/combo';
import { stageStep } from '../../domain/edu/steps';
import type { MisconceptionTag } from '../../domain/edu/types';
import { weakSpot } from '../../domain/edu/weakness';
import { next } from '../../domain/fsm';
import { addPlayTime } from '../../domain/profile';
import {
  applyPartialRound,
  applyRoundResult,
  bankCoins,
  unbanked,
} from '../../domain/progression/progression';
import { createRng } from '../../domain/rng/rng';
import { pickPraise, praiseCategory } from '../../domain/scoring/praise';
import { PLAYABLE, STAGE_STEP_CAP } from '../../domain/stage/types';
import { auditLabels } from '../../engine/numbers/label-audit';
import { fmt, ko, PRAISE_POOL_SIZES, praiseText } from '../../i18n/ko';
import { audio } from '../../infra/audio/audio';
import { buzz } from '../../infra/platform/haptics';
import { stopSpeaking } from '../../infra/tts/tts';
import type { HudView } from '../../stages/_shared/module';
import { isBonus } from '../../stages/_shared/round';
import { createStageRuntime, type StageRuntime } from '../../stages/_shared/runtime';
import { type AnyStageModule, STAGE_LOADERS } from '../../stages/registry';
import { Button } from '../components/Button';
import { FeedbackOverlay } from '../hints/FeedbackOverlay';
import { HintBody, HintPanel, PairHint } from '../hints/HintPanel';
import { CheerFriend, cheerWho } from '../hud/CheerFriend';
import { FingerPreview } from '../hud/FingerPreview';
import { RaceBar, RoomCut, SayBubble, StepGuide, StoryCard } from '../hud/StageGuide';
import { Icon } from '../icons/Icon';
import { ChoiceCross } from '../question/ChoiceCross';
import { flyToGoal } from '../question/flyToGoal';
import { GoalTiles } from '../question/GoalTiles';
import { Tutorial } from './Tutorial';

/** Local calendar day number (the child's device clock, e.g. Asia/Seoul). */
const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000);

/** The last questions of each game (per child), so the next round starts with new ones (V3 7.3). Memory only. */
const askedBefore = new Map<string, string[]>();

type Missed = {
  n: number;
  q: NonNullable<HudView['question']>;
  wrong: NonNullable<HudView['wrong']>;
  target: HudView['target'];
  at: number;
};
/** How long the help card after a miss stays, counted from the miss. */
const MISS_READ_MS = 3400;

export function StageScreen({ store, reducedMotion }: { store: GameStore; reducedMotion: boolean }) {
  const api = useWorld();
  const selected = useStore(store, (s) => s.selected);
  const runId = useStore(store, (s) => s.runId);
  // the map being played (D62): its name opens the stage, its mission stays in the top bar
  const mapNo = useStore(store, (s) => currentMap(s, selected));
  const mapSpec = ko.maps.stages[selected]?.[mapNo];
  const mapInfo = mapSpec ? { ...mapSpec, n: mapNo + 1 } : null;
  // the run whose title card has finished (it is gone from the screen)
  const [bannerRun, setBannerRun] = useState(-1);
  const voice = useStore(store, (s) => s.profile?.settings.tts ?? false);
  const [mod, setMod] = useState<AnyStageModule | null>(null);
  const [hud, setHud] = useState<HudView | null>(null);
  // a picked number is on its way up to the sentence: its box waits hidden until the flying copy lands
  const [flyHold, setFlyHold] = useState(false);
  const [praise, setPraise] = useState<string | null>(null);
  /** combo step just reached (3 · 5 · 8 in a row, D65): badge + edge glow for a moment */
  const [combo, setCombo] = useState<{ n: number; level: number } | null>(null);
  /** The last miss: its help card stays long enough for a seven-year-old to read, or until the next try (V3 7.3). */
  const [missed, setMissed] = useState<Missed | null>(null);
  const [finale, setFinale] = useState(false);
  /** The announced bonus puzzle is on (V2 5.3) — same ribbon place as the finale. */
  const [bonus, setBonus] = useState(false);
  const sessionRef = useRef<SessionState>(SESSION.initial);
  // one explicit state for the sitting (tutorial / playing / hint / finished) instead of loose flags
  const [session, send] = useReducer(
    (st: SessionState, ev: SessionEvent) => next(SESSION, st, ev),
    SESSION.initial,
  );
  const rtRef = useRef<StageRuntime<unknown, unknown> | null>(null);
  /** Gems of the running round already saved when the page was hidden (V2 1.3). */
  const bankedRef = useRef(0);
  const praiseHistory = useRef<string[]>([]);
  const togglesRef = useRef<HTMLDivElement | null>(null);
  /** The toggle key just pressed (flash + burst); `n` restarts the burst on every press. */
  const [pop, setPop] = useState<{ id: string; n: number } | null>(null);
  useEffect(() => {
    if (!pop) return;
    const t = window.setTimeout(() => setPop(null), 450);
    return () => window.clearTimeout(t);
  }, [pop]);
  const anchor = mod?.toggleAnchor;
  // time spent in stages adds to today's play time (the grown-up menu shows it; nothing is ever blocked)
  useEffect(() => {
    const t0 = performance.now();
    return () => {
      const p = store.getState().profile;
      if (p)
        store
          .getState()
          .setProfile(
            addPlayTime(p, performance.now() - t0, new Date().toISOString(), new Date().getTimezoneOffset()),
          );
    };
  }, [store]);

  // toggle keys that belong to a 3D spot (card battle: under the hand) follow it on screen
  useEffect(() => {
    if (anchor === undefined) return;
    const place = () => {
      const el = togglesRef.current;
      const p = rtRef.current?.screenPos(anchor);
      const box = el?.offsetParent?.getBoundingClientRect();
      if (!el || !p || !box) return;
      el.style.setProperty('--ax', `${((p.x + 1) / 2) * window.innerWidth - box.left}px`);
      el.style.setProperty('--ay', `${((1 - p.y) / 2) * window.innerHeight - box.top}px`);
    };
    place();
    const timer = window.setInterval(place, 250);
    window.addEventListener('resize', place);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('resize', place);
    };
  }, [anchor]);

  useEffect(() => {
    let alive = true;
    // the loader already retries and reloads once; a rejection left here would only be noise
    STAGE_LOADERS[selected]?.()
      .then((m) => alive && setMod(m))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [selected]);

  useEffect(() => {
    if (!api || !mod) return;
    const st = store.getState();
    const profile = st.profile;
    if (!profile) return;
    const seed = `${profile.id}-${runId}-${Date.now()}`;
    const mapIdx = currentMap(st, selected);
    // the island's one number step decides the numbers in every stage (D61)
    const init = mod.rules.init(seed, profile.adaptive.level, {
      step: stageStep(profile.settings.numberStep, STAGE_STEP_CAP[mod.id]),
      term: profile.settings.term,
      day: today(),
      adaptive: profile.adaptive,
      recent: askedBefore.get(`${profile.id}:${mod.id}`) ?? [],
      weak: weakSpot(profile.history),
    });
    const rt = createStageRuntime(
      mod,
      api.world,
      init,
      { reducedMotion, shakeIntensity: profile.settings.shakeIntensity, toys: profile.toys, map: mapIdx },
      (final) => {
        send('round.done');
        const result = { ...mod.rules.summary(final), map: mapIdx };
        window.setTimeout(() => {
          // the child may have pressed "나가기" in the last 400 ms: then stay on the island
          if (store.getState().screen !== 'stage') return;
          // counted on the profile as it is now: another tab's save may just have come in (V3.1 5.1).
          // Gems banked when the page was hidden are already saved: add only the rest (V2 1.3)
          const outcome = applyRoundResult(
            store.getState().profile ?? profile,
            unbanked(result, bankedRef.current),
            new Date().toISOString(),
            PLAYABLE,
            new Date().getTimezoneOffset(),
          );
          store.getState().finishRound(result, outcome);
        }, 400);
      },
    );
    // the low tier's own materials from the first frame on: swapped in later, the scenery changed before the child's eyes
    api.world.applyMaterialTier();
    rtRef.current = rt as StageRuntime<unknown, unknown>;
    // kept for the next round of this game while the app is open
    const remember = () => {
      const core = (rt.state as { core?: { session?: { recentKeys?: string[] } } }).core;
      askedBefore.set(`${profile.id}:${mod.id}`, core?.session?.recentKeys ?? []);
    };
    bankedRef.current = 0;
    // the page is being hidden (tab switched, closed, phone locked): put this round's gems away now (V2 1.3)
    const bank = () => {
      if (!document.hidden || rt.state.phase === 'done') return;
      const earned = (mod.rules.summary(rt.state) as { coins: number }).coins;
      const p = store.getState().profile;
      if (!p || earned <= bankedRef.current) return;
      store.getState().setProfile(bankCoins(p, earned - bankedRef.current));
      bankedRef.current = earned;
    };
    document.addEventListener('visibilitychange', bank);
    // test/automation hook (e2e plays rounds through the same action path as a child)
    (globalThis as { __stage?: unknown }).__stage = {
      runtime: rt,
      solveOne: () => {
        for (const a of mod.solution(rt.state)) rt.dispatch(a);
      },
      // for the tap check: what can be tapped right now (scene ids) and how to take a pick back
      targets: () => mod.keyboard?.targets(rt.state) ?? [],
      undo: () => {
        if (mod.undoAction) rt.dispatch(mod.undoAction);
      },
      // v2 scene audit (V2_PLAN 0.1): every visible number's screen box, digit height and occlusion,
      // plus where each tappable target sits — read-only, for tools/scene-audit and tests
      audit: () => {
        const r = api.world.renderer.domElement.getBoundingClientRect();
        return {
          labels: auditLabels(api.world.scene, api.world.camera, r),
          targets: (mod.keyboard?.targets(rt.state) ?? []).map((id) => ({ id, at: rt.screenPos(id) })),
          canvas: { left: r.left, top: r.top, width: r.width, height: r.height },
        };
      },
      // for coding agents and tests: where the stage is and whether it takes input right now
      info: () => ({
        stage: mod.id,
        phase: rt.state.phase,
        acceptsInput: mod.phases[rt.state.phase]?.input === true && !rt.locked,
        next: mod.phases[rt.state.phase]?.to ?? [],
        session: sessionRef.current,
        calm: reducedMotion,
      }),
    };
    api.setController(rt);
    audio.playBgm(mod.bgm, seed);
    audio.duck(true);
    let lastCorrect = init.core.correct;
    let lastWrong = init.core.wrong;
    let missedN = init.core.wrong;
    let lastHints = init.core.puzzleHints;
    let lastSig = '';
    let praiseTimer = 0;
    let comboTimer = 0;
    let lastStreak = init.core.streak;
    let lastPicks = mod.picks?.(init)?.length ?? 0;
    const rng = createRng(seed);
    const update = (s: typeof init) => {
      // re-render the HUD only when something it shows changed (state changes every tick)
      const c = s.core;
      const sig = `${s.phase}|${c.asked?.question.key ?? ''}|${c.index}|${c.coins}|${c.correct}|${c.wrong}|${c.puzzleHints}|${mod.hudKey(s)}`;
      const pickedNow = mod.picks?.(s)?.length ?? 0;
      const flying = pickedNow > lastPicks && !reducedMotion;
      if (sig !== lastSig) {
        lastSig = sig;
        setFlyHold(flying);
        const view = mod.hud(s);
        setHud(view);
        if (view.wrong && view.question && c.wrong !== missedN) {
          missedN = c.wrong;
          setMissed({
            n: c.wrong,
            q: view.question,
            wrong: view.wrong,
            target: view.target,
            at: performance.now(),
          });
        }
        setFinale(!!mod.finale?.(s));
        setBonus(isBonus(c) && !c.highlights.includes('bonus') && s.phase !== 'done');
      }
      // a picked number flies from the 3D thing into its ? box (bomb wires)
      const picks = mod.picks?.(s);
      if (picks && picks.length > lastPicks && !reducedMotion) {
        const id = picks[picks.length - 1] as number;
        const from = rt.screenPos(id);
        const value = mod.pickValue?.(s, id);
        if (from && value !== undefined)
          requestAnimationFrame(() => requestAnimationFrame(() => flyToGoal(from, String(value))));
        else setFlyHold(false); // nothing will fly: show the number in place right away
      }
      lastPicks = picks?.length ?? 0;
      if (c.puzzleHints > lastHints) send('hint.open'); // keyboard H opens the panel too
      lastHints = c.puzzleHints;
      // a little buzz for a miss (two soft taps) — never a punishment, just the "boing" felt in the hand
      if (s.core.wrong > lastWrong) {
        buzz('oops');
        // real-time stages hold the world while a hint is read: a miss closes the panel so the funny
        // miss (race banana slip) plays out instead of freezing half-way (chaos bot V2 0.2)
        if (mod.realtime && sessionRef.current === 'hint') send('hint.close');
      }
      lastWrong = s.core.wrong;
      if (s.core.correct > lastCorrect) {
        lastCorrect = s.core.correct;
        buzz('good');
        const cat = praiseCategory({
          correct: true,
          afterWrong: s.core.puzzleWrong > 0,
          hintsUsed: s.core.puzzleHints,
          streak: s.core.streak,
        });
        const id = pickPraise(cat, PRAISE_POOL_SIZES, praiseHistory.current, rng);
        praiseHistory.current = [...praiseHistory.current, id].slice(-16);
        setPraise(mod.praise?.(s) ?? praiseText(id));
        send('hint.close');
        // one timer at a time: a quick second right answer must not have its praise cut short by the first
        window.clearTimeout(praiseTimer);
        praiseTimer = window.setTimeout(() => setPraise(null), 1400);
        const level = comboHit(lastStreak, s.core.streak);
        if (level > 0) {
          audio.play('combo', { delay: 0.25, pitch: 1 + (level - 1) * 0.12 });
          buzz('combo');
          setCombo({ n: s.core.streak, level });
          window.clearTimeout(comboTimer);
          comboTimer = window.setTimeout(() => setCombo(null), 1600);
        }
      }
      lastStreak = s.core.streak;
    };
    update(init);
    const unsub = rt.subscribe(update);
    send(profile.tutorialSeen[selected] ? 'start' : 'start.tutorial');
    const offKeys = api.input.onAction((a) => {
      if (a !== 'cancel' || store.getState().screen !== 'stage') return;
      if (document.querySelector('[data-testid="hint-panel"]')) closeHintRef.current();
      else exitRef.current();
    });
    return () => {
      document.removeEventListener('visibilitychange', bank);
      remember();
      offKeys();
      unsub();
      window.clearTimeout(praiseTimer);
      window.clearTimeout(comboTimer);
      setPraise(null);
      setCombo(null);
      setMissed(null);
      stopSpeaking(); // the friend's line stops with the stage
      audio.duck(false);
      api.setController(null);
      rtRef.current = null;
    };
  }, [api, mod, store, selected, runId, reducedMotion]);

  const exit = () => {
    audio.play('ui.back');
    const rt = rtRef.current as StageRuntime<{ phase: string }, unknown> | null;
    const p = store.getState().profile;
    // finished in the last moment: hand the full result over (the result screen shows it)
    if (rt && mod && p && rt.state.phase === 'done') {
      const result = { ...mod.rules.summary(rt.state), map: currentMap(store.getState(), mod.id) };
      store
        .getState()
        .finishRound(
          result,
          applyRoundResult(
            p,
            unbanked(result, bankedRef.current),
            new Date().toISOString(),
            PLAYABLE,
            new Date().getTimezoneOffset(),
          ),
        );
      return;
    }
    // keep what was learned in an unfinished round (P2: nothing is lost)
    if (rt && mod && p && rt.state.phase !== 'done') {
      store
        .getState()
        .setProfile(
          applyPartialRound(
            p,
            unbanked(mod.rules.summary(rt.state), bankedRef.current),
            new Date().toISOString(),
            new Date().getTimezoneOffset(),
          ),
        );
    }
    store.getState().go('hub');
  };
  /** Closing the panel after step 4 (button or Esc) always starts the new-numbers retry. */
  const closeHint = () => {
    send('hint.close');
    const rt = rtRef.current as StageRuntime<{ core: { puzzleHints: number } }, unknown> | null;
    if (mod && rt && rt.state.core.puzzleHints >= 4) rt.dispatch(mod.retryAction);
  };
  const closeHintRef = useRef(closeHint);
  closeHintRef.current = closeHint;
  const exitRef = useRef(exit);
  exitRef.current = exit;
  const finishTutorial = useCallback(() => {
    send('tutorial.done');
    const p = store.getState().profile;
    if (p) store.getState().setProfile({ ...p, tutorialSeen: { ...p.tutorialSeen, [selected]: true } });
  }, [store, selected]);

  // what the session state means for the runtime: input lock (tutorial) and pause (hint in real-time stages)
  sessionRef.current = session;
  const flags = sessionFlags(session, !!mod?.realtime);
  const { hintPanel: hintOpen, tutorial } = flags;
  useEffect(() => {
    const rt = rtRef.current;
    if (!rt) return;
    rt.locked = flags.inputLocked;
    rt.paused = flags.simPaused;
  }, [flags.inputLocked, flags.simPaused]);
  // V2 1.2 watchdog: once a second, the runtime and the screen must agree with the session table; a mismatch
  // that lasts (a lock left on, a hint session with no panel…) is put right so taps work again
  const sendRef = useRef(send);
  sendRef.current = send;
  useEffect(() => {
    if (!mod) return;
    let counts = WATCH_START;
    const id = window.setInterval(() => {
      const rt = rtRef.current;
      if (!rt) return;
      const session = sessionRef.current;
      const seen = stageFixes({
        session,
        realtime: !!mod.realtime,
        locked: rt.locked,
        paused: rt.paused,
        hintPanelShown: !!document.querySelector('[data-testid="hint-panel"]'),
        tutorialShown: !!document.querySelector('[data-testid="tutorial"]'),
      });
      const r = watch(counts, seen);
      counts = r.counts;
      const want = sessionFlags(session, !!mod.realtime);
      for (const fix of r.apply) {
        if (fix === 'sync-lock') rt.locked = want.inputLocked;
        else if (fix === 'sync-pause') rt.paused = want.simPaused;
        else if (fix === 'close-hint') sendRef.current('hint.close');
        else sendRef.current('tutorial.done');
        const g = globalThis as { __watchdog?: string[] };
        g.__watchdog = g.__watchdog ?? [];
        const log = g.__watchdog;
        log.push(`${mod.id}:${fix}`);
        console.warn('[watchdog]', mod.id, fix);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [mod]);

  // once the funny miss is over, the card waits to be read; the child's next press takes it away at once
  const missing = !!hud?.wrong;
  useEffect(() => {
    if (!missed || missing) return;
    const off = () => setMissed(null);
    const timer = window.setTimeout(off, Math.max(900, missed.at + MISS_READ_MS - performance.now()));
    window.addEventListener('pointerdown', off, true);
    window.addEventListener('keydown', off, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', off, true);
      window.removeEventListener('keydown', off, true);
    };
  }, [missed, missing]);

  if (!mod || !hud) return null;
  const q = hud.question;
  const core = hud.core;
  const openHint = () => {
    // a hint step is only spent when the panel is not already showing an unread step
    if (!hintOpen || core.puzzleHints === 0) rtRef.current?.dispatch(mod.hintAction);
    send('hint.open');
  };
  const anchored = anchor !== undefined;
  // two misses on one puzzle: the picture comes by itself (no hint is spent). It waits in the bottom-left corner,
  // where the miss card was: inside the sum card it grew over the very numbers to choose from (V3 7.1).
  // Games whose answers fill the bottom row keep it with the sum.
  const cornerHelp = !(selected === 'race' || selected === 'zombie' || selected === 'cardbattle');
  const autoHelp = q &&
    core.puzzleWrong >= 2 &&
    !hintOpen &&
    !tutorial &&
    !(cornerHelp && (missed || missing)) &&
    (hud.hintMode !== 'pair' || hud.target !== undefined) && (
      <div className={`auto-help${cornerHelp ? ' help-corner card' : ''}`} data-testid="auto-help">
        <p className="auto-help-title">{ko.stageHud.countTogether}</p>
        {hud.hintMode === 'pair' && hud.target !== undefined ? (
          // pair puzzles: the strategy line ("9 − ★ = ?"), never the answer pair itself
          <PairHint q={q} level={2} target={hud.target} op={hud.pairOp ?? '+'} way={hud.pairWay} />
        ) : (
          <HintBody q={q} level={1} />
        )}
      </div>
    );
  const primaryKey = hud.primary && mod.primaryAction && (
    <Button
      tone="sea"
      className={`hud-primary${hud.primary.off ? ' primary-off' : ''}`}
      onClick={() => rtRef.current?.dispatch(mod.primaryAction)}
      disabled={hud.primary.off === true}
      data-testid="primary"
      aria-keyshortcuts="Space"
    >
      {hud.primary.label}
      <span className="primary-dots" aria-hidden="true">
        {['a', 'b', 'c', 'd', 'e'].slice(0, hud.primary.left).map((k) => (
          <span key={k} />
        ))}
      </span>
    </Button>
  );
  return (
    <div
      className={`stage-hud${combo ? ` combo-glow combo-${combo.level}` : ''}${hud.cross ? ' has-cross' : ''}${hintOpen && core.puzzleHints > 0 ? ' hint-open' : ''}`}
      data-testid="stage"
      data-stage={selected}
      data-session={session}
      data-puzzle={core.index}
      data-phase={(rtRef.current?.state as { phase?: string } | undefined)?.phase}
    >
      <FingerPreview />
      <header className="hud-top">
        <Button onClick={exit} aria-label={ko.stageHud.exit} data-testid="exit">
          ✕ <span className="hide-narrow ml-1 text-xl">{ko.stageHud.exit}</span>
        </Button>
        <div
          className={`pill${core.puzzles > 7 ? ' dots-many' : ''}`}
          role="img"
          aria-label={fmt(ko.stageHud.progress, { i: core.index + 1, n: core.puzzles })}
          data-testid="progress"
        >
          {Array.from({ length: core.puzzles }, (_, i) => `p${i}`).map((key, i) => (
            <span
              key={key}
              aria-hidden="true"
              className={`dot ${i < core.index ? 'dot-done' : i === core.index ? 'dot-now' : ''}`}
            />
          ))}
        </div>
        {/* praise takes the empty end of the top row: under the goal box it hid the very numbers and faces that
            were cheering, on every right answer (V3 7.3) */}
        <div className="hud-praise" aria-live="polite">
          <AnimatePresence>
            {/* on a streak the badge takes the praise's place: one line, so the cheering scene stays in view */}
            {praise && !combo && (
              <motion.p
                key={praise}
                className="toast toast-good"
                data-testid="praise"
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                {praise}
              </motion.p>
            )}
            {combo && (
              <motion.p
                key={`combo-${combo.n}`}
                className={`combo-badge combo-${combo.level}`}
                data-testid="combo"
                data-level={combo.level}
                initial={reducedMotion ? false : { scale: 0.3, rotate: -12, opacity: 0 }}
                animate={{ scale: 1, rotate: 0, opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ type: 'spring', stiffness: 420, damping: 12 }}
              >
                <CheerFriend who={cheerWho(selected, combo.level)} />
                <span aria-hidden="true">
                  {Array.from({ length: combo.level }, (_, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: fixed-length decorative list
                    <Icon key={i} e="★" />
                  ))}
                </span>{' '}
                {fmt(ko.stageHud.combo, { n: combo.n })}
              </motion.p>
            )}
          </AnimatePresence>
        </div>
      </header>
      {mapInfo && bannerRun !== runId && !hud.cut && (
        // the map's title card: removed once it has faded (an invisible card must never catch taps)
        <p
          className="map-banner"
          data-testid="map-banner"
          key={`${selected}-${runId}`}
          onAnimationEnd={() => setBannerRun(runId)}
        >
          <span className="map-banner-icon" aria-hidden="true">
            {mapInfo.icon}
          </span>
          {fmt(ko.maps.cut, { n: mapInfo.n, name: mapInfo.name })}
          <small>
            {ko.maps.mission}: {mapInfo.mission}
          </small>
        </p>
      )}

      <section className="hud-goal card" data-testid="goal" aria-live="polite">
        {/* one badge at a time: a combo has the top of the screen for its moment */}
        {finale && !combo && (
          <p className="finale-ribbon" data-testid="finale">
            {selected === 'cardbattle' ? ko.stageHud.matchPoint : ko.stageHud.finale}
          </p>
        )}
        {bonus && !finale && !combo && (
          <p className="finale-ribbon bonus-ribbon" data-testid="bonus">
            {fmt(ko.stageHud.bonus, { n: BALANCE.bonus.coins })}
          </p>
        )}
        {hud.story ? (
          <StoryCard story={hud.story} voice={voice} />
        ) : (
          <GoalTiles goal={hud.goal} hideNew={flyHold} />
        )}
        {hud.steps && <StepGuide steps={hud.steps} />}
        {hud.race && <RaceBar race={hud.race} />}
        {cornerHelp ? null : autoHelp}
      </section>
      {cornerHelp && autoHelp}
      {hud.say && !tutorial && <SayBubble say={hud.say} voice={voice} />}
      {hud.toggles && mod.toggleAction && (
        <div ref={togglesRef} className={`hud-toggles${anchored ? ' anchored' : ''}`} data-testid="toggles">
          {hud.toggles.map((tg) => (
            <button
              key={tg.id}
              type="button"
              aria-pressed={tg.on}
              data-testid={`toggle-${tg.id}`}
              className={`toy-btn toggle-key key-sea${tg.label === '+' ? ' op-plus' : tg.label === '−' || tg.label === '-' ? ' op-minus' : ''}${tg.on ? ' toggle-on' : ''}${pop?.id === tg.id ? ' toggle-pop' : ''}`}
              onClick={() => {
                if (mod.toggleAction) rtRef.current?.dispatch(mod.toggleAction(tg.id));
                setPop((p) => ({ id: tg.id, n: (p?.n ?? 0) + 1 }));
              }}
            >
              {tg.label}
              {pop?.id === tg.id && <span key={pop.n} className="toggle-burst" aria-hidden="true" />}
            </button>
          ))}
          {anchored && primaryKey}
        </div>
      )}
      {hud.cross && mod.crossAction && (
        <div className="hud-cross">
          <ChoiceCross
            choices={hud.cross.choices}
            dim={hud.cross.tried}
            disabled={hud.cross.off}
            keys={false}
            shake={hud.cross.tried.at(-1) ?? null}
            onPick={(v) => mod.crossAction && rtRef.current?.dispatch(mod.crossAction(v))}
          />
        </div>
      )}
      {hud.cut && (
        // a round that opens with its own big title carries the map's name under it: one card, not two (v4.0)
        <RoomCut
          key={hud.cut.key}
          cut={hud.cut}
          map={bannerRun !== runId ? mapInfo : null}
          onDone={() => setBannerRun(runId)}
        />
      )}

      <div className="hud-bottom">
        {mod.undoAction && (
          <Button
            onClick={(e) => {
              rtRef.current?.dispatch(mod.undoAction);
              // clicked with the mouse: Enter and Space belong to the game again, not to this button
              if (e.detail > 0) e.currentTarget.blur();
            }}
            disabled={!hud.canUndo}
            // only there while there is something to take back (its place stays, so nothing jumps)
            className={hud.canUndo ? '' : 'invisible'}
            data-testid="undo"
          >
            ↩ {ko.stageHud.undo}
          </Button>
        )}
        <Button tone="sun" onClick={openHint} disabled={!q} data-testid="hint" aria-keyshortcuts="H">
          <Icon e="💡" /> {ko.hint.button}
        </Button>
      </div>

      {!(anchored && hud.toggles) && primaryKey}
      {hud.stuck && (
        <p className="toast toast-stuck" data-testid="stuck">
          {ko.stageHud.stuck}
        </p>
      )}
      {missed && missed.q === q && !hintOpen && (
        <FeedbackOverlay
          key={`${missed.n}`}
          q={missed.q}
          given={missed.wrong.value}
          resting={!missing}
          {...(missed.wrong.tag ? { tag: missed.wrong.tag } : {})}
          {...(missed.wrong.slip ? { slip: missed.wrong.slip as MisconceptionTag } : {})}
          {...(missed.wrong.made !== undefined && missed.target !== undefined
            ? { made: missed.wrong.made, target: missed.target, targetFirst: selected === 'scale' }
            : {})}
        />
      )}
      {hintOpen && q && core.puzzleHints > 0 && (
        <HintPanel
          q={q}
          level={core.puzzleHints}
          onMore={() => rtRef.current?.dispatch(mod.hintAction)}
          onClose={closeHint}
          pair={
            hud.hintMode === 'pair' && hud.target !== undefined
              ? { target: hud.target, op: hud.pairOp ?? '+', way: hud.pairWay }
              : undefined
          }
        />
      )}
      {tutorial && rtRef.current && (
        <Tutorial
          runtime={rtRef.current}
          mod={mod}
          ready={() => api?.world.ready ?? false}
          onDone={finishTutorial}
        />
      )}
    </div>
  );
}
