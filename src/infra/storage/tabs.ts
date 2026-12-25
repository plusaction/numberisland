/**
 * Two tabs of the game on one device (V3.1 5.1): each keeps the profile in memory, so the tab opened first would
 * write its old one over what was won in the other. Every save is told to the other tabs, and a tab that comes
 * back to the front looks at the saved profile again: whichever is newer is taken over before anything is changed.
 * BroadcastChannel stays inside this browser (P1).
 */
import type { Profile } from '../../domain/profile';
import type { createSaver, Store } from './store';

const CHANNEL = 'numberisland-saves';

export function keepTabsTogether(opts: {
  db: Store;
  saver: ReturnType<typeof createSaver>;
  current(): Profile | null;
  adopt(p: Profile): void;
}) {
  const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL);
  const look = async () => {
    const id = opts.current()?.id;
    if (!id) return;
    const saved = await opts.db.getProfile(id);
    // something of our own waits to be written: it goes out in a moment and the other tab takes it over
    if (!saved || opts.saver.pending || opts.current()?.id !== id) return;
    if (JSON.stringify(saved) !== JSON.stringify(opts.current())) opts.adopt(saved);
  };
  if (channel)
    channel.onmessage = (e: MessageEvent<{ id: string }>) => {
      if (e.data?.id === opts.current()?.id) void look();
    };
  const onShow = () => {
    if (document.visibilityState === 'visible') void look();
  };
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onShow);
  return {
    /** Our profile is on the disk now. */
    saved: (p: Profile) => channel?.postMessage({ id: p.id }),
    look,
    dispose() {
      channel?.close();
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onShow);
    },
  };
}
