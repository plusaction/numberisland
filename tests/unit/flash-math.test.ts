import { describe, expect, it } from 'vitest';
import { transitions, worstFlashesPerSecond } from '../e2e/flash-math';

const wave = (hz: number, lo: number, hi: number, seconds = 3, fps = 30) =>
  Array.from({ length: seconds * fps }, (_, i) => {
    const t = (i / fps) * 1000;
    return { t, L: Math.sin((2 * Math.PI * hz * t) / 1000) >= 0 ? hi : lo };
  });

describe('[S2] 번쩍임 세기 (WCAG 2.3.1 계산기)', () => {
  it('a steady screen and slow drifts are no flash', () => {
    expect(worstFlashesPerSecond(transitions(wave(0, 0.2, 0.2)))).toBe(0);
    const drift = Array.from({ length: 90 }, (_, i) => ({ t: (i / 30) * 1000, L: 0.2 + i * 0.001 }));
    expect(worstFlashesPerSecond(transitions(drift))).toBe(0);
  });
  it('a 5 Hz dark–bright flicker counts 5 flashes a second (fails the ≤ 3 rule)', () => {
    expect(worstFlashesPerSecond(transitions(wave(5, 0.05, 0.6)))).toBeGreaterThanOrEqual(4);
  });
  it('a 2 Hz flicker counts 2 (passes)', () => {
    expect(worstFlashesPerSecond(transitions(wave(2, 0.05, 0.6)))).toBe(2);
  });
  it('small swings (< 0.1) and swings that stay bright (darker side ≥ 0.8) do not count', () => {
    expect(worstFlashesPerSecond(transitions(wave(6, 0.3, 0.38)))).toBe(0);
    expect(worstFlashesPerSecond(transitions(wave(6, 0.82, 1)))).toBe(0);
  });
  it('still caught when sampled at 8 frames a second', () => {
    expect(worstFlashesPerSecond(transitions(wave(4, 0.05, 0.6, 3, 8)))).toBeGreaterThanOrEqual(3);
  });
});
