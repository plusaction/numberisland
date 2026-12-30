/**
 * The friend with a favour (v4.0): a picture bubble over its head on the island — which game, how many rounds —
 * and, when the child's friend stands beside it, its card. Pictures first, one short line, read aloud.
 */
import { useEffect, useRef, useState } from 'react';
import { DEX } from '../../domain/dex/dex';
import type { FavorNow } from '../../domain/favors';
import type { StageId } from '../../domain/stage/types';
import { fmt, ko } from '../../i18n/ko';
import { audio } from '../../infra/audio/audio';
import { speak } from '../../infra/tts/tts';
import { Button } from '../components/Button';
import { SpeakButton } from '../components/SpeakButton';
import { DexPortrait } from '../dex/DexPortrait';
import { dexName } from '../dex/names';
import { Icon, ThingIcon } from '../icons/Icon';
import './favor.css';

const GAME: Record<StageId, string> = {
  bomb: '💣',
  zombie: '🎯',
  fishing: '🎣',
  slime: '🫧',
  escape: '🔓',
  pizza: '🍕',
  cardbattle: '🃏',
  race: '🏎',
  frog: '🐸',
  scale: '⚖',
  fruit: '🛒',
  bubble: '🫧',
  train: '🚂',
  bee: '🐝',
  castle: '🏰',
  rocket: '🚀',
  elevator: '🏢',
  coins: '💰',
  kangaroo: '🦘',
  parcel: '📦',
  octopus: '🐙',
  shells: '🐚',
  shoal: '🐠',
  submarine: '🤿',
};

/** The game's picture once per round, ticked when it is played. */
function Rounds({ now }: { now: FavorNow }) {
  return (
    <span className="favor-rounds">
      {Array.from({ length: now.rounds }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a fixed row
        <span key={i} className="favor-round" data-done={i < now.played || undefined}>
          <Icon e={GAME[now.favor.stage]} />
        </span>
      ))}
    </span>
  );
}

export function Favor({
  now,
  near,
  hidden,
  where,
  onCall,
  onPlay,
  onTake,
}: {
  now: FavorNow;
  /** The child's friend stands beside it (or is on its way): the card is up instead of the bubble. */
  near: boolean;
  /** A sheet is open over the island. */
  hidden: boolean;
  /** Where its head is on the screen (−1…1), asked every frame. */
  where(): { x: number; y: number; behind: boolean } | null;
  onCall(): void;
  onPlay(): void;
  onTake(): void;
}) {
  const bubble = useRef<HTMLButtonElement | null>(null);
  const find = useRef(where);
  find.current = where;
  const { favor, ready } = now;
  const entry = DEX.find((e) => e.stage === favor.stage && e.k === favor.guest);
  const text = `${ready ? ko.favors.ready : `${ko.favors.wants[favor.id]}. `}${
    ready ? '' : fmt(ko.favors.play, { name: ko.stages[favor.stage].name, n: now.rounds })
  }`;

  // the bubble rides over the friend's head; off the screen it waits at the edge, so it can always be found
  useEffect(() => {
    if (near || hidden) return;
    let id = 0;
    let n = 0;
    let card: DOMRect | null = null;
    let asked = false;
    let dock = 0;
    let wide = 0;
    let tall = 0;
    const follow = () => {
      id = requestAnimationFrame(follow);
      const el = bubble.current;
      const at = find.current();
      if (!el) return;
      // never over the card of the place the child stands at, and out of the way while a card asks something
      if (n++ % 12 === 0) {
        dock = document.querySelector('.hub-dock')?.getBoundingClientRect().right ?? 0;
        card = document.querySelector('.hub-card')?.getBoundingClientRect() ?? null;
        asked = document.querySelector('.rest-card') !== null;
        wide = el.offsetWidth;
        tall = el.offsetHeight;
      }
      el.style.visibility = at && !asked ? 'visible' : 'hidden';
      if (!at || asked) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const half = wide / 2 + 8;
      const x = ((at.behind ? -at.x : at.x) * 0.5 + 0.5) * w;
      const y = (0.5 - at.y * 0.5) * h;
      const cx = Math.min(w - half, Math.max(dock + 6 + half, x));
      const foot = card && cx + half > card.left ? card.top - 16 : h - 24;
      const cy = Math.max(tall + 84, Math.min(foot, y));
      el.style.transform = `translate(${Math.round(cx)}px, ${Math.round(cy)}px) translate(-50%, -100%)`;
      // at the edge the tail turns to where the friend is
      const way = Math.atan2(y - (cy - tall / 2), x - cx);
      const [kx, ky] = [Math.cos(way), Math.sin(way)];
      const flat = Math.abs(kx) > Math.abs(ky); // on a side of the bubble, clear of its round corners
      el.style.setProperty('--way-x', `${flat ? 50 + Math.sign(kx) * 50 : 50 + kx * 30}%`);
      el.style.setProperty('--way-y', `${flat ? 50 + ky * 30 : 50 + Math.sign(ky) * 50}%`);
      el.style.setProperty('--way', `${(flat ? (kx > 0 ? 0 : 180) : ky > 0 ? 90 : 270) - 45}deg`);
      el.dataset.edge = String(Math.abs(cx - x) > 2 || Math.abs(cy - y) > 2);
    };
    follow();
    return () => cancelAnimationFrame(id);
  }, [near, hidden]);

  // just thanked: the next friend's words wait until the child comes over to it
  const [met, setMet] = useState(favor.id);
  useEffect(() => {
    if (!near) setMet(favor.id);
  }, [near, favor.id]);
  const later = near && met !== favor.id;

  // said once when the child comes over
  useEffect(() => {
    if (!near || hidden || later) return;
    audio.play(ready ? 'star' : 'ui.tap');
    speak(text);
  }, [near, hidden, later, ready, text]);

  if (hidden || later) return null;
  if (!near)
    return (
      <button
        type="button"
        ref={bubble}
        className="favor-bubble"
        data-testid="favor-bubble"
        data-ready={ready || undefined}
        aria-label={`${ko.favors.asks}: ${text}`}
        onClick={onCall}
      >
        {ready ? <Icon e="🎁" /> : <Rounds now={now} />}
      </button>
    );
  return (
    <section
      className="hub-card card favor-card"
      aria-live="polite"
      data-testid="favor-card"
      data-favor={favor.id}
      data-ready={ready}
    >
      <div className="card-head flex items-center gap-3">
        {entry && <DexPortrait entry={entry} open size={84} />}
        <div className="grow">
          <p className="favor-name">{entry ? dexName(entry) : ''}</p>
          <h2 className="favor-says">{ready ? ko.favors.ready : ko.favors.wants[favor.id]}</h2>
        </div>
        <SpeakButton text={text} />
      </div>
      <div className="favor-ask">
        <Rounds now={now} />
        {/* what these rounds are for: the picture says it, no words (v4.1) */}
        <svg className="favor-to" viewBox="0 0 32 24" aria-hidden="true" focusable="false">
          <path d="M3 9h14V3l12 9-12 9v-6H3z" />
        </svg>
        <span
          className="favor-thing"
          data-testid="favor-thing"
          role="img"
          aria-label={ko.favors.things[favor.id]}
        >
          <ThingIcon id={favor.id} />
        </span>
      </div>
      <Button
        tone="primary"
        big
        autoFocus
        className="card-start"
        data-testid={ready ? 'favor-take' : 'favor-play'}
        onClick={ready ? onTake : onPlay}
      >
        {ready ? ko.favors.take : ko.favors.go}
      </Button>
    </section>
  );
}
