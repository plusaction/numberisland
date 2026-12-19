/** The grown-up door (V2 6.1, SPEC §13) — small and in the first bundle; the menu behind it loads on demand. */
import { useEffect, useRef, useState } from 'react';
import { gateCheck } from '../../domain/parent-gate';
import { fmt, ko } from '../../i18n/ko';
import { audio } from '../../infra/audio/audio';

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
