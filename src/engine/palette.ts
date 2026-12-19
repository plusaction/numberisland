/** Palette from docs/ART_BIBLE.md — the single source for 3D colors. */
export const PALETTE = {
  sand: '#ffe3b3',
  sea: '#6fd0e3',
  leaf: '#8bd48f',
  berry: '#ff8fab',
  sun: '#ffd166',
  lavender: '#b9a6f2',
  peach: '#ffb38a',
  mint: '#a8ebd8',
  sky: '#bfe6ff',
  cocoa: '#8a6a5c',
  ink: '#3b3355',
  cream: '#fff8ec',
  white: '#ffffff',
} as const;

/** Place-value colors + shapes (global rule, SPEC §7.3): ones/tens/hundreds/thousands. */
export const PLACE_COLORS = ['#22a654', '#2f6fe8', '#8a46dc', '#d99a00'] as const;
/** The place colour of a power of ten (1 → ones green, 10 → tens blue, 100 → purple, 1000 → gold). */
export const placeColor = (unit: number): string =>
  PLACE_COLORS[Math.max(0, Math.min(3, Math.round(Math.log10(Math.max(1, Math.abs(unit))))))] ??
  PLACE_COLORS[0];
export const PLACE_MARKS = ['●', '▬', '★', '◆'] as const;

/**
 * Maths signs everywhere (3D labels, the HUD sentence, cards): bright toy colours, never dark ink (D63).
 * − blue, + pink, = green, < > lavender — the shape of the sign says the same thing (colour is never the only cue).
 * Deep enough for 3:1 on white (large text), still bright toy colours. CSS twins: --color-op-*.
 */
export const SIGN_COLORS: Readonly<Record<string, string>> = {
  '-': '#2f86d6',
  '+': '#e8508a',
  '=': '#1f9f74',
  '<': '#9b7cf0',
  '>': '#9b7cf0',
};

/** Gem colours (pink, sky, mint, lemon) — the currency, same family as the HUD gem icon. */
export const GEM_COLORS: readonly string[] = ['#ff5fa2', '#4fc3ff', '#3ddc97', '#ffd23f'];
