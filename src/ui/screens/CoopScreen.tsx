/**
 * 🤝 둘이 동시에 (V3 2.2): two children play one stage at the same time, side by side. Before the start each
 * picks their own number step (G6: each at their own level); then the left half is P1's lane and the right
 * half P2's, each with its own goal line, beads and hint key. No clock, no race, no comparison: a lane that
 * is through cheers and waits, and the shared jar fills with both children's right answers (D84, R1, P2).
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { useWorld } from '../../app/WorldHost';
import { currentMap, type GameStore } from '../../application/stores/game';
import { type NumberStep, stageStep } from '../../domain/edu/steps';
import { addPlayTime } from '../../domain/profile';
import { applyPartialRound, applyRoundResult } from '../../domain/progression/progression';
import { type CoopState, coopRules, coopTally, laneOf, SEATS, teamProgress } from '../../domain/stage/coop';
import type { Seat } from '../../domain/stage/turns';
import { PLAYABLE, STAGE_STEP_CAP } from '../../domain/stage/types';
import { fmt, ko } from '../../i18n/ko';
import { audio } from '../../infra/audio/audio';
import { KEYMAP_2P_SPLIT, KEYMAP_SOLO } from '../../infra/input/actions';
import { buzz } from '../../infra/platform/haptics';
import { type CoopRuntime, createCoopRuntime } from '../../stages/_shared/coop-runtime';
import type { RoundCore } from '../../stages/_shared/round';
import { type AnyStageModule, STAGE_LOADERS } from '../../stages/registry';
import { Button } from '../components/Button';
import { GoalTiles } from '../question/GoalTiles';

const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000);
type Lane = { phase: string; core: RoundCore };
type Steps = [NumberStep, NumberStep];
/** One child's step card moved by `d`, kept within 1…cap. */
const bump = (s: Steps, seat: Seat, d: number, cap: number): Steps => {
  const v = Math.max(1, Math.min(cap, (seat === 1 ? s[0] : s[1]) + d)) as NumberStep;
  return seat === 1 ? [v, s[1]] : [s[0], v];
};

interface LaneView {
  goal: string;
  index: number;
  puzzles: number;
  done: boolean;
  wrong: boolean;
  /** The stage's big key for this lane right now (피자: "다 됐어요" after tapping slices into the box). */
  primary: { label: string; off: boolean } | null;
}

