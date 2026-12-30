/**
 * Local persistence (P7): IndexedDB via `idb`, memory fallback with a parent-facing warning.
 * Writes are debounced (500 ms) and flushed on pagehide/visibilitychange (SPEC §8.3).
 */
import { type IDBPDatabase, openDB } from 'idb';
import { mergeProfiles } from '../../domain/merge';
import { MAX_PROFILES, PROFILE_VERSION, type Profile } from '../../domain/profile';
import { reloadOnce } from '../platform/chunk';
import { parseProfile } from './schema';

const DB_NAME = 'numberisland';
const DB_VERSION = 1;

export interface LogEntry {
  at: string;
  level: 'info' | 'warn' | 'error';
  message: string;
}

export interface Store {
  readonly persistent: boolean;
  listProfiles(): Promise<Profile[]>;
  getProfile(id: string): Promise<Profile | null>;
  /**
   * Write a profile; the promise gives what is on the disk now. With `base` (what this tab last knew to be there)
   * a save another tab has made in between is merged in, in the same transaction, never written over (V3.1 5.1).
   */
  putProfile(p: Profile, base?: Profile): Promise<Profile>;
  deleteProfile(id: string): Promise<void>;
  getMeta<T>(key: string): Promise<T | undefined>;
  setMeta<T>(key: string, value: T): Promise<void>;
  log(entry: LogEntry): Promise<void>;
  logs(): Promise<LogEntry[]>;
}

const LOG_LIMIT = 200;

