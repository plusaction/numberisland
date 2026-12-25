/** The subset fonts must hold every character the game can show (else run `pnpm fonts:subset`). */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GLYPHS } from '../../src/engine/numbers/atlas';
import { ko } from '../../src/i18n/ko';

const covered = new Set(JSON.parse(readFileSync('src/assets/fonts/glyphs.json', 'utf8')) as string);
const shown = (c: string) =>
  (c.codePointAt(0) ?? 0) > 0x7e &&
  !/\p{Extended_Pictographic}|\p{Mn}|\p{Regional_Indicator}|\u{FE0F}|\u{200D}|\u{20E3}/u.test(c);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}

describe('[S1] (원칙 P1·P4) 글꼴 서브셋', () => {
  it('covers every non-emoji character of every string in ko.ts', () => {
    const text: string[] = [];
    const walk = (v: unknown): void => {
      if (typeof v === 'string') text.push(v);
      else if (typeof v === 'object' && v) for (const x of Object.values(v)) walk(x);
    };
    walk(ko);
    expect(text.length).toBeGreaterThan(500);
    const missing = [...new Set(text.join(''))].filter((c) => shown(c) && !covered.has(c));
    expect(missing, `run "pnpm fonts:subset" — missing: ${missing.join('')}`).toEqual([]);
  });
  it('covers every character written in the code (components, symbols, data; comments are never shown)', () => {
    const missing = new Set<string>();
    for (const f of files('src')) {
      const code = readFileSync(f, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|\s)\/\/.*$/gm, '$1');
      for (const c of code) if (shown(c) && !covered.has(c)) missing.add(c);
    }
    expect([...missing], `run "pnpm fonts:subset" — missing: ${[...missing].join('')}`).toEqual([]);
  });
  it('3D number labels only use glyphs the digit atlas draws (others would show as "?")', () => {
    const atlas = new Set<string>(GLYPHS);
    // every string literal handed to a NumberLabel in a stage or scene
    const bad: string[] = [];
    for (const f of files('src').filter((p) => /stages|scenes/.test(p))) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/new NumberLabel\(\s*'([^']*)'/g))
        for (const c of m[1] ?? '') if (!atlas.has(c) && c !== ' ') bad.push(`${f}: '${m[1]}'`);
      for (const m of src.matchAll(/[Ll]abel\w*\.set\(\s*'([^']*)'/g))
        for (const c of m[1] ?? '') if (!atlas.has(c) && c !== ' ') bad.push(`${f}: set('${m[1]}')`);
    }
    expect(bad).toEqual([]);
  });
});
