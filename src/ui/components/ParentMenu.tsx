/**
 * Grown-up menu (V2 Phase 6): a door that opens after a 3-second hold (a child does not open it by chance),
 * then the learning report, the wrong-answer notebook, the school term, today's play time and the switches
 * a parent owns. Everything is read from / written to the local profile only (P7); nothing earned changes (P2).
 */
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from 'zustand';
import type { GameStore } from '../../application/stores/game';
import type { TermSetting } from '../../domain/curriculum/curriculum';
import {
  learningReport,
  markLearned,
  type NoteQuestion,
  notebook,
  noteChoices,
  noteText,
} from '../../domain/edu/report';
import { maxStepForTerm } from '../../domain/edu/steps';
import { MISCONCEPTIONS, type MisconceptionTag } from '../../domain/edu/types';
import { gateCheck } from '../../domain/parent-gate';
import { fitProfileToTerm, type Settings } from '../../domain/profile';
import { fmt, ko } from '../../i18n/ko';
import { audio } from '../../infra/audio/audio';
import { Seg } from './Seg';

export const GATE_HOLD_MS = 3000;

/**
 * Two locks (SPEC §13): a key held for 3 seconds (pointer, Space or Enter; letting go early starts again),
 * then one product to type. A wrong answer only brings a new product — no lock-out, nothing lost.
 */
export function ParentGate({ onOpen }: { onOpen(): void }) {
  const [ask, setAsk] = useState<{ a: number; b: number } | null>(null);
  const [wrong, setWrong] = useState(false);
  const [typed, setTyped] = useState('');
  const s = ko.parent;
  if (ask)
    return (
      <form
        className="parent-check"
        data-testid="parent-check"
        data-a={ask.a}
        data-b={ask.b}
        onSubmit={(e) => {
          e.preventDefault();
          if (Number(typed) === ask.a * ask.b) {
            audio.play('star');
            setAsk(null);
            onOpen();
            return;
          }
          setWrong(true);
          setTyped('');
          setAsk(gateCheck(`gate-${performance.now()}`));
        }}
      >
        <label>
          <span>{fmt(s.check, { a: ask.a, b: ask.b })}</span>
          <input
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={4}
            value={typed}
            onChange={(e) => setTyped(e.target.value.replace(/\D/g, ''))}
            data-testid="parent-answer"
            // biome-ignore lint/a11y/noAutofocus: the field is the only thing on this step
            autoFocus
          />
        </label>
        {wrong && <small data-testid="parent-wrong">{s.checkAgain}</small>}
        <div className="parent-check-keys">
          <button type="submit" className="seg-btn" data-testid="parent-ok">
            {s.checkOk}
          </button>
          <button
            type="button"
            className="seg-btn"
            onClick={() => {
              setAsk(null);
              setWrong(false);
            }}
          >
            {s.checkCancel}
          </button>
        </div>
      </form>
    );
  return <GateHold onDone={() => setAsk(gateCheck(`gate-${performance.now()}`))} />;
}