export async function openStore(): Promise<Store> {
  try {
    const db = await openDB(DB_NAME, DB_VERSION, {
      upgrade(d) {
        if (!d.objectStoreNames.contains('profiles')) d.createObjectStore('profiles', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta');
        if (!d.objectStoreNames.contains('logs')) d.createObjectStore('logs', { autoIncrement: true });
      },
    });
    // best effort, and not waited for: a browser may ask the grown-up first
    void navigator.storage?.persist?.().catch(() => {});
    return idbStore(db);
  } catch (err) {
    console.warn('[storage] IndexedDB unavailable, using memory', err);
    return memoryStore();
  }
}

let shared: Promise<Store> | null = null;
/** The one store of the running game (the profile and the picture quality both live in it). */
export const sharedStore = (): Promise<Store> => {
  shared ??= openStore();
  return shared;
};

/** A saved record as a profile; null when this version cannot read it. */
function readable(raw: unknown): Profile | null {
  try {
    return parseProfile(raw).profile;
  } catch {
    return null;
  }
}

/** Saved by a newer version of the game than this tab runs. */
const newer = (raw: unknown): boolean =>
  Number((raw as { version?: unknown } | undefined)?.version ?? 0) > PROFILE_VERSION;

/**
 * A second copy of every save, out of reach of the game's older versions (D147). A tab left open from before an
 * update cannot read the newer save, so it writes its own old one over it. When that has happened the disk holds
 * an older version than this copy: what the old tab has won since is added to the copy, and nothing is lost (P2).
 */
interface Kept {
  profile: Profile;
  /** The older version's save as it was last taken in: what both started from. */
  old: Profile | null;
}
const keptKey = (id: string) => `kept:${id}`;
const older = (raw: unknown): boolean =>
  Number((raw as { version?: unknown } | undefined)?.version ?? 0) < PROFILE_VERSION;

/** What is really saved: the record on the disk, put together with the copy when an older tab wrote over it. */
function settle(
  raw: unknown,
  kept: Kept | undefined,
): { profile: Profile; repaired: string[]; old: Profile | null } {
  const read = parseProfile(raw);
  if (!older(raw)) return { ...read, old: kept?.old ?? null };
  const mine = kept && readable(kept.profile);
  if (!mine) return { ...read, old: read.profile };
  const base = readable(kept.old) ?? read.profile;
  return { profile: mergeProfiles(base, mine, read.profile), repaired: [], old: read.profile };
}

const reloadHidden = () => void reloadOnce();
/** A newer version runs in another tab: this one starts again as soon as nobody is looking at it. */
function leaveToNewer() {
  if (typeof document === 'undefined' || document.visibilityState === 'hidden') reloadOnce();
  else document.addEventListener('visibilitychange', reloadHidden, { once: true });
}

function idbStore(db: IDBPDatabase): Store {
  const store: Store = {
    persistent: true,
    async listProfiles() {
      const all = (await db.getAll('profiles')) as unknown[];
      const out: Profile[] = [];
      for (const raw of all) {
        try {
          const id = String((raw as { id?: unknown })?.id);
          const { profile, repaired } = settle(raw, await store.getMeta<Kept>(keptKey(id)));
          if (repaired.length)
            await store.log({
              at: new Date().toISOString(),
              level: 'warn',
              message: `repaired ${profile.id}: ${repaired.join(', ')}`,
            });
          out.push(profile);
        } catch (err) {
          await store.log({
            at: new Date().toISOString(),
            level: 'error',
            message: `unreadable profile: ${String(err)}`,
          });
        }
      }
      return out.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    },
    async getProfile(id) {
      const raw = (await db.get('profiles', id)) as unknown;
      return raw ? settle(raw, await store.getMeta<Kept>(keptKey(id))).profile : null;
    },
    async putProfile(p, base) {
      // one transaction: check + merge + write (two quick creates cannot exceed the limit)
      const tx = db.transaction(['profiles', 'meta'], 'readwrite');
      const saves = tx.objectStore('profiles');
      const copies = tx.objectStore('meta');
      const there = (await saves.get(p.id)) as unknown;
      const kept = (await copies.get(keptKey(p.id))) as Kept | undefined;
      // another tab runs a newer game: writing the older shape over it would lose what was won there (P2)
      if (newer(there) || (there !== undefined && newer(kept?.profile))) {
        tx.abort();
        await tx.done.catch(() => undefined);
        leaveToNewer();
        throw new Error('saved by a newer version');
      }
      if (there === undefined) {
        // unreadable records (newer app version, corrupt) do not take a slot from the child
        const all = (await saves.getAll()) as unknown[];
        if (all.filter(readable).length >= MAX_PROFILES) {
          tx.abort();
          throw new Error('max profiles');
        }
      }
      let now: ReturnType<typeof settle> | null = null;
      try {
        if (there !== undefined) now = settle(there, kept);
      } catch {
        // broken beyond repair: this tab's own profile takes its place
      }
      const out = there !== undefined && base ? mergeProfiles(base, p, now?.profile ?? base) : p;
      await saves.put(structuredClone(out));
      await copies.put(
        structuredClone({ profile: out, old: now?.old ?? null } satisfies Kept),
        keptKey(p.id),
      );
      await tx.done;
      return out;
    },
    async deleteProfile(id) {
      await db.delete('profiles', id);
      await db.delete('meta', keptKey(id));
    },
    async getMeta<T>(key: string) {
      return (await db.get('meta', key)) as T | undefined;
    },
    async setMeta<T>(key: string, value: T) {
      await db.put('meta', value, key);
    },
    async log(entry) {
      await db.add('logs', entry);
      const n = await db.count('logs');
      if (n > LOG_LIMIT) {
        const tx = db.transaction('logs', 'readwrite');
        let cursor = await tx.store.openCursor();
        let extra = n - LOG_LIMIT;
        while (cursor && extra > 0) {
          await cursor.delete();
          extra--;
          cursor = await cursor.continue();
        }
        await tx.done;
      }
    },
    async logs() {
      return (await db.getAll('logs')) as LogEntry[];
    },
  };
  return store;
}

export function memoryStore(): Store {
  const profiles = new Map<string, Profile>();
  const meta = new Map<string, unknown>();
  const logs: LogEntry[] = [];
  return {
    persistent: false,
    async listProfiles() {
      return [...profiles.values()].map((p) => structuredClone(p));
    },
    async getProfile(id) {
      const p = profiles.get(id);
      return p ? structuredClone(p) : null;
    },
    async putProfile(p, base) {
      if (!profiles.has(p.id) && profiles.size >= MAX_PROFILES) throw new Error('max profiles');
      const there = profiles.get(p.id);
      const out = there && base ? mergeProfiles(base, p, there) : p;
      profiles.set(p.id, structuredClone(out));
      return out;
    },
    async deleteProfile(id) {
      profiles.delete(id);
    },
    async getMeta<T>(key: string) {
      return meta.get(key) as T | undefined;
    },
    async setMeta<T>(key: string, value: T) {
      meta.set(key, value);
    },
    async log(entry) {
      logs.push(entry);
      if (logs.length > LOG_LIMIT) logs.shift();
    },
    async logs() {
      return logs.slice();
    },
  };
}

/**
 * Debounced writer with immediate flush on pagehide / hidden tab. A failed write is kept and retried.
 * It remembers what it last saw on the disk, so a save made by another tab is merged, not lost; `onSaved` hears
 * what was sent and what the disk holds now (they differ when something was merged in).
 */
export function createSaver(
  store: Store,
  delayMs = 500,
  onError?: (err: unknown) => void,
  onSaved?: (sent: Profile, onDisk: Profile) => void,
) {
  let pending: Profile | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  /** Per profile: what this tab last knew to be on the disk. */
  const known = new Map<string, Profile>();
  let writing: Promise<void> | null = null;
  const schedule = (ms: number) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void flush(), ms);
  };
  /** One write at a time: a second one needs to know what the first has left on the disk. */
  const flush = async (): Promise<void> => {
    if (timer) clearTimeout(timer);
    timer = null;
    while (writing) await writing;
    if (!pending) return;
    writing = write(pending);
    await writing;
  };
  const write = async (p: Profile) => {
    try {
      const onDisk = await store.putProfile(p, known.get(p.id));
      known.set(p.id, onDisk);
      if (pending === p) pending = null;
      else if (pending && pending.id === p.id) pending = mergeProfiles(p, pending, onDisk);
      onSaved?.(p, onDisk);
    } catch (err) {
      onError?.(err);
      // keep `pending` (unless a newer snapshot replaced it) and retry later
      schedule(Math.max(delayMs * 4, 2000));
    } finally {
      writing = null;
    }
  };
  const onHide = () => {
    if (document.visibilityState === 'hidden') void flush();
  };
  const onPageHide = () => void flush();
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onHide);
  }
  return {
    save(p: Profile) {
      // another child's profile is still waiting: it goes out first
      if (pending && pending.id !== p.id) void flush();
      pending = p;
      schedule(delayMs);
    },
    flush,
    /** This tab has read (or taken over) what is on the disk. */
    saw(p: Profile) {
      known.set(p.id, p);
    },
    get pending() {
      return pending;
    },
    dispose() {
      if (timer) clearTimeout(timer);
      if (typeof window !== 'undefined') {
        window.removeEventListener('pagehide', onPageHide);
        document.removeEventListener('visibilitychange', onHide);
      }
    },
  };
}

/** gzip JSON export/import (SPEC §8.3). */
export async function exportProfiles(profiles: Profile[]): Promise<Blob> {
  const json = JSON.stringify({ app: 'numberisland', exportedAt: new Date().toISOString(), profiles });
  const stream = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Response(stream).blob();
}

export async function importProfiles(blob: Blob): Promise<Profile[]> {
  const stream = blob.stream().pipeThrough(new DecompressionStream('gzip'));
  const text = await new Response(stream).text();
  const data = JSON.parse(text) as { app?: string; profiles?: unknown[] };
  if (data.app !== 'numberisland' || !Array.isArray(data.profiles))
    throw new Error('not a numberisland backup');
  return data.profiles.map((p) => parseProfile(p).profile);
}
