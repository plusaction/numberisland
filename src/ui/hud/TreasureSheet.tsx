/**
 * 🎁 내 보물: everything the child has collected behind one key (D102). The island itself keeps only what is needed
 * to pick a game and start; the tree, the dex and the bag are three big tiles here, with what comes next below.
 */

import { useEffect, useRef } from 'react';
import { useStore } from 'zustand';
import type { GameStore } from '../../application/stores/game';
import { BALANCE } from '../../domain/balance';
import { DEX, dexOpen } from '../../domain/dex/dex';
import { festivalDue, nextFestival } from '../../domain/festival';
import { KEYRINGS, keyringsOpen } from '../../domain/keyrings';
import { DECOR, decorOpen, nextDecorAt } from '../../domain/meta';
import { rankFor } from '../../domain/progression/progression';
import { islandOf } from '../../domain/stage/types';
import { giftStands } from '../../domain/tomorrow';
import { fmt, ko } from '../../i18n/ko';
import { Button } from '../components/Button';
import { GemIcon } from '../components/GemIcon';
import { ProgressBar } from '../components/ProgressBar';
import { useSheetKeys } from '../components/useSheetKeys';
import { Icon } from '../icons/Icon';
import { mapName } from '../mapName';

export type TreasureId = 'tree' | 'dex' | 'bag' | 'festival';

export function TreasureSheet({
  store,
  treeSays,
  growth,
  from,
  onPick,
  onClose,
}: {
  store: GameStore;
  /** The number tree in two words ("꽃 3"). */
  treeSays: string;
  /** One digit per skill, 0 bud … 3 fruit. */
  growth: string;
  /** Coming back from one of its sheets: that tile has the focus again. */
  from: TreasureId | null;
  onPick(id: TreasureId): void;
  onClose(): void;
}) {
  const profile = useStore(store, (s) => s.profile);
  const sheet = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const at = from ? `[data-testid=open-${from}]` : '[data-testid=treasure-close]';
    sheet.current?.querySelector<HTMLButtonElement>(at)?.focus({ preventScroll: true });
  }, [from]);
  useSheetKeys(sheet, onClose);
  const island = useStore(store, (s) => islandOf(s.selected));
  if (!profile) return null;
  const fest = nextFestival(profile, island);
  const rank = rankFor(profile.trophies.total);
  const nextNeed = BALANCE.ranks[rank + 1];
  const decorNext = nextDecorAt(profile.economy.coins);
  const decorId = DECOR[decorOpen(profile.economy.coins)];
  const gift = profile.gift && giftStands(profile) ? mapName(profile.gift) : '';
  const tiles: [TreasureId, string, string, string][] = [
    ['tree', '🌳', ko.tree.open, treeSays],
    ['dex', '📖', ko.dex.open, fmt(ko.dex.count, { n: dexOpen(profile.stageStats).length, all: DEX.length })],
    [
      'bag',
      '🎒',
      ko.bag.open,
      fmt(ko.bag.count, { n: keyringsOpen(profile.badges.length).length, all: KEYRINGS.length }),
    ],
    [
      'festival',
      '🎆',
      ko.festival.title,
      festivalDue(profile, island)
        ? ko.festival.start
        : fest
          ? fmt(ko.festival.orbs, { n: fest.orbs, at: fest.at })
          : ko.festival.all,
    ],
  ];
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
        aria-label={ko.treasure.title}
        data-testid="treasure"
      >
        <h2 className="stage-name">{ko.treasure.title}</h2>
        <div className="treasure-tiles">
          {tiles.map(([id, icon, name, says]) => (
            <button
              key={id}
              type="button"
              className="treasure-tile"
              data-testid={`open-${id}`}
              data-growth={id === 'tree' ? growth : undefined}
              onClick={() => onPick(id)}
            >
              <span className="treasure-icon" aria-hidden="true">
                <Icon e={icon} />
              </span>
              <span className="treasure-name">{name}</span>
              <span className="treasure-says">{says}</span>
            </button>
          ))}
        </div>
        <ul className="treasure-next">
          {nextNeed !== undefined && (
            <li data-testid="next-reward">
              <Icon e="🏆" /> {ko.ranks[rank]}
              <ProgressBar value={profile.trophies.total} max={nextNeed} label={ko.hub.nextReward} />
              {ko.ranks[rank + 1]}
            </li>
          )}
          <li data-testid="decor-next">
            <GemIcon />
            {decorNext !== null && decorId
              ? fmt(ko.decor.next, { n: decorNext, name: ko.decor.names[decorId] })
              : ko.decor.all}
          </li>
          {gift && (
            <li data-testid="tomorrow">
              <Icon e="🎁" /> {fmt(ko.tomorrow.pill, { name: gift })}
            </li>
          )}
          {profile.stamps.length > 0 && (
            <li data-testid="stamps">
              <Icon e="🧭" /> {fmt(ko.daily.stamps, { n: profile.stamps.length })}
            </li>
          )}
        </ul>
        <div className="sheet-foot">
          <Button tone="primary" onClick={onClose} data-testid="treasure-close">
            {ko.dex.close}
          </Button>
        </div>
      </section>
    </div>
  );
}
