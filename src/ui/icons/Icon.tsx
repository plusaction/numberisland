/**
 * Our own drawn pictures (V3 4.3, P3): every icon the shared screens show comes from `icons.svg`, never from the
 * device's emoji font, so it looks the same everywhere and has the thick ink outline of the toy keys. The emoji is
 * only the picture's name in the code (`<Icon e="🎁" />` → symbol `i1f381`). The file is cached for offline play and
 * stays out of the first script; `tests/unit/icons.test.ts` checks that every name used has its drawing.
 */
import type { FavorId } from '../../domain/favors';
import sprite from './icons.svg?no-inline';

export function Icon({ e, className = '' }: { e: string; className?: string }) {
  return (
    <svg className={`ico ${className}`} aria-hidden="true" focusable="false">
      <use href={`${sprite}#i${e.codePointAt(0)?.toString(16)}`} />
    </svg>
  );
}

/** The thing a favour puts on the island (v4.1): `t-<id>` in the same file. */
export function ThingIcon({ id }: { id: FavorId }) {
  return (
    <svg className="ico" aria-hidden="true" focusable="false">
      <use href={`${sprite}#t-${id}`} />
    </svg>
  );
}
