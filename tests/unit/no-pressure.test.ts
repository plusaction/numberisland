import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { defaultProfile } from '../../src/domain/profile';
import { applyRoundResult } from '../../src/domain/progression/progression';
import { PLAYABLE, type RoundResult } from '../../src/domain/stage/types';

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
const code = (path: string) =>
  readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|\s)\/\/.*$/gm, '');

describe('[A6] 기대감 윤리 — 뽑기도, 사라지는 보상도, 재촉도 없다', () => {
  it('the rules and the rewards never roll dice or read the clock themselves', () => {
    const pure = [
      ...files('src/domain'),
      ...files('src/application'),
      ...files('src/stages').filter((p) => p.endsWith('rules.ts')),
    ];
    expect(pure.length).toBeGreaterThan(60);
    const bad = pure.filter((p) => /Math\.random|Date\.now|performance\.now/.test(code(p)));
    expect(bad).toEqual([]);
  });

  it('nothing on screen hurries the child or says that something will go away', () => {
    const hurry = [
      /오늘만/,
      /한정/,
      /뽑기/,
      /마감/,
      /서둘/,
      /빨리/,
      /남은 시간/,
      /놓치/,
      /사라져/,
      /끝나기 전/,
    ];
    const text = code('src/i18n/ko.ts');
    expect(hurry.filter((re) => re.test(text)).map(String)).toEqual([]);
  });

  it('the same round pays the same on any day of the week, now or a year later, and replays the same', () => {
    const p = defaultProfile('p', '나', '2026-01-01T00:00:00.000Z');
    for (const stage of PLAYABLE) {
      const result = {
        stage,
        cleared: true,
        puzzles: 8,
        correct: 7,
        wrong: 1,
        hintsUsed: 0,
        stars: 3,
        coins: 40,
        answers: [],
        highlights: [],
      } as unknown as RoundResult;
      const pay = (at: string) => {
        const o = applyRoundResult(p, result, at, PLAYABLE);
        return [o.coins, o.trophies, o.newBadges, o.newDex, o.newKeyrings];
      };
      const first = pay('2026-03-02T05:00:00.000Z');
      for (let d = 3; d < 9; d++) expect(pay(`2026-03-0${d}T05:00:00.000Z`)).toEqual(first);
      expect(pay('2027-12-25T05:00:00.000Z')).toEqual(first);
    }
  });
});

describe('[A4] 창피 주는 말 없음 — 모든 화면 글자', () => {
  it('no line in the whole game (hints, help, results, menus) blames the child', () => {
    const shame = [
      /틀렸/,
      /실패/,
      /못\s*했/,
      /바보/,
      /겨우/,
      /또\s*틀/,
      /벌점/,
      /땡/,
      /그것도/,
      /힌트\s*(없이|안\s*쓰)/,
    ];
    // "힌트 없이 3번" is the name of a map goal or a badge (something to try, never a remark on a round)
    const text = code('src/i18n/ko.ts').replace(/mission: '[^']*'|noHint: '[^']*'/g, '');
    expect(shame.filter((re) => re.test(text)).map(String)).toEqual([]);
  });
});
