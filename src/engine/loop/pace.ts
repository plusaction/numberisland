/** How evenly pictures come, from the gaps between them (ms). Pure; shown by the `?debug=1` HUD (D148). */
export interface Pace {
  /** The screen's own rate, read from the most common short gap. */
  hz: number;
  /** Share of pictures that came on time (whole %). */
  smooth: number;
  /** How many came late, and the longest wait (ms). */
  late: number;
  longest: number;
}

export function paceOf(gaps: readonly number[]): Pace {
  if (gaps.length < 10) return { hz: 0, smooth: 100, late: 0, longest: 0 };
  const sorted = [...gaps].sort((a, b) => a - b);
  // the quarter mark: early enough to be a picture that did not wait, late enough not to be timer noise
  const beat = Math.max(1, sorted[Math.floor(sorted.length / 4)] ?? 16.7);
  const late = gaps.filter((g) => g > beat * 1.5).length;
  return {
    hz: Math.round(1000 / beat),
    smooth: Math.round((1 - late / gaps.length) * 100),
    late,
    longest: Math.round(sorted.at(-1) ?? 0),
  };
}