/** The first lock: held for 3 seconds; letting go early starts again. */
function GateHold({ onDone: onOpen }: { onDone(): void }) {
  const s = ko.parent;
  const [held, setHeld] = useState(0);
  const start = useRef(0);
  const raf = useRef(0);
  const openRef = useRef(onOpen);
  openRef.current = onOpen;
  const stop = () => {
    cancelAnimationFrame(raf.current);
    start.current = 0;
    setHeld(0);
  };
  const begin = () => {
    if (start.current) return;
    start.current = performance.now();
    const tick = () => {
      const t = Math.min(1, (performance.now() - start.current) / GATE_HOLD_MS);
      setHeld(t);
      if (t >= 1) {
        start.current = 0;
        audio.play('star');
        openRef.current();
        return;
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  return (
    <button
      type="button"
      className="seg-btn parent-gate"
      data-testid="parent-gate"
      style={{ ['--held' as string]: String(held) }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        begin();
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onKeyDown={(e) => {
        if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
          e.preventDefault();
          begin();
        }
      }}
      onKeyUp={(e) => {
        if (e.code === 'Space' || e.code === 'Enter') stop();
      }}
      onBlur={stop}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span>{s.gate}</span>
      <small>{held > 0 ? s.holding : s.hold}</small>
    </button>
  );
}

const pct = (r: number) => Math.round(r * 100);

/** Seven small day bars (answers per day, the right ones filled in), drawn as SVG. */
function WeekBars({ days }: { days: { date: string; n: number; correct: number }[] }) {
  const max = Math.max(1, ...days.map((d) => d.n));
  const w = 24;
  const h = 64;
  return (
    <svg
      className="parent-week"
      viewBox={`0 0 ${days.length * (w + 8)} ${h + 16}`}
      role="img"
      aria-label={ko.parent.week}
      data-testid="parent-week"
    >
      {days.map((d, i) => {
        const all = (d.n / max) * h;
        const ok = (d.correct / max) * h;
        const x = i * (w + 8) + 4;
        return (
          <g key={d.date}>
            <rect x={x} y={h - all} width={w} height={all} rx={4} className="pw-all" />
            <rect x={x} y={h - ok} width={w} height={ok} rx={4} className="pw-ok" />
            <text x={x + w / 2} y={h + 13} textAnchor="middle" className="pw-day">
              {Number(d.date.slice(8))}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Report({ store }: { store: GameStore }) {
  const s = ko.parent;
  const history = useStore(store, (st) => st.profile?.history);
  const r = useMemo(() => learningReport(history ?? [], new Date().toISOString()), [history]);
  if (r.total === 0)
    return (
      <p className="parent-empty" data-testid="parent-report">
        {s.empty}
      </p>
    );
  const isTag = (t: string): t is MisconceptionTag => (MISCONCEPTIONS as readonly string[]).includes(t);
  return (
    <div className="parent-report" data-testid="parent-report">
      <p>{fmt(s.total, { n: r.total, pct: pct(r.correct / r.total) })}</p>
      <p className="parent-sub">{s.week}</p>
      <WeekBars days={r.days} />
      <ul className="parent-skills">
        {r.skills.slice(0, 6).map((k) => (
          <li key={k.skill}>
            <span>{fmt(s.skill, { name: ko.skills[k.skill], pct: pct(k.rate), n: k.n })}</span>
            <span className="ps-bar" aria-hidden="true">
              <span style={{ width: `${pct(k.rate)}%` }} />
            </span>
          </li>
        ))}
      </ul>
      {r.misconceptions.length > 0 && (
        <>
          <p className="parent-sub">{s.slips}</p>
          <ul className="parent-slips">
            {r.misconceptions
              .filter((m) => isTag(m.tag))
              .map((m) => (
                <li key={m.tag}>
                  <b>{s.slipNames[m.tag as MisconceptionTag]}</b> ×{m.n}
                  <br />
                  <small>
                    {s.tip}: {ko.parentTips[m.tag as MisconceptionTag]}
                  </small>
                </li>
              ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** The notebook: one question at a time with three choices; a right answer takes it out, a slip just tries again. */
function Notebook({ store }: { store: GameStore }) {
  const s = ko.parent;
  const history = useStore(store, (st) => st.profile?.history);
  const done = useStore(store, (st) => st.profile?.notebookDone);
  const list = useMemo(() => notebook(history ?? [], done ?? []), [history, done]);
  const [playing, setPlaying] = useState(false);
  const [q, setQ] = useState<NoteQuestion | null>(null);
  const [say, setSay] = useState('');
  const [right, setRight] = useState(false);
  const next = () => {
    setRight(false);
    setSay('');
    setQ(list[0] ?? null);
  };
  const pick = (n: number) => {
    if (!q || right) return;
    if (n === q.answer) {
      const p = store.getState().profile;
      if (p) store.getState().setProfile({ ...p, notebookDone: markLearned(p.notebookDone, q.qid) });
      setRight(true);
      setSay(s.noteRight);
      audio.play('correct');
    } else {
      setSay(s.noteTry);
      audio.play('ui.tap');
    }
  };
  return (
    <div className="parent-notebook" data-testid="parent-notebook" data-left={list.length}>
      {!playing && (
        <div className="save-keys">
          <span>{list.length ? fmt(s.noteCount, { n: list.length }) : s.noteEmpty}</span>
          {list.length > 0 && (
            <button
              type="button"
              className="seg-btn seg-on"
              data-testid="note-go"
              onClick={() => {
                setPlaying(true);
                next();
              }}
            >
              {s.noteGo}
            </button>
          )}
        </div>
      )}
      {playing && (
        <div className="note-quiz" data-testid="note-quiz">
          {q ? (
            <>
              <p className="note-q" data-testid="note-q" data-answer={q.answer}>
                {noteText(q)}
              </p>
              <div className="save-keys">
                {noteChoices(q).map((n) => (
                  <button
                    key={n}
                    type="button"
                    className="seg-btn note-choice"
                    data-testid="note-choice"
                    data-value={n}
                    disabled={right}
                    onClick={() => pick(n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p data-testid="note-finished">{s.noteDone}</p>
          )}
          {say && (
            <p className="save-note" role="status" data-testid="note-say">
              {say}
            </p>
          )}
          <div className="save-keys">
            {right && (
              <button type="button" className="seg-btn seg-on" data-testid="note-next" onClick={next}>
                {s.noteNext}
              </button>
            )}
            <button
              type="button"
              className="seg-btn"
              data-testid="note-stop"
              onClick={() => setPlaying(false)}
            >
              {s.noteStop}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const TERMS: readonly TermSetting[] = ['1-1', '1-2', '2-1', '2-2'];

/** The grown-up page inside the settings sheet; `children` are the parent-owned switches (rest, islands, save). */
export function ParentPanel({
  store,
  onBack,
  children,
}: {
  store: GameStore;
  onBack(): void;
  children?: ReactNode;
}) {
  const s = ko.parent;
  const settings = useStore(store, (st) => st.profile?.settings);
  const today = useStore(store, (st) => st.profile?.dailyPlayMs);
  if (!settings) return null;
  const set = (patch: Partial<Settings>, refit = false) => {
    const p = store.getState().profile;
    if (!p) return;
    const settings = { ...p.settings, ...patch };
    // a lower term hides ④/⑤: the island step comes down with it (never above what the term offers)
    const cap = maxStepForTerm(settings.term);
    if (settings.numberStep > cap) settings.numberStep = cap;
    const next = { ...p, settings };
    store.getState().setProfile(refit ? fitProfileToTerm(next) : next);
  };
  const todayMin =
    today && today.date === new Date().toISOString().slice(0, 10) ? Math.round(today.ms / 60_000) : 0;
  const limit = settings.dailyLimitMinutes;
  return (
    <div className="parent-panel" data-testid="parent">
      <h2 className="stage-name">{s.title}</h2>
      <Seg<TermSetting>
        label={s.term}
        testid="set-term"
        value={settings.term}
        options={TERMS.map((t) => ({ v: t, name: s.terms[t] }))}
        onPick={(term) => set({ term }, true)}
      />
      <p className="sheet-row" data-testid="parent-today">
        {fmt(s.today, { min: todayMin })}
      </p>
      <Seg<number>
        label={s.limit}
        testid="set-limit"
        value={limit === 0 ? 0 : limit <= 20 ? 20 : limit <= 40 ? 40 : 60}
        options={[
          { v: 0, name: ko.settings.off },
          { v: 20, name: s.min20 },
          { v: 40, name: s.min40 },
          { v: 60, name: s.min60 },
        ]}
        onPick={(dailyLimitMinutes) => set({ dailyLimitMinutes })}
      />
      {children}
      <h3 className="parent-h">{s.report}</h3>
      <Report store={store} />
      <h3 className="parent-h">{s.notebook}</h3>
      <Notebook store={store} />
      <div className="mt-4 flex justify-start">
        <button type="button" className="seg-btn" data-testid="parent-back" onClick={onBack}>
          {s.back}
        </button>
      </div>
    </div>
  );
}
