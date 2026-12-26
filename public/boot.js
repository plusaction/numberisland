/*
 * The game's first files did not all arrive (weak Wi-Fi, a busy server): without this the splash stayed up for
 * good. Open the page again by itself, up to three times with a growing pause, then offer a key to press.
 * Later files have their own retry (src/infra/platform/chunk.ts). Never asks the network for anything itself.
 */
(() => {
  const KEY = 'ni:boot-retry';
  const PAUSES = [1500, 5000, 15000];
  let failed = false;
  let started = false;
  const again = () => location.reload();
  const count = () => {
    try {
      const n = Number(sessionStorage.getItem(KEY) || 0);
      sessionStorage.setItem(KEY, String(n + 1));
      return n;
    } catch {
      return PAUSES.length; // no memory of past tries: never loop, show the key
    }
  };
  addEventListener(
    'error',
    (e) => {
      const el = e.target;
      const ours =
        el instanceof HTMLScriptElement || (el instanceof HTMLLinkElement && el.rel === 'stylesheet');
      if (!ours || failed || started) return; // once the game runs, never touch a round in play
      failed = true;
      const pause = PAUSES[count()];
      if (pause === undefined) {
        const key = document.querySelector('.boot-again');
        if (key) {
          key.hidden = false;
          key.addEventListener('click', () => {
            sessionStorage.removeItem(KEY);
            again();
          });
        }
        return;
      }
      // with no network a reload would leave our page for the browser's own error page: wait until it is back
      setTimeout(() => (navigator.onLine ? again() : addEventListener('online', again)), pause);
    },
    true,
  );
  addEventListener('load', () => {
    started = !failed;
    if (started) sessionStorage.removeItem(KEY);
  });
})();
