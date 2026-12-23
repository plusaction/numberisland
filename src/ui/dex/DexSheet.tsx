/**
 * 📖 괴물 도감 (V3 3.1): the 60 guests, three per stage, grouped by island. Met guests show in colour,
 * the rest as a silhouette with how many more rounds of their stage meet them — a plain fixed path, no
 * luck, nothing that closes or runs out (P2, expectation ethics). Picking a card shows it big; a guest of a
 * stage the child can reach has a "놀러 가기" key that picks that stage on the island.
 */

import { useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import type { GameStore } from '../../application/stores/game';
import { DEX, type DexEntry, dexOpen, dexRoundsFor, isDexOpen } from '../../domain/dex/dex';
import { islandOpen } from '../../domain/islands';
import { ISLAND_IDS, ISLAND_STAGES, islandOf } from '../../domain/stage/types';
import { fmt, ko } from '../../i18n/ko';
import { audio } from '../../infra/audio/audio';
import { Button } from '../components/Button';
import { useSheetKeys } from '../components/useSheetKeys';
import { Icon } from '../icons/Icon';
import { DexPortrait } from './DexPortrait';
import { dexName } from './names';

export function DexSheet({
  store,
  onClose,
  onPlay = onClose,
}: {
  store: GameStore;
  onClose(): void;
  /** "놀러 가기": straight to the island with that game picked. */
  onPlay?(): void;
}) {
  const profile = useStore(store, (s) => s.profile);
  const sheet = useRef<HTMLElement | null>(null);
  const closeKey = useRef<HTMLButtonElement | null>(null);
  const met = profile ? dexOpen(profile.stageStats) : [];
  // the newest friend met is shown first; with none yet, the very first guest (as a silhouette)
  const [pick, setPick] = useState<DexEntry>(() => met.at(-1) ?? (DEX[0] as DexEntry));
  useEffect(() => {
    closeKey.current?.focus({ preventScroll: true });
  }, []);
  useSheetKeys(sheet, onClose);
  if (!profile) return null;
  const stats = profile.stageStats;
  const open = isDexOpen(pick, stats);
  const plays = stats[pick.stage]?.plays ?? 0;
  const toThis = dexRoundsFor(pick, plays);
  const reachable = islandOpen(profile, islandOf(pick.stage));
  const goPlay = () => {
    const isl = islandOf(pick.stage);
    if (islandOf(store.getState().selected) !== isl) store.getState().sail(isl);
    store.getState().select(pick.stage);
    audio.play('ui.tap');
    onPlay();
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
        aria-label={ko.dex.title}
        data-testid="dex"
        data-met={met.length}
      >
        <header className="dex-head">
          <h2 className="stage-name">
            <Icon e="📖" /> {ko.dex.title}
          </h2>
          <span className="pill dex-count" data-testid="dex-count">
            {met.length === DEX.length
              ? ko.dex.allMet
              : fmt(ko.dex.count, { n: met.length, all: DEX.length })}
          </span>
        </header>
        <div className="dex-detail" data-testid="dex-detail" data-open={open || undefined}>
          <DexPortrait entry={pick} open={open} size={112} />
          <div className="dex-detail-text">
            <p className="dex-name">{open ? fmt(ko.dex.hello, { name: dexName(pick) }) : '?'}</p>
            <p className="dex-where">{fmt(ko.dex.where, { stage: ko.stages[pick.stage].name })}</p>
            {!open && <p className="dex-left">{fmt(ko.dex.locked, { n: toThis })}</p>}
            {reachable && (
              <Button onClick={goPlay} data-testid="dex-go" className="mt-2">
                {ko.dex.go} ▶
              </Button>
            )}
          </div>
        </div>
        <div className="dex-shelf">
          {ISLAND_IDS.map((isl) => (
            <section key={isl} className="dex-island" aria-label={ko.islands.names[isl - 1]}>
              <h3 className="dex-island-name">
                <Icon e={ko.islands.icons[isl - 1] ?? '🏝'} /> {ko.islands.names[isl - 1]}
              </h3>
              <div className="dex-families">
                {ISLAND_STAGES[isl].map((stage) => (
                  <div key={stage} className="dex-family" data-stage={stage}>
                    {DEX.filter((e) => e.stage === stage).map((e) => {
                      const on = isDexOpen(e, stats);
                      return (
                        <button
                          key={e.id}
                          type="button"
                          className="dex-card"
                          data-testid="dex-card"
                          data-id={e.id}
                          data-open={on || undefined}
                          aria-pressed={pick.id === e.id}
                          aria-label={on ? dexName(e) : `? ${ko.stages[stage].name}`}
                          onClick={() => {
                            setPick(e);
                            audio.play('ui.tap');
                          }}
                        >
                          <DexPortrait entry={e} open={on} size={54} />
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
        <div className="mt-3 flex justify-center">
          <Button tone="primary" ref={closeKey} onClick={onClose} data-testid="dex-close">
            {ko.dex.close}
          </Button>
        </div>
      </section>
    </div>
  );
}
