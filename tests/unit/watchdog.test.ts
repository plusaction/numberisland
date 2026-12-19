import { describe, expect, it } from 'vitest';
import {
  type StageSample,
  stageFixes,
  WATCH_START,
  WATCHDOG_PATIENCE,
  watch,
} from '../../src/application/usecases/watchdog';

const ok: StageSample = {
  session: 'playing',
  realtime: false,
  locked: false,
  paused: false,
  hintPanelShown: false,
  tutorialShown: false,
};

describe('[V2 1.2] stage watchdog', () => {
  it('a healthy stage needs no fix', () => {
    expect(stageFixes(ok)).toEqual([]);
    expect(stageFixes({ ...ok, session: 'hint', hintPanelShown: true })).toEqual([]);
    expect(
      stageFixes({ ...ok, session: 'hint', realtime: true, paused: true, hintPanelShown: true }),
    ).toEqual([]);
    expect(stageFixes({ ...ok, session: 'tutorial', locked: true, tutorialShown: true })).toEqual([]);
  });
  it('a lock or pause left on while playing, or a hint/tutorial session with nothing on screen, is found', () => {
    expect(stageFixes({ ...ok, locked: true })).toEqual(['sync-lock']);
    expect(stageFixes({ ...ok, paused: true })).toEqual(['sync-pause']);
    expect(stageFixes({ ...ok, session: 'hint' })).toEqual(['close-hint']);
    expect(stageFixes({ ...ok, session: 'tutorial', locked: true })).toEqual(['end-tutorial']);
  });
  it('fixes only a mismatch that lasts, then starts counting again', () => {
    let c = WATCH_START;
    for (let i = 1; i < WATCHDOG_PATIENCE; i++) {
      const r = watch(c, ['sync-lock']);
      expect(r.apply).toEqual([]);
      c = r.counts;
    }
    const r = watch(c, ['sync-lock']);
    expect(r.apply).toEqual(['sync-lock']);
    expect(r.counts['sync-lock']).toBe(0);
    // a blip that goes away is forgotten
    expect(watch({ ...WATCH_START, 'close-hint': 2 }, []).counts['close-hint']).toBe(0);
  });
});
