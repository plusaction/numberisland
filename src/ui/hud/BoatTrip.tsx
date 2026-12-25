/**
 * The boat crossing between the islands (D64, D65): the boat sails over the waves under a rainbow, a dolphin
 * jumps, and a whale spouts — tap the whale and it spouts again. On arrival: a bell, confetti and "도착!".
 * Every crossing is the same little show (nothing random). Skippable at once; with reduced motion it is a quick
 * fade. Nothing counts down.
 */

import { useEffect, useRef, useState } from 'react';
import type { IslandId } from '../../domain/stage/types';
import { fmt, ko } from '../../i18n/ko';
import { audio } from '../../infra/audio/audio';
import { Icon } from '../icons/Icon';

const SAIL_MS = 3400;
const ARRIVE_MS = 900;

export function BoatTrip({
  to,
  from,
  reducedMotion,
  onDone,
}: {
  to: IslandId;
  from: IslandId;
  reducedMotion: boolean;
  onDone(): void;
}) {
  const done = useRef(false);
  const finish = useRef(onDone);
  finish.current = onDone;
  const [arrived, setArrived] = useState(false);
  const [spouts, setSpouts] = useState(0);
  const end = () => {
    if (done.current) return;
    done.current = true;
    finish.current();
  };
  const endRef = useRef(end);
  endRef.current = end;
  const wait = reducedMotion ? 700 : SAIL_MS;
  useEffect(() => {
    audio.play('race.go');
    const timers = [
      window.setTimeout(() => {
        setArrived(true);
        audio.play('bell');
        audio.play('levelup', { delay: 0.25 });
      }, wait),
      window.setTimeout(() => endRef.current(), wait + (reducedMotion ? 300 : ARRIVE_MS)),
    ];
    if (!reducedMotion) {
      timers.push(window.setTimeout(() => audio.play('splash', { pitch: 1.3 }), 1100));
      timers.push(window.setTimeout(() => setSpouts((n) => n + 1), 1700));
    }
    return () => {
      for (const t of timers) window.clearTimeout(t);
    };
  }, [wait, reducedMotion]);
  useEffect(() => {
    if (spouts > 0) audio.play('splash', { pitch: 0.7 });
  }, [spouts]);
  /** Down to the coral village or up from it: a submarine under the water. */
  const dive = to === 4 || from === 4;
  const name = ko.islands.names[to - 1] ?? '';
  return (
    <div
      className={`boat-trip${reducedMotion ? ' boat-trip-still' : ''}${arrived ? ' boat-trip-arrived' : ''}${dive ? ' boat-trip-dive' : ''}`}
      data-testid="boat-trip"
      data-to={to}
      role="status"
    >
      <div className="boat-trip-sky" aria-hidden="true">
        <span className="boat-trip-rainbow" />
        <span className="boat-trip-isle boat-trip-isle-from">
          <Icon e={ko.islands.icons[from - 1] ?? '🏝'} />
        </span>
        <span className="boat-trip-isle boat-trip-isle-to">
          <Icon e={ko.islands.icons[to - 1] ?? '🏝'} />
        </span>
        <svg className="boat-trip-dolphin" viewBox="0 0 60 40" width="60" height="40" aria-hidden="true">
          <title>{ko.islands.dolphin}</title>
          <path d="M4 26 Q22 6 44 14 Q52 17 56 12 L55 20 Q50 22 46 21 Q30 34 4 26 Z" fill="#7fb8e8" />
          <path d="M26 15 L30 6 L34 15 Z" fill="#7fb8e8" />
          <circle cx="45" cy="16" r="1.6" fill="#3b3355" />
        </svg>
        {dive ? (
          <svg className="boat-trip-boat" viewBox="0 0 120 100" width="120" height="100">
            <title>{ko.islands.sub}</title>
            <path d="M66 34 V12 H80" stroke="#e9edf5" strokeWidth="6" fill="none" strokeLinecap="round" />
            <rect x="48" y="30" width="32" height="20" rx="8" fill="#ff7f6b" />
            <path d="M14 54 L2 42 V84 L14 72 Z" fill="#ff7f6b" />
            <rect x="10" y="42" width="102" height="44" rx="22" fill="#ffd23f" />
            <path d="M20 78 H100" stroke="#ff7f6b" strokeWidth="5" strokeLinecap="round" />
            {[34, 58, 82].map((x) => (
              <circle key={x} cx={x} cy="61" r="8" fill="#8fdcff" stroke="#ffffff" strokeWidth="4" />
            ))}
          </svg>
        ) : (
          <svg className="boat-trip-boat" viewBox="0 0 120 100" width="120" height="100">
            <title>{ko.islands.boat}</title>
            <polygon points="58,8 58,62 100,62" fill="#ffffff" stroke="#c9dbe6" strokeWidth="2" />
            <polygon points="54,14 54,62 22,62" fill="#ffe7f0" stroke="#c9dbe6" strokeWidth="2" />
            <rect x="54" y="6" width="5" height="60" rx="2" fill="#c98a5c" />
            <rect
              x="56"
              y="2"
              width="16"
              height="9"
              rx="2"
              fill={to === 3 ? '#ffd84d' : to === 2 ? '#4fc3ff' : '#ff7fa8'}
            />
            <path d="M10 64 H110 L96 88 Q60 96 24 88 Z" fill="#ff8a5c" />
            <rect x="14" y="68" width="92" height="5" rx="2" fill="#ffd23f" />
            <rect x="18" y="76" width="84" height="5" rx="2" fill="#4fc3ff" />
          </svg>
        )}
        <div className="boat-trip-waves" />
      </div>
      {/* the whale: tap it and it spouts (a tiny game while sailing; it never changes anything) */}
      <button
        type="button"
        className="boat-trip-whale"
        data-testid="boat-whale"
        aria-label={ko.islands.whaleTap}
        onClick={() => setSpouts((n) => n + 1)}
      >
        {spouts > 0 && <span key={spouts} className="boat-trip-spout" aria-hidden="true" />}
        <svg viewBox="0 0 120 70" width="110" height="64" aria-hidden="true">
          <title>{ko.islands.whale}</title>
          <path d="M6 40 Q10 12 56 12 Q100 12 104 40 Q100 60 56 60 Q14 60 6 40 Z" fill="#6c8fe6" />
          <path d="M14 44 Q56 66 98 44 Q90 58 56 58 Q24 58 14 44 Z" fill="#dfe9ff" />
          <path d="M100 34 Q114 18 118 22 Q112 32 104 40 Z" fill="#6c8fe6" />
          <path d="M100 40 Q116 52 116 58 Q106 52 100 44 Z" fill="#6c8fe6" />
          <circle cx="30" cy="32" r="4" fill="#ffffff" />
          <circle cx="30.8" cy="32.6" r="2.2" fill="#3b3355" />
          <path d="M18 44 Q26 48 34 44" stroke="#3b3355" strokeWidth="2" fill="none" strokeLinecap="round" />
          <circle cx="40" cy="40" r="3" fill="#ffb3c7" />
        </svg>
      </button>
      {arrived && !reducedMotion && (
        <div className="boat-trip-confetti" aria-hidden="true">
          {Array.from({ length: 24 }, (_, i) => (
            <i
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed decorative pieces
              key={i}
              style={{
                left: `${(i * 41) % 100}%`,
                background: ['#ff7fa8', '#ffd84d', '#3ddc97', '#4a9fe0', '#b18cff'][i % 5],
                animationDelay: `${(i % 6) * 0.05}s`,
              }}
            />
          ))}
        </div>
      )}
      <p className="boat-trip-text">
        {arrived
          ? fmt(ko.islands.arrived, { name })
          : `${dive ? ko.islands.diving : ko.islands.sailing} → ${name}`}
      </p>
      <button type="button" className="pill boat-trip-skip" data-testid="boat-skip" onClick={end}>
        {ko.islands.skip}
      </button>
      <span className="sr-only">{fmt(ko.islands.arrived, { name })}</span>
    </div>
  );
}
