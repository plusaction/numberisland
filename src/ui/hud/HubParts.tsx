/** Small pieces of the island screen: a big key on the left edge, and a card that asks one thing. */
import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { ko } from '../../i18n/ko';
import { Button } from '../components/Button';
import { Icon } from '../icons/Icon';

/** One big key at the island's left edge: a picture, a word or two, and a small count when there is one. */
export function DockKey({
  icon,
  label,
  says = '',
  ...rest
}: {
  icon: string;
  label: string;
  says?: string;
  ref?: Ref<HTMLButtonElement>;
} & ButtonHTMLAttributes<HTMLButtonElement> &
  Record<`data-${string}`, unknown>) {
  return (
    <button type="button" className="dock-key" {...rest}>
      <span className="dock-icon" aria-hidden="true">
        <Icon e={icon} />
      </span>
      <span className="dock-label">{label}</span>
      {says && <span className="dock-says">{says}</span>}
    </button>
  );
}

/** [words, test id, what it does] */
type Answer = readonly [string, string, () => void];

/** One friendly card over the island: a title, a line, one or two answers. Never in the way of the island itself. */
export function AskCard({
  id,
  icon,
  title,
  body,
  yes,
  no,
  children,
  ...rest
}: {
  id: string;
  icon?: string;
  title: string;
  body: string;
  yes: Answer;
  no?: Answer;
  children?: ReactNode;
} & Record<`data-${string}`, unknown>) {
  return (
    <div className="rest-card card" role="status" data-testid={id} {...rest}>
      <p className="stage-name">
        {icon && <Icon e={icon} />} {title}
      </p>
      <p className="mt-1 text-xl">{body}</p>
      {children}
      <div className="mt-3 flex justify-center gap-3">
        <Button tone="primary" data-testid={yes[1]} onClick={yes[2]}>
          {yes[0]}
        </Button>
        {no && (
          <Button data-testid={no[1]} onClick={no[2]}>
            {no[0]}
          </Button>
        )}
      </div>
    </div>
  );
}

/** The card of the tree or the boat the friend stands beside: a name and one key. */
export function PlaceCard({ id, title, go, onGo }: { id: string; title: string; go: string; onGo(): void }) {
  return (
    <section className="hub-card card" aria-live="polite" data-testid="place-card" data-place={id}>
      <div className="card-head">
        <h2 className="stage-name">{title}</h2>
      </div>
      <Button tone="primary" big autoFocus className="card-start" data-testid="place-go" onClick={onGo}>
        {go}
      </Button>
    </section>
  );
}

/** How to walk and jump, in pictures: the arrow keys and the space bar. Gone after the first steps. */
export function WalkHint() {
  return (
    <div
      className="walk-hint"
      data-testid="walk-hint"
      role="img"
      aria-label={`${ko.walk.hint} ${ko.walk.jump}`}
    >
      <span className="walk-keys" aria-hidden="true">
        {['↑', '←', '↓', '→'].map((k) => (
          <kbd key={k}>{k}</kbd>
        ))}
      </span>
      <b aria-hidden="true">{ko.walk.hint}</b>
      <span className="walk-keys" aria-hidden="true">
        <kbd className="space-key" />
      </span>
      <b aria-hidden="true">{ko.walk.jump}</b>
    </div>
  );
}
