/**
 * 🎒 내 가방 (V3 3.2): the child's bag with six hooks, over a shelf of all forty keyrings. Pressing an owned one
 * hangs it on the bag, pressing it again puts it back on the shelf; it is never lost (P2). The ones still to come
 * are silhouettes that say how many more badges open them — a fixed path, no luck, nothing that runs out.
 */

import { useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import type { GameStore } from '../../application/stores/game';
import { BALANCE } from '../../domain/balance';
import {
  badgesToKeyring,
  KEYRINGS,
  type Keyring,
  keyringsOpen,
  keyringsWorn,
  toggleKeyring,
} from '../../domain/keyrings';
import { fmt, ko } from '../../i18n/ko';
import { audio } from '../../infra/audio/audio';
import { Button } from '../components/Button';
import { useSheetKeys } from '../components/useSheetKeys';
import { Icon } from '../icons/Icon';
import { KeyringIcon } from './KeyringIcon';

/** "숫자 블록 7" (a digit block is called by its digit, the others are counted from 1). */
const nameOf = (r: Keyring) =>
  fmt(ko.bag.name, { group: ko.bag.groups[r.group], n: r.group === 'num' ? r.n : r.n + 1 });

const SLOTS = Array.from({ length: BALANCE.keyrings.slots }, (_, i) => i);

export function BagSheet({ store, onClose }: { store: GameStore; onClose(): void }) {
  const profile = useStore(store, (s) => s.profile);
  const sheet = useRef<HTMLElement | null>(null);
  const closeKey = useRef<HTMLButtonElement | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  useEffect(() => {
    closeKey.current?.focus({ preventScroll: true });
  }, []);
  useSheetKeys(sheet, onClose);
  if (!profile) return null;
  const badges = profile.badges.length;
  const owned = keyringsOpen(badges);
  const worn = keyringsWorn(profile.keyringsOn, badges);
  const press = (r: Keyring) => {
    const { on, did } = toggleKeyring(profile.keyringsOn, r.id, badges);
    if (did === 'on' || did === 'off') store.getState().setProfile({ ...profile, keyringsOn: on });
    audio.play(did === 'on' ? 'star' : 'ui.tap');
    setSaid(did === 'locked' ? fmt(ko.bag.left, { n: badgesToKeyring(r.id, badges) }) : ko.bag[did]);
  };
  return (
    <div
      className="sheet-back"
      role="presentation"
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <section
        ref={sheet}
        className="sheet dex-sheet card"
        role="dialog"
        aria-modal="true"
        aria-label={ko.bag.title}
        data-testid="bag"
        data-owned={owned.length}
        data-worn={worn.length}
      >
        <header className="dex-head">
          <h2 className="stage-name">
            <Icon e="🎒" /> {ko.bag.title}
          </h2>
          <span className="pill dex-count" data-testid="bag-count">
            {owned.length === KEYRINGS.length
              ? ko.bag.allGot
              : fmt(ko.bag.count, { n: owned.length, all: KEYRINGS.length })}
          </span>
        </header>
        <div className="bag-view">
          <BagArt />
          <div className="bag-slots">
            {SLOTS.map((i) => {
              const r = worn[i];
              return r ? (
                <button
                  key={r.id}
                  type="button"
                  className="bag-slot"
                  data-testid="bag-slot"
                  data-id={r.id}
                  aria-label={nameOf(r)}
                  aria-pressed="true"
                  onClick={() => {
                    press(r);
                    // the pressed charm is gone from the bag: keep the keyboard inside the sheet
                    closeKey.current?.focus({ preventScroll: true });
                  }}
                >
                  <KeyringIcon ring={r} />
                </button>
              ) : (
                <span key={`free-${i}`} className="bag-slot" role="img" aria-label={ko.bag.empty}>
                  <span className="bag-hook" />
                </span>
              );
            })}
          </div>
        </div>
        <p className="bag-say" role="status" data-testid="bag-say">
          {said ?? (owned.length ? ko.bag.pick : ko.bag.hint)}
        </p>
        <div className="bag-shelf">
          {KEYRINGS.map((r) => {
            const on = owned.includes(r);
            return (
              <button
                key={r.id}
                type="button"
                className="bag-card"
                data-testid="bag-card"
                data-id={r.id}
                data-open={on || undefined}
                aria-pressed={worn.includes(r)}
                aria-label={on ? nameOf(r) : `? ${nameOf(r)}`}
                onClick={() => press(r)}
              >
                <KeyringIcon ring={r} open={on} />
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex justify-center">
          <Button tone="primary" ref={closeKey} onClick={onClose} data-testid="bag-close">
            {ko.bag.close}
          </Button>
        </div>
      </section>
    </div>
  );
}

/** The bag itself: a chubby school bag with a strap across the front for the hooks. */
function BagArt() {
  const line = { stroke: '#1b3550', strokeWidth: 4, strokeLinejoin: 'round' as const };
  return (
    <svg viewBox="0 0 230 125" aria-hidden="true">
      <path d="M88 26V16Q88 5 99 5H131Q142 5 142 16V26" fill="none" stroke="#1b3550" strokeWidth="11" />
      <path d="M88 26V16Q88 5 99 5H131Q142 5 142 16V26" fill="none" stroke="#ff9a76" strokeWidth="4" />
      <path
        d="M6 48Q6 16 40 16H190Q224 16 224 48V100Q224 121 200 121H30Q6 121 6 100z"
        fill="#5cc4e8"
        {...line}
      />
      <path
        d="M8 104V100Q8 119 30 119H200Q222 119 222 100V104Q218 112 200 112H30Q12 112 8 104z"
        fill="#3a9fc6"
      />
      <path d="M6 48Q6 16 40 16H190Q224 16 224 48V50Q224 56 216 56H14Q6 56 6 50z" fill="#ff8f70" {...line} />
      <path d="M20 34Q24 23 42 23H120" fill="none" stroke="#ffd0bf" strokeWidth="5" strokeLinecap="round" />
      <rect x="103" y="36" width="24" height="12" rx="5" fill="#ffd45e" {...line} strokeWidth={3} />
    </svg>
  );
}
