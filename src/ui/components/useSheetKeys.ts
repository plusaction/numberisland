import { type RefObject, useLayoutEffect, useRef } from 'react';

/**
 * A modal sheet's keys: Esc closes it, Tab stays inside it (wraps at both ends). Shared by the ⚙ settings
 * sheet and the 📖 monster dex.
 */
export function useSheetKeys(sheet: RefObject<HTMLElement | null>, onClose: () => void): void {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  // before the first picture: a lazily loaded sheet is on screen a moment before its passive effects run, and
  // an Esc pressed in that moment was lost
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') closeRef.current();
      if (e.code !== 'Tab' || !sheet.current) return;
      const keys = [...sheet.current.querySelectorAll<HTMLElement>('button:not(:disabled)')];
      const first = keys[0];
      const last = keys.at(-1);
      if (!first || !last) return;
      const at = document.activeElement;
      if (e.shiftKey && (at === first || !sheet.current.contains(at))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (at === last || !sheet.current.contains(at))) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheet]);
}
