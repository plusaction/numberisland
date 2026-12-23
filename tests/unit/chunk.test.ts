import { afterEach, describe, expect, it, vi } from 'vitest';
import { extraImport, retryImport } from '../../src/infra/platform/chunk';

describe('지연 조각 로드 실패 — 다시 시도 (V3 V4)', () => {
  afterEach(() => vi.useRealTimers());
  it('a chunk that fails twice and then loads is used, with no reload', async () => {
    vi.useFakeTimers();
    let n = 0;
    const load = () =>
      ++n < 3
        ? Promise.reject(new Error('Failed to fetch dynamically imported module'))
        : Promise.resolve('ok');
    const p = retryImport(load, 3, 10);
    await vi.runAllTimersAsync();
    await expect(p).resolves.toBe('ok');
    expect(n).toBe(3);
  });
  it('gives up after the tries and rejects (the page then reloads once)', async () => {
    vi.useFakeTimers();
    let n = 0;
    const p = retryImport(
      () => {
        n++;
        return Promise.reject(new Error('gone'));
      },
      2,
      10,
    );
    const done = expect(p).rejects.toThrow('gone');
    await vi.runAllTimersAsync();
    await done;
    expect(n).toBe(2);
  });
  it('an extra (music, physics, glow) gives up quietly: it rejects and never reloads the page', async () => {
    vi.useFakeTimers();
    const reload = vi.fn();
    vi.stubGlobal('location', { reload });
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {} });
    const gone = () => Promise.reject(new Error('gone'));
    const quiet = expect(extraImport(gone, 2, 10)).rejects.toThrow('gone');
    await vi.runAllTimersAsync();
    await quiet;
    expect(reload).not.toHaveBeenCalled();
    const loud = expect(retryImport(gone, 2, 10)).rejects.toThrow('gone');
    await vi.runAllTimersAsync();
    await loud;
    expect(reload).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });
});
