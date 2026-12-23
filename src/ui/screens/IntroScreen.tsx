/**
 * Getting ready (D102): the last card before a game. Number step, map and the game's three badges are picked and
 * seen here, big, instead of all being crowded onto the island card.
 */

import { useStore } from 'zustand';
import type { GameStore } from '../../application/stores/game';
import { stageBadges } from '../../domain/badges';
import { PLAYABLE, STAGE_STEP_CAP } from '../../domain/stage/types';
import { fmt, ko } from '../../i18n/ko';
import { Button } from '../components/Button';
import { SpeakButton } from '../components/SpeakButton';
import { StepPicker } from '../components/StepPicker';
import { MapRow } from '../hud/MapRow';
import { Icon } from '../icons/Icon';

export function IntroScreen({ store }: { store: GameStore }) {
  const selected = useStore(store, (s) => s.selected);
  const owned = useStore(store, (s) => s.profile?.badges);
  const step = useStore(store, (s) => s.profile?.settings.numberStep ?? 1);
  const name = ko.stages[selected].name;
  const playable = PLAYABLE.includes(selected);
  return (
    <div className="screen-center intro-back" data-testid="intro">
      <div className="card intro-card">
        <div className="flex items-center justify-between gap-3">
          <h2 className="title">{name}</h2>
          <SpeakButton text={name} />
        </div>
        <StepPicker store={store} />
        {/* the dial is on ④/⑤ but this stage is built for up to ③: say so instead of surprising the child */}
        {playable && step > STAGE_STEP_CAP[selected] && (
          <p className="tag step-cap" data-testid="step-cap">
            {fmt(ko.hub.stepCap, { n: STAGE_STEP_CAP[selected] })}
          </p>
        )}
        <MapRow store={store} stage={selected} />
        <ul className="badge-row" aria-label={ko.badges.title} data-testid="badges">
          {stageBadges(owned ?? [], selected).map((b) => (
            <li key={b.id} className={b.owned ? 'badge badge-on' : 'badge'} data-owned={b.owned}>
              <span aria-hidden="true">{b.owned ? <Icon e={ko.badges.icons[b.kind]} /> : '○'}</span>
              {b.kind === 'special' ? ko.badges.special[selected] : ko.badges.kinds[b.kind]}
              {!b.owned && <span className="sr-only"> ({ko.badges.locked})</span>}
            </li>
          ))}
        </ul>
        <div className="intro-keys">
          <Button onClick={() => store.getState().go('hub')}>{ko.intro.back}</Button>
          {playable ? (
            <Button tone="primary" big autoFocus data-testid="go" onClick={() => store.getState().restart()}>
              {ko.intro.go}
            </Button>
          ) : (
            <p className="text-2xl font-bold">{ko.hub.soon}</p>
          )}
        </div>
      </div>
    </div>
  );
}
