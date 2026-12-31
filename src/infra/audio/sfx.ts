/** Sound recipes (docs/SOUND_LIST.md). Pure data: oscillator notes with envelopes. */
export type Wave = 'sine' | 'triangle' | 'square' | 'sawtooth';

export interface Note {
  /** Start offset in seconds. */
  at: number;
  freq: number;
  /** End frequency for slides. */
  to?: number;
  dur: number;
  wave: Wave;
  gain: number;
  /** Add filtered noise instead of a tone. */
  noise?: boolean;
}

export type SfxId =
  | 'ui.tap'
  | 'ui.back'
  | 'jump'
  | 'land'
  | 'correct'
  | 'correct.big'
  | 'wrong.duck'
  | 'wrong.boing'
  | 'wrong.pfft'
  | 'coin'
  | 'star'
  | 'splash'
  | 'reel'
  | 'reel.crank'
  | 'snip'
  | 'gift'
  | 'merge'
  | 'pop'
  | 'bite'
  | 'gulp'
  | 'slime.split'
  | 'slime.squish'
  | 'slime.grab'
  | 'firework'
  | 'levelup'
  | 'whoosh'
  | 'fuse'
  | 'boom'
  | 'pizza.toss'
  | 'pizza.ding'
  | 'pizza.box'
  | 'pizza.five'
  | 'pizza.puff'
  | 'race.go'
  | 'race.boost'
  | 'race.turbo'
  | 'race.slip'
  | 'zombie.pop'
  | 'zombie.moan'
  | 'zombie.knock'
  | 'zombie.nope'
  | 'combo'
  | 'bell'
  | 'tada'
  | 'slide'
  | 'gold'
  | 'rocket.thrust'
  | 'rocket.land'
  | 'train.toot';

const C5 = 523.25;
const E5 = 659.25;
const G5 = 783.99;
const C6 = 1046.5;

