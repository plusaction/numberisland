/**
 * Two tabs of the game on one device (V3.1 5.1): each keeps the profile in memory, so the tab opened first would
 * write its old one over what was won in the other. Every save is told to the other tabs, and a tab that comes
 * back to the front looks at the saved profile again and takes it over. When both have won something at the same
 * time, the write itself merges the two (`putProfile` with its base): nothing either tab has earned is lost (P2).
 * BroadcastChannel stays inside this browser (P1).
 */
import { mergeProfiles, same } from '../../domain/merge';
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
    // something of our own waits to be written: writing it merges in what the other tab has saved
    if (opts.saver.pending) return opts.saver.flush();
    const saved = await opts.db.getProfile(id);
    if (opts.saver.pending) return opts.saver.flush();
    if (!saved || opts.current()?.id !== id) return;
    opts.saver.saw(saved);
    if (!same(saved, opts.current())) opts.adopt(saved);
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
    /** Our profile is on the disk now, maybe with another tab's finds in it: those are ours too from here on. */
    saved(sent: Profile, onDisk: Profile) {
      const now = opts.current();
      if (now?.id === onDisk.id && !same(sent, onDisk)) opts.adopt(mergeProfiles(sent, now, onDisk));
      channel?.postMessage({ id: onDisk.id });
    },
    look,
    dispose() {
      channel?.close();
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onShow);
    },
  };
}
