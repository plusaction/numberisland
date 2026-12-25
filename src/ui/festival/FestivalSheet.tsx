/**
 * 🎆 숫자 축제 (V3 3.5): the orbs of the island the child is on, and its three festivals. An opened one can be put
 * on the island and taken off again at any time; one to come says how many orbs are left (no date, no countdown).
 */

import { useEffect, useRef } from 'react';
import { useStore } from 'zustand';
import type { GameStore } from '../../application/stores/game';
import { BALANCE } from '../../domain/balance';
import { festivalDue, nextFestival, orbsOf, SEASONS, seasonWorn, wearSeason } from '../../domain/festival';
import { islandOf } from '../../domain/stage/types';
import { fmt, ko } from '../../i18n/ko';
import { audio } from '../../infra/audio/audio';
import { Button } from '../components/Button';
import { useSheetKeys } from '../components/useSheetKeys';
import { Icon } from '../icons/Icon';

export const SEASON_ICON = { spring: '🌸', autumn: '🍁', winter: '⛄' } as const;

export function FestivalSheet({
  store,
  onClose,
  onHold,
}: {
  store: GameStore;
  onClose(): void;
  /** Enough orbs: hold the waiting festival now (the sheet makes room for the fireworks). */
  onHold(): void;
}) {
  const profile = useStore(store, (s) => s.profile);
  const island = useStore(store, (s) => islandOf(s.selected));
  const sheet = useRef<HTMLElement | null>(null);
  useEffect(() => {
    sheet.current?.querySelector<HTMLButtonElement>('[data-testid=festival-close]')?.focus({
      preventScroll: true,
    });
  }, []);
  useSheetKeys(sheet, onClose);
  if (!profile) return null;
  const orbs = orbsOf(profile, island);
  const next = nextFestival(profile, island);
  const worn = seasonWorn(profile, island);
  const held = profile.festivals[island].held;
  const marks = BALANCE.orbs.festivalAt[island];
  // the row shows the orbs of the chapter's current step only, so it starts anew after every festival
  const from = next ? (marks[marks.indexOf(next.at) - 1] ?? 0) : 0;
  return (
    <div
      className="sheet-back"
      role="presentation"
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <section
        ref={sheet}
        className="sheet treasure card"
        role="dialog"
        aria-modal="true"
        aria-label={ko.festival.title}
        data-testid="festival"
        data-orbs={orbs}
        data-held={held}
        data-worn={worn ?? ''}
      >
        <h2 className="stage-name">
          <Icon e="🎆" /> {ko.festival.title} · {ko.islands.names[island - 1]}
        </h2>
        {next ? (
          <div className="orb-row" role="img" aria-label={fmt(ko.festival.orbs, { n: orbs, at: next.at })}>
            {Array.from({ length: next.at - from }, (_, i) => from + i + 1).map((n) => (
              <span key={n} className={n <= orbs ? 'orb orb-on' : 'orb'}>
                {n}
              </span>
            ))}
          </div>
        ) : (
          <p className="treasure-name mt-2">{held < SEASONS.length ? ko.festival.ready : ko.festival.all}</p>
        )}
        <div className="treasure-tiles three">
          {SEASONS.map((s, i) => {
            const open = i < held;
            const waiting = festivalDue(profile, island) === s;
            return (
              <button
                key={s}
                type="button"
                className="treasure-tile season-tile"
                data-testid={`season-${s}`}
                data-open={open}
                aria-pressed={open ? worn === s : undefined}
                aria-disabled={!open && !waiting}
                onClick={() => {
                  if (waiting) onHold();
                  if (!open) return;
                  audio.play(worn === s ? 'ui.tap' : 'star');
                  store.getState().setProfile(wearSeason(profile, island, s));
                }}
              >
                <span
                  className={open || waiting ? 'treasure-icon' : 'treasure-icon season-shut'}
                  aria-hidden="true"
                >
                  <Icon e={SEASON_ICON[s]} />
                </span>
                <span className="treasure-name">{ko.festival.names[s]}</span>
                <span className="treasure-says">
                  {open
                    ? worn === s
                      ? ko.festival.take
                      : ko.festival.wear
                    : waiting
                      ? ko.festival.start
                      : (marks[i] ?? 0) <= orbs
                        ? ko.festival.soon // its orbs are here; the festivals are held one after the other
                        : fmt(ko.festival.left, { n: (marks[i] ?? 0) - orbs })}
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-center text-xl font-bold">
          <Icon e="⭐" /> {ko.festival.hint}
        </p>
        <div className="sheet-foot">
          <Button tone="primary" onClick={onClose} data-testid="festival-close">
            {ko.dex.close}
          </Button>
        </div>
      </section>
    </div>
  );
}
