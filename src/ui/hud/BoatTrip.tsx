/**
 * The boat crossing between the islands (D64): a short picture of the boat sailing over the waves to the
 * other island. Skippable at once; with reduced motion it is a quick fade. Nothing counts down.
 */
import { useEffect, useRef } from 'react';
import { fmt, ko } from '../../i18n/ko';
import { audio } from '../../infra/audio/audio';

export function BoatTrip({
  to,
  reducedMotion,
  onDone,
}: {
  to: 1 | 2;
  reducedMotion: boolean;
  onDone(): void;
}) {
  const done = useRef(false);
  const finish = useRef(onDone);
  finish.current = onDone;
  const end = () => {
    if (done.current) return;
    done.current = true;
    audio.play('levelup');
    finish.current();
  };
  const endRef = useRef(end);
  endRef.current = end;
  const wait = reducedMotion ? 700 : 2800;
  useEffect(() => {
    audio.play('race.go');
    const id = window.setTimeout(() => endRef.current(), wait);
    return () => window.clearTimeout(id);
  }, [wait]);
  const name = ko.islands.names[to - 1] ?? '';
  return (
    <div
      className={`boat-trip${reducedMotion ? ' boat-trip-still' : ''}`}
      data-testid="boat-trip"
      data-to={to}
      role="status"
    >
      <div className="boat-trip-sky" aria-hidden="true">
        <span className="boat-trip-isle boat-trip-isle-from">{ko.islands.icons[2 - to]}</span>
        <span className="boat-trip-isle boat-trip-isle-to">{ko.islands.icons[to - 1]}</span>
        <svg className="boat-trip-boat" viewBox="0 0 120 100" width="120" height="100">
          <title>{ko.islands.boat}</title>
          <polygon points="58,8 58,62 100,62" fill="#ffffff" stroke="#c9dbe6" strokeWidth="2" />
          <polygon points="54,14 54,62 22,62" fill="#ffe7f0" stroke="#c9dbe6" strokeWidth="2" />
          <rect x="54" y="6" width="5" height="60" rx="2" fill="#c98a5c" />
          <rect x="56" y="2" width="16" height="9" rx="2" fill={to === 2 ? '#4fc3ff' : '#ff7fa8'} />
          <path d="M10 64 H110 L96 88 Q60 96 24 88 Z" fill="#ff8a5c" />
          <rect x="14" y="68" width="92" height="5" rx="2" fill="#ffd23f" />
          <rect x="18" y="76" width="84" height="5" rx="2" fill="#4fc3ff" />
        </svg>
        <div className="boat-trip-waves" />
      </div>
      <p className="boat-trip-text">
        {ko.islands.sailing} → {name}
      </p>
      <button type="button" className="pill boat-trip-skip" data-testid="boat-skip" onClick={end}>
        {ko.islands.skip}
      </button>
      <span className="sr-only">{fmt(ko.islands.arrived, { name })}</span>
    </div>
  );
}
