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

export function retryImport<T>(load: () => Promise<T>, tries = 3, waitMs = 300): Promise<T> {
  return load().catch((err: unknown) => {
    if (tries > 1)
      return new Promise<void>((r) => setTimeout(r, waitMs)).then(() =>
        retryImport(load, tries - 1, waitMs * 2),
      );
    reloadOnce();
    throw err;
  });
}

/** Vite's own signal that a preloaded dependency of a chunk failed: same cure. */
export function watchPreloadErrors() {
  window.addEventListener('vite:preloadError', (e) => {
    e.preventDefault();
    reloadOnce();
  });
}
