/**
 * The question as toy number tiles (D22): every number is a white plastic tile with place-value colours
 * (ones green, tens blue — the same as the 3D badges), operators are small round tokens, and an empty "?"/"□"
 * is a dashed slot. When a picked number fills a slot the tile drops in (motion answers the child's action).
 */

import { useRef } from 'react';
import { Icon } from '../icons/Icon';

/** Digit colour by place: ones · tens · hundreds · thousands (V2 art review: big numbers had ink hundreds). */
const PLACE_CLASS = ['d-ones', 'd-tens', 'd-hundreds', 'd-thousands'];

type Token =
  | { kind: 'icon'; text: string }
  | { kind: 'num'; text: string }
  | { kind: 'slot'; text: string }
  | { kind: 'op'; text: string };

export function tokenize(goal: string): Token[] {
  return goal
    .split(/\s+/)
    .filter(Boolean)
    .map((t): Token => {
      if (/^-?\d+$/.test(t)) return { kind: 'num', text: t };
      if (t === '?' || t === '□') return { kind: 'slot', text: t };
      // a sign, or a short word before the box ("약 ?")
      if (/^([+\-−=×÷<>]|\p{Script=Hangul}+)$/u.test(t)) return { kind: 'op', text: t };
      return { kind: 'icon', text: t };
    });
}

/** Each sign has its own bright colour (D63, same as the 3D signs): − blue, + pink, = mint, < > lavender. */
const OP_CLASS: Record<string, string> = {
  '-': 'gt-op--minus',
  '−': 'gt-op--minus',
  '+': 'gt-op--plus',
  '=': 'gt-op--eq',
  '<': 'gt-op--cmp',
  '>': 'gt-op--cmp',
};

export function Digits({ text }: { text: string }) {
  const neg = text.startsWith('-');
  const digits = neg ? text.slice(1) : text;
  return (
    <>
      {neg && <span className="text-[var(--color-op-minus)]">−</span>}
      {digits.split('').map((d, i) => {
        const place = digits.length - 1 - i;
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: digits of one number, fixed order
          <span key={i} className={PLACE_CLASS[place] ?? 'd-thousands'}>
            {d}
          </span>
        );
      })}
    </>
  );
}

/**
 * `hideNew`: a number is about to fly here from the scene (flyToGoal) — keep its box hidden until it lands,
 * so it appears once (no flash-and-pop in place before the flying copy arrives).
 */
export function GoalTiles({ goal, hideNew = false }: { goal: string; hideNew?: boolean }) {
  const tokens = tokenize(goal);
  // remember which positions were slots last render: a number appearing there "drops in"
  const prevSlots = useRef<Set<number>>(new Set());
  const was = prevSlots.current;
  const nowSlots = new Set<number>();
  tokens.forEach((t, i) => {
    if (t.kind === 'slot') nowSlots.add(i);
  });
  prevSlots.current = nowSlots;
  return (
    <span className="goal-tiles" role="img" aria-label={goal.replace(/[^\d?□+\-−=×÷<>\s]/gu, '').trim()}>
      {tokens.map((t, i) => {
        const key = `${i}-${t.kind}`;
        if (t.kind === 'icon')
          return (
            <span key={key} className="gt-icon" aria-hidden="true">
              <Icon e={t.text} />
            </span>
          );
        if (t.kind === 'slot')
          return (
            <span key={key} className="gt-slot" aria-hidden="true">
              {t.text === '□' ? '' : '?'}
            </span>
          );
        if (t.kind === 'op')
          return (
            <span key={key} className={`gt-op ${OP_CLASS[t.text] ?? ''}`} aria-hidden="true">
              {t.text === '-' ? '−' : t.text}
            </span>
          );
        return (
          <span
            key={`${key}-${t.text}`}
            className={`gt-num ${was.has(i) && !hideNew ? 'gt-new' : ''} ${was.has(i) && hideNew ? 'gt-new gt-await' : ''}`}
            aria-hidden="true"
            {...(hideNew && was.has(i) ? { style: { visibility: 'hidden' as const } } : {})}
          >
            <Digits text={t.text} />
          </span>
        );
      })}
    </span>
  );
}
