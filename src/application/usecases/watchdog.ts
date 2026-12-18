/**
 * Stage watchdog (V2 1.2): a child must never be left looking at a stage that ignores every tap. The rules
 * themselves cannot dead-end (tests/property/no-softlock), so what remains is the runtime and the screen
 * drifting apart from the session table — the input lock or sim pause left on, a hint session with no
 * panel to close, a tutorial session with no ghost hand. Pure: the screen samples, this says what to fix.
 */
import { type SessionState, sessionFlags } from '../machines';

export interface StageSample {
  session: SessionState;
  realtime: boolean;
  /** The runtime's own flags right now. */
  locked: boolean;
  paused: boolean;
  /** What is actually on screen. */
  hintPanelShown: boolean;
  tutorialShown: boolean;
}

export type StageFix = 'sync-lock' | 'sync-pause' | 'close-hint' | 'end-tutorial';
export const STAGE_FIXES: readonly StageFix[] = ['sync-lock', 'sync-pause', 'close-hint', 'end-tutorial'];

/** Mismatches between the session table and the runtime/screen in one sample. */
export function stageFixes(s: StageSample): StageFix[] {
  const want = sessionFlags(s.session, s.realtime);
  const out: StageFix[] = [];
  if (s.locked !== want.inputLocked) out.push('sync-lock');
  if (s.paused !== want.simPaused) out.push('sync-pause');
  if (s.session === 'hint' && !s.hintPanelShown) out.push('close-hint');
  if (s.session === 'tutorial' && !s.tutorialShown) out.push('end-tutorial');
  return out;
}

/** Samples in a row a mismatch must last before it is fixed (a panel opening or closing is not a fault). */
export const WATCHDOG_PATIENCE = 3;

export type WatchCounts = Readonly<Record<StageFix, number>>;
export const WATCH_START: WatchCounts = {
  'sync-lock': 0,
  'sync-pause': 0,
  'close-hint': 0,
  'end-tutorial': 0,
};

/** Count consecutive sightings; return the fixes whose mismatch has lasted long enough (then reset them). */
export function watch(
  prev: WatchCounts,
  seen: readonly StageFix[],
): { counts: WatchCounts; apply: StageFix[] } {
  const counts = { ...WATCH_START };
  const apply: StageFix[] = [];
  for (const f of STAGE_FIXES) {
    const n = seen.includes(f) ? prev[f] + 1 : 0;
    if (n >= WATCHDOG_PATIENCE) apply.push(f);
    else counts[f] = n;
  }
  return { counts, apply };
}
