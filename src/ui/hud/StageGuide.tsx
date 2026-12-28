/**
 * Story + guidance bits a stage can ask for through its HUD view (escape room uses all three):
 * - SayBubble: the monster friend's line (big text, read aloud on-device when allowed; tap to tuck it away).
 * - RoomCut: an iris wipe with a big room title while the camera swoops into a new room.
 * - StepGuide: three icon chips — find → think → pick — with the current one lit.
 */

import { useEffect, useRef, useState } from 'react';
import { fmt, ko } from '../../i18n/ko';
import { speak } from '../../infra/tts/tts';
import type { HudView } from '../../stages/_shared/module';
import { GemIcon } from '../components/GemIcon';
import { SpeakButton } from '../components/SpeakButton';
import { Icon } from '../icons/Icon';
import { Digits } from '../question/GoalTiles';

export function SayBubble({ say, voice }: { say: NonNullable<HudView['say']>; voice: boolean }) {
  const [small, setSmall] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new key re-says the same text (e.g. a second "try again")
  useEffect(() => {
    setSmall(false);
    if (voice) speak(say.text);
    const id = window.setTimeout(() => setSmall(true), 7000);
    return () => window.clearTimeout(id);
  }, [say.key, say.text, voice]);
  return (
    <button
      type="button"
      className={`say-bubble ${small ? 'say-small' : ''}`}
      data-testid="say"
      onClick={() => setSmall((v) => !v)}
      aria-live="polite"
    >
      <span className="say-face" aria-hidden="true">
        <i />
        <i />
      </span>
      <span className="say-text">{say.text}</span>
    </button>
  );
}

/** A story in the goal box: short lines with the numbers in their place colours, read aloud when it is new. */
export function StoryCard({ story, voice }: { story: NonNullable<HudView['story']>; voice: boolean }) {
  const text = story.lines.join(' ');
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new key is a new story even with the same words
  useEffect(() => {
    if (voice) speak(text);
  }, [story.key, text, voice]);
  return (
    <div className="story-card" data-testid="story">
      <div>
        {story.lines.map((line) => (
          <p key={line}>
            {line.split(/(\d+)/).map((t, i) =>
              // biome-ignore lint/suspicious/noArrayIndexKey: parts of one fixed line
              /^\d+$/.test(t) ? <Digits key={i} text={t} /> : t,
            )}
          </p>
        ))}
      </div>
      <SpeakButton text={text} />
    </div>
  );
}

export function RoomCut({
  cut,
  map,
  onDone,
}: {
  cut: NonNullable<HudView['cut']>;
  /** The map's name and mission, when this title opens the round. */
  map: { n: number; name: string; icon: string; mission: string } | null;
  onDone(): void;
}) {
  const [first] = useState(map);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => () => done.current(), []);
  return (
    <div className="room-cut" data-testid="room-cut" aria-live="assertive">
      <div className="room-cut-iris" />
      <p className="room-cut-title">
        {cut.title}
        {first && (
          <small>
            {first.icon} {fmt(ko.maps.cut, { n: first.n, name: first.name })} · {first.mission}
          </small>
        )}
      </p>
    </div>
  );
}

const STEP_ICONS = ['🔍', '🤔', '🔒'] as const;

export function StepGuide({ steps }: { steps: NonNullable<HudView['steps']> }) {
  return (
    <ol className="step-guide" data-testid="steps" aria-label={ko.escape.steps.join(' → ')}>
      {ko.escape.steps.map((name, i) => {
        const done = i < steps.at && !(i === 1 && steps.at === 2);
        const now = i === steps.at || (i === 1 && steps.at === 2);
        return (
          <li key={name} className={`step ${now ? 'step-now' : ''} ${done ? 'step-done' : ''}`}>
            <span aria-hidden="true">{done ? '✓' : <Icon e={STEP_ICONS[i] ?? '🔍'} />}</span>
            {name}
            {i === 0 && (
              <b className="step-count">
                {steps.found}/{steps.need}
              </b>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Mini race track under the goal: my kart, the rivals, the gems to collect and the flag. */
export function RaceBar({ race }: { race: NonNullable<HudView['race']> }) {
  const at = (pos: number) => `${Math.min(100, (pos / race.length) * 100)}%`;
  return (
    <div
      className="race-bar"
      data-testid="race-bar"
      role="img"
      aria-label={fmt(ko.race.place, { n: race.place })}
    >
      <span className="race-place">{fmt(ko.race.place, { n: race.place })}</span>
      <span className="race-track">
        {race.stars.map((sq) => (
          <span key={sq} className="race-star" style={{ left: at(sq) }}>
            <GemIcon />
          </span>
        ))}
        {race.rivals.map((pos, i) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: the two rivals keep their order
            key={i}
            className="race-dot race-rival"
            style={{ left: at(pos) }}
          >
            <Icon e={i === 0 ? '🚀' : '☁'} />
          </span>
        ))}
        <span className="race-dot race-me" style={{ left: at(race.me) }}>
          <Icon e="🏎" />
        </span>
        <span className="race-flag">
          <Icon e="🏁" />
        </span>
      </span>
      {race.fuel !== undefined && (
        <span className={`race-fuel${race.fuel < 0.25 ? ' race-fuel-low' : ''}`} aria-hidden="true">
          <Icon e="⚡" />
          <span className="race-fuel-bar">
            <span className="race-fuel-fill" style={{ width: `${Math.round(race.fuel * 100)}%` }} />
          </span>
        </span>
      )}
    </div>
  );
}
