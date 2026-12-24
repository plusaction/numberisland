import { describe, expect, it } from 'vitest';
import { speechText } from '../../src/infra/tts/tts';

describe('(원칙 P4) 읽어 주기 문장 다듬기', () => {
  it('drops pictures and says number sentences as words', () => {
    expect(speechText('🐙 젤리 문어랑 카드 배틀!')).toBe('젤리 문어랑 카드 배틀!');
    expect(speechText('12 − 7 = 5! 이제 5 남았어!')).toBe('12 빼기 7은 5! 이제 5 남았어!');
    expect(speechText('🍄 버섯 8조각, 🧀 치즈 4조각! 모두 몇 조각?')).toBe(
      '버섯 8조각, 치즈 4조각! 모두 몇 조각?',
    );
    expect(speechText('3 + 4 = 7')).toBe('3 더하기 4는 7');
    expect(speechText('5 + □ = 9')).toBe('5 더하기 어떤 수는 9');
    // every last digit takes its own particle, and 10 · 100 end in 십 · 백
    const said = (n: number) => speechText(`${n} = 1`);
    for (const n of [2, 4, 5, 9, 12, 34]) expect(said(n)).toBe(`${n}는 1`);
    for (const n of [0, 1, 3, 6, 7, 8, 10, 100]) expect(said(n)).toBe(`${n}은 1`);
    expect(speechText('👑 VIP 손님!')).toBe('VIP 손님!');
    expect(speechText('🏁')).toBe('');
  });
});
