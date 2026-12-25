import { describe, expect, it } from 'vitest';
import { fmt } from '../../src/i18n/ko';

describe('[P4] 조사는 앞말의 소리를 따라감', () => {
  it('numbers and words pick 은/는, 이/가, 을/를, 과/와', () => {
    expect(fmt('{n}에서 {k}은 못 빼!', { n: 13, k: 42 })).toBe('13에서 42는 못 빼!');
    expect(fmt('{n}에서 {k}은 못 빼!', { n: 13, k: 20 })).toBe('13에서 20은 못 빼!');
    expect(fmt('{a}와 {b}를 모으면?', { a: 3, b: 6 })).toBe('3과 6을 모으면?');
    expect(fmt('{a}{unit}와 {b}{unit}.', { a: 5, b: 3, unit: '장' })).toBe('5장과 3장.');
    expect(fmt('{a}{unit}와 {b}{unit}.', { a: 5, b: 3, unit: '개' })).toBe('5개와 3개.');
  });
  it('a word that only starts like a particle is left alone', () => {
    expect(fmt('{n}이야! {n}가지', { n: 2 })).toBe('2이야! 2가지');
  });
});
