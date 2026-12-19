/**
 * V2 2.4 — on a phone, the number of the toy under the finger floats big just above the finger while it is
 * held (a fingertip covers a small toy and its number). Gone the moment the finger lifts. Decorative for
 * screen readers (the toy's number is already announced by the stage), never blocks taps.
 */
import { useEffect, useState } from 'react';
import { onPreview, type Preview } from '../../stages/_shared/press-preview';
import { MathText } from '../question/MathText';

const smallScreen = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 700);

export function FingerPreview() {
  const [p, setP] = useState<Preview | null>(null);
  useEffect(() => onPreview((x) => setP(x && smallScreen() ? x : null)), []);
  if (!p) return null;
  const left = ((p.x + 1) / 2) * 100;
  const top = ((1 - p.y) / 2) * 100;
  return (
    <div
      className="finger-preview"
      data-testid="finger-preview"
      aria-hidden="true"
      style={{ left: `${left}%`, top: `${top}%` }}
    >
      <MathText text={p.text} />
    </div>
  );
}
