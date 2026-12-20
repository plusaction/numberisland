/** WCAG 2.3.1 flash counting, shared by the e2e flash test and its unit test. */

/** Times of WCAG transitions (opposite luminance swings of ≥ 0.1 with the darker side < 0.8). */
export function transitions(series: { t: number; L: number }[]): number[] {
  const out: number[] = [];
  let ext = series[0]?.L ?? 0;
  let dir = 0;
  for (const { t, L } of series) {
    const d = L - ext;
    if (dir !== 0 && Math.sign(d) === dir)
      ext = L; // the same swing goes on: follow its peak
    else if (Math.abs(d) >= 0.1 && Math.min(L, ext) < 0.8) {
      out.push(t);
      dir = Math.sign(d);
      ext = L;
    }
  }
  return out;
}

/** Most flashes (transition pairs) inside any one-second window. */
export function worstFlashesPerSecond(times: number[]): number {
  let worst = 0;
  for (let i = 0; i < times.length; i++) {
    let j = i;
    while (j < times.length && (times[j] ?? 0) - (times[i] ?? 0) < 1000) j++;
    worst = Math.max(worst, Math.floor((j - i) / 2));
  }
  return worst;
}
