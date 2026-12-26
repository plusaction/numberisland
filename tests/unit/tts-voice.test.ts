import { afterEach, describe, expect, it, vi } from 'vitest';
import { speak } from '../../src/infra/tts/tts';
import { SpeakButton } from '../../src/ui/components/SpeakButton';

/** [V3.1 5.5] The read-aloud button really speaks, on a Korean voice of the device only, and hides without one. */
const ko = { lang: 'ko-KR', localService: true, name: '유나' };
const cloud = { lang: 'ko-KR', localService: false, name: 'Google 한국의' };
const en = { lang: 'en-US', localService: true, name: 'Sam' };

function device(voices: unknown[]) {
  const said: { text: string; lang: string; voice: unknown }[] = [];
  vi.stubGlobal('speechSynthesis', {
    getVoices: () => voices,
    cancel: vi.fn(),
    speak: (u: { text: string; lang: string; voice: unknown }) => said.push(u),
  });
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      lang = '';
      voice: unknown = null;
      constructor(readonly text: string) {}
    },
  );
  return said;
}
afterEach(() => vi.unstubAllGlobals());

describe('[V3.1 5.5] 읽어 주기 단추', () => {
  it('a press reads the line with the Korean voice of the device', () => {
    const said = device([en, cloud, ko]);
    const button = SpeakButton({ text: '8 + 5 = 13' }) as { props: { onClick(): void } } | null;
    button?.props.onClick();
    expect(said).toHaveLength(1);
    expect(said[0]).toMatchObject({ text: '8 더하기 5는 13', lang: 'ko-KR', voice: ko });
  });

  it('no Korean voice on the device (none, or only one that asks a server): no button and no sound', () => {
    for (const voices of [[], [en], [cloud]]) {
      const said = device(voices);
      expect(SpeakButton({ text: '안녕' })).toBeNull();
      expect(speak('안녕')).toBe(false);
      expect(said).toHaveLength(0);
    }
    vi.unstubAllGlobals();
    expect(SpeakButton({ text: '안녕' })).toBeNull();
  });
});
