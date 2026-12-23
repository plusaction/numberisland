/**
 * Lazy chunks (stage plugins, the play/result screens, the grown-up menu) can fail to download: a flaky
 * connection on a cold start, or a new deploy that replaced the hashed files under an old open tab (V3 V4).
 * Try again a few times with a short pause; if it still fails, reload the page once (the saved profile is
 * in IndexedDB, nothing is lost) — never in a loop.
 */
const RELOAD_KEY = 'ni:chunk-reload';

export function reloadOnce(now = Date.now()): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
    if (now - last < 60_000) return false;
    sessionStorage.setItem(RELOAD_KEY, String(now));
  } catch {
    return false;
  }
  location.reload();
  return true;
}

/**
 * Vite throws a failed chunk on to its caller only while nobody calls preventDefault on `vite:preloadError`;
 * with it, the import *resolves with undefined* and the screen crashes on the missing module. So there is no
 * listener for that event: every lazy import goes through one of these two.
 */
export function retryImport<T>(load: () => Promise<T>, tries = 4, waitMs = 300): Promise<T> {
  return extraImport(load, tries, waitMs).catch((err: unknown) => {
    reloadOnce();
    throw err;
  });
}

/** For extras the game can do without (music, physics, glow): tries again, never reloads a round in play. */
export function extraImport<T>(load: () => Promise<T>, tries = 4, waitMs = 300): Promise<T> {
  return load().catch((err: unknown) => {
    if (tries <= 1) throw err;
    return new Promise<void>((r) => setTimeout(r, waitMs)).then(() =>
      extraImport(load, tries - 1, waitMs * 2),
    );
  });
}