export const SFX: Record<SfxId, Note[]> = {
  /** 🚂 "뿌우~" two-tone toy whistle as the train sets off (V2 5.1) */
  'train.toot': [
    { at: 0, freq: 587, dur: 0.32, wave: 'triangle', gain: 0.2 },
    { at: 0, freq: 740, dur: 0.32, wave: 'sine', gain: 0.14 },
    { at: 0.36, freq: 587, to: 560, dur: 0.5, wave: 'triangle', gain: 0.2 },
    { at: 0.36, freq: 740, to: 705, dur: 0.5, wave: 'sine', gain: 0.14 },
  ],
  /** 🚀 the engine lights: a soft rumble that rises (filtered noise + a low hum sliding up) — V2 R6 */
  'rocket.thrust': [
    { at: 0, freq: 220, to: 900, dur: 0.6, wave: 'sine', gain: 0.18, noise: true },
    { at: 0, freq: 70, to: 140, dur: 0.6, wave: 'triangle', gain: 0.2 },
  ],
  /** 🚀 touchdown on the pad: a soft "thump" and two happy beeps */
  'rocket.land': [
    { at: 0, freq: 110, to: 60, dur: 0.18, wave: 'sine', gain: 0.3 },
    { at: 0, freq: 300, dur: 0.12, wave: 'sine', gain: 0.1, noise: true },
    { at: 0.2, freq: 1318.5, dur: 0.08, wave: 'square', gain: 0.08 },
    { at: 0.3, freq: 1760, dur: 0.12, wave: 'square', gain: 0.08 },
  ],
  /** combo step (3 · 5 · 8 in a row): a bright rising sparkle; played higher for each step */
  combo: [
    { at: 0, freq: G5, dur: 0.08, wave: 'triangle', gain: 0.2 },
    { at: 0.06, freq: C6, dur: 0.08, wave: 'triangle', gain: 0.2 },
    { at: 0.12, freq: C6 * 1.26, dur: 0.1, wave: 'triangle', gain: 0.22 },
    { at: 0.18, freq: C6 * 1.5, dur: 0.28, wave: 'sine', gain: 0.24 },
  ],
  /** ship's bell on arrival */
  bell: [
    { at: 0, freq: 1318.5, dur: 0.9, wave: 'sine', gain: 0.22 },
    { at: 0, freq: 1975.5, dur: 0.6, wave: 'sine', gain: 0.08 },
    { at: 0.32, freq: 1318.5, dur: 0.9, wave: 'sine', gain: 0.18 },
  ],
  /** "똑같다!" fanfare (scale levels) */
  tada: [
    { at: 0, freq: G5 / 2, dur: 0.1, wave: 'square', gain: 0.08 },
    { at: 0.1, freq: C5, dur: 0.1, wave: 'square', gain: 0.08 },
    { at: 0.2, freq: E5, dur: 0.12, wave: 'triangle', gain: 0.24 },
    { at: 0.2, freq: G5, dur: 0.45, wave: 'triangle', gain: 0.2 },
    { at: 0.2, freq: C6, dur: 0.5, wave: 'triangle', gain: 0.2 },
  ],
  /** silly slide whistle down (a funny miss) */
  slide: [{ at: 0, freq: 1200, to: 300, dur: 0.5, wave: 'sine', gain: 0.18 }],
  /** golden sparkle */
  gold: [
    { at: 0, freq: 1568, dur: 0.12, wave: 'sine', gain: 0.16 },
    { at: 0.08, freq: 2093, dur: 0.12, wave: 'sine', gain: 0.16 },
    { at: 0.16, freq: 2637, dur: 0.3, wave: 'sine', gain: 0.16 },
  ],
  'ui.tap': [{ at: 0, freq: 880, to: 990, dur: 0.06, wave: 'sine', gain: 0.25 }],
  jump: [{ at: 0, freq: 260, to: 700, dur: 0.16, wave: 'sine', gain: 0.24 }],
  land: [
    { at: 0, freq: 190, to: 90, dur: 0.12, wave: 'sine', gain: 0.3 },
    { at: 0, freq: 500, dur: 0.05, wave: 'sine', gain: 0.08, noise: true },
  ],
  'ui.back': [{ at: 0, freq: 660, to: 520, dur: 0.08, wave: 'sine', gain: 0.22 }],
  correct: [
    { at: 0, freq: C5, dur: 0.12, wave: 'triangle', gain: 0.26 },
    { at: 0.09, freq: E5, dur: 0.12, wave: 'triangle', gain: 0.26 },
    { at: 0.18, freq: G5, dur: 0.22, wave: 'triangle', gain: 0.28 },
  ],
  'correct.big': [
    { at: 0, freq: C5, dur: 0.1, wave: 'triangle', gain: 0.26 },
    { at: 0.08, freq: E5, dur: 0.1, wave: 'triangle', gain: 0.26 },
    { at: 0.16, freq: G5, dur: 0.1, wave: 'triangle', gain: 0.26 },
    { at: 0.24, freq: C6, dur: 0.35, wave: 'triangle', gain: 0.3 },
  ],
  'wrong.duck': [
    { at: 0, freq: 520, to: 760, dur: 0.12, wave: 'square', gain: 0.12 },
    { at: 0.13, freq: 480, to: 700, dur: 0.14, wave: 'square', gain: 0.12 },
  ],
  'wrong.boing': [{ at: 0, freq: 180, to: 420, dur: 0.35, wave: 'sine', gain: 0.35 }],
  'wrong.pfft': [{ at: 0, freq: 300, dur: 0.3, wave: 'sine', gain: 0.18, noise: true }],
  coin: [
    { at: 0, freq: 1318, dur: 0.06, wave: 'square', gain: 0.1 },
    { at: 0.06, freq: 1760, dur: 0.16, wave: 'square', gain: 0.1 },
  ],
  star: [
    { at: 0, freq: 1568, dur: 0.18, wave: 'sine', gain: 0.22 },
    { at: 0.05, freq: 2093, dur: 0.25, wave: 'sine', gain: 0.18 },
  ],
  splash: [
    { at: 0, freq: 900, dur: 0.25, wave: 'sine', gain: 0.25, noise: true },
    { at: 0.02, freq: 400, to: 1200, dur: 0.12, wave: 'sine', gain: 0.12 },
  ],
  reel: [{ at: 0, freq: 300, to: 900, dur: 0.4, wave: 'triangle', gain: 0.12 }],
  // one turn of the reel handle: ratchet clicks that slow down as the spool coasts, over a low whirr
  'reel.crank': [
    { at: 0, freq: 140, to: 230, dur: 0.42, wave: 'triangle', gain: 0.1 },
    { at: 0.0, freq: 2600, dur: 0.018, wave: 'square', gain: 0.09, noise: true },
    { at: 0.032, freq: 2510, dur: 0.018, wave: 'square', gain: 0.09, noise: true },
    { at: 0.071, freq: 2420, dur: 0.018, wave: 'square', gain: 0.09, noise: true },
    { at: 0.119, freq: 2330, dur: 0.018, wave: 'square', gain: 0.09, noise: true },
    { at: 0.177, freq: 2240, dur: 0.018, wave: 'square', gain: 0.09, noise: true },
    { at: 0.248, freq: 2150, dur: 0.018, wave: 'square', gain: 0.09, noise: true },
    { at: 0.334, freq: 2060, dur: 0.018, wave: 'square', gain: 0.09, noise: true },
    { at: 0.44, freq: 1970, dur: 0.018, wave: 'square', gain: 0.09, noise: true },
  ],
  snip: [
    { at: 0, freq: 3000, dur: 0.05, wave: 'sine', gain: 0.18, noise: true },
    { at: 0.05, freq: 1200, to: 600, dur: 0.08, wave: 'triangle', gain: 0.18 },
  ],
  gift: [
    { at: 0, freq: G5, dur: 0.1, wave: 'triangle', gain: 0.25 },
    { at: 0.1, freq: C6, dur: 0.1, wave: 'triangle', gain: 0.25 },
    { at: 0.2, freq: E5 * 2, dur: 0.3, wave: 'sine', gain: 0.25 },
  ],
  merge: [{ at: 0, freq: 220, to: 660, dur: 0.25, wave: 'sine', gain: 0.3 }],
  // a crisp bite into a fruit
  bite: [
    { at: 0, freq: 2600, dur: 0.05, wave: 'sine', gain: 0.2, noise: true },
    { at: 0.03, freq: 1300, dur: 0.07, wave: 'sine', gain: 0.16, noise: true },
    { at: 0, freq: 240, to: 150, dur: 0.07, wave: 'triangle', gain: 0.16 },
  ],
  // down it goes, and it liked it
  gulp: [
    { at: 0, freq: 260, to: 520, dur: 0.11, wave: 'sine', gain: 0.3 },
    { at: 0.14, freq: C5, dur: 0.12, wave: 'triangle', gain: 0.18 },
    { at: 0.24, freq: G5, dur: 0.24, wave: 'triangle', gain: 0.2 },
  ],
  pop: [{ at: 0, freq: 700, to: 200, dur: 0.09, wave: 'sine', gain: 0.3 }],
  // wet "blorp-squelch": falling blob + filtered wet noise + rubbery rebound + two little bubble pops
  'slime.squish': [
    { at: 0, freq: 520, to: 130, dur: 0.17, wave: 'sine', gain: 0.3 },
    { at: 0, freq: 900, dur: 0.1, wave: 'sine', gain: 0.14, noise: true },
    { at: 0.04, freq: 380, dur: 0.14, wave: 'sine', gain: 0.12, noise: true },
    { at: 0.13, freq: 170, to: 330, dur: 0.16, wave: 'triangle', gain: 0.22 },
    { at: 0.22, freq: 880, to: 1500, dur: 0.05, wave: 'sine', gain: 0.1 },
    { at: 0.3, freq: 1100, to: 1800, dur: 0.04, wave: 'sine', gain: 0.08 },
  ],
  // picking a slime up: a soft sticky "schlup"
  'slime.grab': [
    { at: 0, freq: 240, to: 170, dur: 0.12, wave: 'sine', gain: 0.18 },
    { at: 0, freq: 650, dur: 0.08, wave: 'sine', gain: 0.08, noise: true },
    { at: 0.06, freq: 300, to: 420, dur: 0.07, wave: 'sine', gain: 0.1 },
  ],
  'slime.split': [
    { at: 0, freq: 500, to: 900, dur: 0.07, wave: 'sine', gain: 0.2 },
    { at: 0.07, freq: 600, to: 1000, dur: 0.07, wave: 'sine', gain: 0.2 },
  ],
  // cartoon "kaboom": soft low thump + noise burst + a silly falling slide (loud but never harsh)
  boom: [
    { at: 0, freq: 90, to: 40, dur: 0.45, wave: 'sine', gain: 0.4, noise: false },
    { at: 0, freq: 400, dur: 0.5, wave: 'sine', gain: 0.28, noise: true },
    { at: 0.35, freq: 700, to: 220, dur: 0.4, wave: 'triangle', gain: 0.12 },
  ],
  firework: [
    { at: 0, freq: 200, to: 1400, dur: 0.45, wave: 'triangle', gain: 0.12 },
    { at: 0.45, freq: 200, dur: 0.5, wave: 'sine', gain: 0.3, noise: true },
  ],
  levelup: [
    { at: 0, freq: C5, dur: 0.12, wave: 'square', gain: 0.1 },
    { at: 0.12, freq: E5, dur: 0.12, wave: 'square', gain: 0.1 },
    { at: 0.24, freq: G5, dur: 0.12, wave: 'square', gain: 0.1 },
    { at: 0.36, freq: C6, dur: 0.4, wave: 'triangle', gain: 0.3 },
  ],
  whoosh: [{ at: 0, freq: 1500, dur: 0.3, wave: 'sine', gain: 0.12, noise: true }],
  fuse: [{ at: 0, freq: 4000, dur: 0.4, wave: 'sine', gain: 0.04, noise: true }],
  // dough flung up: an airy rising swish
  'pizza.toss': [
    { at: 0, freq: 900, dur: 0.22, wave: 'sine', gain: 0.1, noise: true },
    { at: 0, freq: 260, to: 620, dur: 0.22, wave: 'triangle', gain: 0.14 },
  ],
  // oven timer bell: two bright bell partials
  'pizza.ding': [
    { at: 0, freq: 1568, dur: 0.6, wave: 'sine', gain: 0.22 },
    { at: 0, freq: 3136, dur: 0.35, wave: 'sine', gain: 0.07 },
  ],
  // the box lid shuts: a soft cardboard thump
  'pizza.box': [
    { at: 0, freq: 160, to: 70, dur: 0.14, wave: 'sine', gain: 0.35 },
    { at: 0, freq: 600, dur: 0.06, wave: 'sine', gain: 0.1, noise: true },
  ],
  // high-five: a crisp clap + a happy up-chirp
  'pizza.five': [
    { at: 0, freq: 2000, dur: 0.08, wave: 'sine', gain: 0.3, noise: true },
    { at: 0.06, freq: E5, to: C6, dur: 0.18, wave: 'triangle', gain: 0.18 },
  ],
  // the oven coughs a puff of smoke: a low wobbly pfff
  'pizza.puff': [
    { at: 0, freq: 220, dur: 0.4, wave: 'sine', gain: 0.18, noise: true },
    { at: 0.05, freq: 140, to: 90, dur: 0.35, wave: 'square', gain: 0.06 },
  ],
  // start lights: beep, beep, beep … GO (higher, longer)
  'race.go': [
    { at: 0, freq: 440, dur: 0.14, wave: 'square', gain: 0.1 },
    { at: 0.4, freq: 440, dur: 0.14, wave: 'square', gain: 0.1 },
    { at: 0.8, freq: 440, dur: 0.14, wave: 'square', gain: 0.1 },
    { at: 1.2, freq: 880, dur: 0.45, wave: 'square', gain: 0.14 },
  ],
  // booster: engine rev sliding up + a rush of air
  'race.boost': [
    { at: 0, freq: 150, to: 620, dur: 0.5, wave: 'sawtooth', gain: 0.1 },
    { at: 0, freq: 1200, dur: 0.5, wave: 'sine', gain: 0.1, noise: true },
  ],
  // turbo: a longer, higher rev with a sparkle on top
  'race.turbo': [
    { at: 0, freq: 180, to: 980, dur: 0.75, wave: 'sawtooth', gain: 0.1 },
    { at: 0, freq: 1600, dur: 0.75, wave: 'sine', gain: 0.1, noise: true },
    { at: 0.3, freq: C6, to: 2093, dur: 0.35, wave: 'triangle', gain: 0.14 },
  ],
  // banana slip: a wobbling slide down, then a little bonk
  // balloon pop: a sharp snap + a happy blip
  'zombie.pop': [
    { at: 0, freq: 3000, dur: 0.06, wave: 'sine', gain: 0.34, noise: true },
    { at: 0.05, freq: G5, to: C6, dur: 0.16, wave: 'triangle', gain: 0.2 },
  ],
  // a sleepy, silly "우어~" (never scary): a slow wobble down
  'zombie.moan': [
    { at: 0, freq: 220, to: 160, dur: 0.5, wave: 'triangle', gain: 0.16 },
    { at: 0.25, freq: 170, to: 200, dur: 0.3, wave: 'sine', gain: 0.1 },
  ],
  // the door goes "쿵": a soft wooden thud + a rattle
  'zombie.knock': [
    { at: 0, freq: 120, to: 60, dur: 0.22, wave: 'sine', gain: 0.4 },
    { at: 0.02, freq: 500, dur: 0.1, wave: 'sine', gain: 0.1, noise: true },
  ],
  // refused card: two soft low boops
  'zombie.nope': [
    { at: 0, freq: 300, to: 250, dur: 0.1, wave: 'square', gain: 0.1 },
    { at: 0.14, freq: 250, to: 200, dur: 0.14, wave: 'square', gain: 0.1 },
  ],
  'race.slip': [
    { at: 0, freq: 900, to: 260, dur: 0.45, wave: 'triangle', gain: 0.2 },
    { at: 0.5, freq: 190, to: 140, dur: 0.14, wave: 'sine', gain: 0.25 },
  ],
};

/** Peak estimate (sum of simultaneous note gains) — used by tests to guarantee no clipping. */
export function peakGain(notes: readonly Note[]): number {
  let peak = 0;
  for (const n of notes) {
    const overlap = notes
      .filter((m) => m.at < n.at + n.dur && n.at < m.at + m.dur)
      .reduce((s, m) => s + m.gain, 0);
    peak = Math.max(peak, overlap);
  }
  return peak;
}