export function CoopScreen({ store, reducedMotion }: { store: GameStore; reducedMotion: boolean }) {
  const api = useWorld();
  const selected = useStore(store, (s) => s.selected);
  const runId = useStore(store, (s) => s.runId);
  const profile = useStore(store, (s) => s.profile);
  const [mod, setMod] = useState<AnyStageModule | null>(null);
  const cap = STAGE_STEP_CAP[selected];
  const own = stageStep(profile?.settings.numberStep ?? 1, cap);
  /** Each child's number step (picked on the step cards before the start). */
  const [steps, setSteps] = useState<Steps>([own, own]);
  const [started, setStarted] = useState(false);
  const [lanes, setLanes] = useState<[LaneView, LaneView] | null>(null);
  const [jar, setJar] = useState({ filled: 0, of: 0 });
  const rtRef = useRef<CoopRuntime<Lane, unknown> | null>(null);

  useEffect(() => {
    let alive = true;
    STAGE_LOADERS[selected]?.()
      .then((m) => alive && setMod(m))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [selected]);

  useEffect(() => {
    const t0 = performance.now();
    return () => {
      const p = store.getState().profile;
      if (p) store.getState().setProfile(addPlayTime(p, performance.now() - t0, new Date().toISOString()));
    };
  }, [store]);

  // a new round (다시 하기) goes back to the step cards
  // biome-ignore lint/correctness/useExhaustiveDependencies: runId restarts the sitting
  useEffect(() => {
    setStarted(false);
    setLanes(null);
  }, [runId]);

  // before the start: both children's keys move their own step card (P1 A/D, P2 ←/→; Space/Enter start)
  useEffect(() => {
    if (!api || started) return;
    api.input.setKeymap(KEYMAP_2P_SPLIT);
    const off = api.input.onAction((a) => {
      if (a === 'left' || a === 'right' || a === 'p2.left' || a === 'p2.right') {
        const seat: Seat = a.startsWith('p2.') ? 2 : 1;
        const d = a.endsWith('left') ? -1 : 1;
        setSteps((s) => bump(s, seat, d, cap));
        audio.play('ui.tap');
      } else if (a === 'confirm' || a === 'p2.confirm') setStarted(true);
      else if (a === 'pause' || a === 'cancel') store.getState().go('hub');
    });
    return () => {
      off();
      api.input.setKeymap(KEYMAP_SOLO);
    };
  }, [api, started, cap, store]);

  useEffect(() => {
    if (!api || !mod || !started || !mod.coop) return;
    const p0 = store.getState().profile;
    if (!p0) return;
    const seed = `${p0.id}-${runId}-${Date.now()}-coop`;
    const mapIdx = currentMap(store.getState(), selected);
    const rules = coopRules(mod.rules);
    const base = { term: p0.settings.term, day: today() };
    // P1 is the profile's child (their adaptive memory); P2 is a friend at the step they picked
    const init = rules.init(
      seed,
      [p0.adaptive.level, p0.adaptive.level],
      [
        { ...base, step: steps[0], adaptive: p0.adaptive, lane: 1 },
        { ...base, step: steps[1], lane: 2 },
      ],
    ) as CoopState<Lane>;
    const ctx = { reducedMotion, shakeIntensity: p0.settings.shakeIntensity, toys: p0.toys, map: mapIdx };
    const rt = createCoopRuntime(mod, api.world, init, ctx, (final) => {
      const [r1, r2] = rules.summaries(final);
      store.getState().setDuo(coopTally([r1, r2]));
      const result = { ...r1, map: mapIdx };
      const outcome = applyRoundResult(
        store.getState().profile ?? p0,
        result,
        new Date().toISOString(),
        PLAYABLE,
        new Date().getTimezoneOffset(),
      );
      window.setTimeout(() => {
        if (store.getState().screen === 'stage') store.getState().finishRound(result, outcome);
      }, 900);
    }) as CoopRuntime<Lane, unknown>;
    rtRef.current = rt;
    api.input.setKeymap(KEYMAP_2P_SPLIT);
    api.setController(rt);
    audio.playBgm(mod.bgm, seed);
    let sig = '';
    let lastCorrect = [0, 0];
    let lastWrong = [0, 0];
    const show = (s: CoopState<Lane>) => {
      const views = SEATS.map((seat) => {
        const lane = laneOf(s, seat);
        const h = mod.hud(lane as never);
        return {
          goal: h.goal,
          index: lane.core.index,
          puzzles: lane.core.puzzles,
          done: lane.phase === 'done',
          wrong: h.wrong !== null,
          primary: h.primary ? { label: h.primary.label, off: h.primary.off === true } : null,
        };
      }) as [LaneView, LaneView];
      const next = SEATS.map((seat) => laneOf(s, seat).core);
      next.forEach((c, i) => {
        if (c.correct > (lastCorrect[i] ?? 0)) buzz('good');
        if (c.wrong > (lastWrong[i] ?? 0)) buzz('oops');
      });
      lastCorrect = next.map((c) => c.correct);
      lastWrong = next.map((c) => c.wrong);
      const key = JSON.stringify(views);
      if (key === sig) return;
      sig = key;
      setLanes(views);
      setJar(teamProgress(rules.summaries(s)));
    };
    show(rt.state);
    const unsub = rt.subscribe(show);
    // test/automation hook: both lanes, each through the same action path as a child's tap
    (globalThis as { __stage?: unknown }).__stage = {
      runtime: rt,
      coop: true,
      solveOne: (seat: Seat = 1) => {
        for (const a of mod.solution(laneOf(rt.state, seat) as never)) rt.dispatch(seat, a);
      },
      targets: (seat: Seat = 1) => mod.keyboard.targets(laneOf(rt.state, seat) as never),
      // the right toy of a lane now (the same one a hint makes glow) — for tests that press it by key or finger
      cursor: (seat: Seat = 1) => rt.cursorOf(seat),
      answer: (seat: Seat = 1) => mod.glowTarget?.(laneOf(rt.state, seat) as never) ?? null,
      info: () => ({
        stage: mod.id,
        coop: true,
        phase: SEATS.map((seat) => laneOf(rt.state, seat).phase),
        steps,
        acceptsInput: !rt.locked,
      }),
    };
    const offKeys = api.input.onAction((a) => {
      if ((a === 'pause' || a === 'cancel') && store.getState().screen === 'stage') exitRef.current();
    });
    return () => {
      offKeys();
      unsub();
      api.input.setKeymap(KEYMAP_SOLO);
      api.setController(null);
      rtRef.current = null;
    };
  }, [api, mod, started, store, selected, runId, reducedMotion, steps]);

  // each goal line shrinks to fit its half (a long two-digit sum on a narrow screen), never cut off
  const hudRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const shrink = () => {
      for (const el of hudRef.current?.querySelectorAll<HTMLElement>('.coop-goal') ?? []) {
        const row = el.firstElementChild as HTMLElement | null;
        if (!row) continue;
        row.style.zoom = '1';
        const k = Math.min(1, el.clientWidth / Math.max(1, row.scrollWidth));
        row.style.zoom = String(Math.max(0.3, k));
      }
    };
    shrink();
    // the tiles settle a moment after they appear (fonts, pop-in): look once more then
    const later = window.setTimeout(shrink, 350);
    window.addEventListener('resize', shrink);
    return () => {
      window.clearTimeout(later);
      window.removeEventListener('resize', shrink);
    };
  });

  const exit = () => {
    audio.play('ui.back');
    const rt = rtRef.current;
    const p = store.getState().profile;
    // what P1 learned in an unfinished round is kept (P2: nothing is lost)
    if (rt && mod && p) {
      const lane = laneOf(rt.state, 1);
      if (lane.phase !== 'done')
        store
          .getState()
          .setProfile(applyPartialRound(p, mod.rules.summary(lane as never), new Date().toISOString()));
    }
    store.getState().go('hub');
  };
  const exitRef = useRef(exit);
  exitRef.current = exit;

  if (!mod) return null;
  const name = ko.stages[selected].name;

  if (!started)
    return (
      <div className="stage-hud coop-hud" data-testid="stage" data-stage={selected} data-coop="ready">
        <header className="hud-top">
          <Button onClick={() => store.getState().go('hub')} aria-label={ko.stageHud.exit} data-testid="exit">
            ✕
          </Button>
        </header>
        <section className="coop-ready card" data-testid="coop-ready">
          <h2 className="font-display text-3xl">
            {ko.hub.together} · {name}
          </h2>
          <div className="coop-steps">
            {SEATS.map((seat) => (
              <div key={seat} className={`coop-step seat-${seat}`} data-testid={`coop-step-${seat}`}>
                <p className={`seat-badge seat-${seat}`}>
                  <span aria-hidden="true">{seat === 1 ? '●' : '▲'}</span> {fmt(ko.coop.step, { seat })}
                </p>
                <div className="coop-step-row">
                  <Button aria-label={ko.hub.prev} onClick={() => setSteps((s) => bump(s, seat, -1, cap))}>
                    ◀
                  </Button>
                  <span className="coop-step-n" data-testid={`coop-step-n-${seat}`}>
                    <b>{seat === 1 ? steps[0] : steps[1]}</b>
                    <small>{ko.hub.stepExamples[(seat === 1 ? steps[0] : steps[1]) - 1]}</small>
                  </span>
                  <Button aria-label={ko.hub.next} onClick={() => setSteps((s) => bump(s, seat, 1, cap))}>
                    ▶
                  </Button>
                </div>
                <small className="coop-keys">{seat === 1 ? ko.coop.keys1 : ko.coop.keys2}</small>
              </div>
            ))}
          </div>
          <Button tone="primary" big autoFocus data-testid="coop-go" onClick={() => setStarted(true)}>
            {ko.coop.go}
          </Button>
        </section>
      </div>
    );

  return (
    <div
      ref={hudRef}
      className="stage-hud coop-hud"
      data-testid="stage"
      data-stage={selected}
      data-coop="play"
    >
      <header className="hud-top">
        <Button onClick={exit} aria-label={ko.stageHud.exit} data-testid="exit">
          ✕
        </Button>
        <div className="pill coop-jar" data-testid="coop-jar">
          🫙 {fmt(ko.coop.jar, { n: jar.filled, m: jar.of })}
        </div>
      </header>
      {lanes?.map((v, i) => {
        const seat = (i + 1) as Seat;
        return (
          <section
            key={seat}
            className={`coop-lane card coop-lane-${seat}${v.wrong ? ' coop-wrong' : ''}`}
            data-testid={`coop-lane-${seat}`}
            data-puzzle={v.index}
            data-done={v.done}
            aria-live="polite"
          >
            <p className={`seat-badge seat-${seat}`}>
              <span aria-hidden="true">{seat === 1 ? '●' : '▲'}</span> {fmt(ko.coop.lane, { seat })}
            </p>
            {v.done ? (
              <p className="coop-done">⭐ {ko.coop.done}</p>
            ) : (
              <>
                <div className="coop-goal">
                  <GoalTiles goal={v.goal} hideNew={false} />
                </div>
                <div className="coop-dots" aria-hidden="true">
                  {Array.from({ length: v.puzzles }, (_, k) => `d${k}`).map((k, j) => (
                    <span
                      key={k}
                      className={`dot ${j < v.index ? 'dot-done' : j === v.index ? 'dot-now' : ''}`}
                    />
                  ))}
                </div>
                {v.primary && mod.primaryAction !== undefined && (
                  <Button
                    tone="sea"
                    className="coop-hint"
                    disabled={v.primary.off}
                    data-testid={`coop-primary-${seat}`}
                    onClick={() => rtRef.current?.dispatch(seat, mod.primaryAction)}
                  >
                    {v.primary.label}
                  </Button>
                )}
                <Button
                  tone="sun"
                  className="coop-hint"
                  aria-label={ko.hint.button}
                  data-testid={`coop-hint-${seat}`}
                  onClick={() => mod && rtRef.current?.dispatch(seat, mod.hintAction)}
                >
                  💡
                </Button>
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}
