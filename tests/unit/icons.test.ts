/** Our own drawn icons (V3 4.3, P3): the shared screens never fall back to the device's emoji font. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FAVORS } from '../../src/domain/favors';
import { ko } from '../../src/i18n/ko';

const svg = readFileSync('src/ui/icons/icons.svg', 'utf8');
const drawn = new Set([...svg.matchAll(/<symbol id="i([0-9a-f]+)"/g)].map((m) => m[1]));
const has = (e: string) => drawn.has((e.codePointAt(0) ?? 0).toString(16));
const PICTURE = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{26FF}\u{2728}\u{2B50}\u{23E9}-\u{23FA}]/gu;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
}
/** Code without its comments. */
const code = (p: string) =>
  readFileSync(p, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|\s)\/\/.*$/gm, '');

describe('[F1][F7] (원칙 P3) 직접 그린 아이콘', () => {
  it('every picture named in the shared screens and the stages has its drawing', () => {
    const missing: string[] = [];
    for (const p of [...files('src/ui'), ...files('src/stages'), ...files('src/app')])
      for (const m of code(p).matchAll(PICTURE)) if (!has(m[0])) missing.push(`${p}: ${m[0]}`);
    expect(missing).toEqual([]);
  });
  it('no screen writes a picture as text: it goes through <Icon>', () => {
    const bad: string[] = [];
    for (const p of files('src/ui'))
      for (const line of code(p).split('\n')) {
        // a picture right inside the markup ("> 🎁 {…}"), not a quoted name handed to <Icon>
        const text = line.replace(/'[^']*'|"[^"]*"|`[^`]*`/g, '');
        if (PICTURE.test(text)) bad.push(`${p}: ${line.trim()}`);
        PICTURE.lastIndex = 0;
      }
    expect(bad).toEqual([]);
  });
  it('the badges and the islands have theirs', () => {
    for (const e of [...Object.values(ko.badges.icons), ...ko.islands.icons]) expect(has(e), e).toBe(true);
  });
  it('every thing a favour leaves on the island has its picture (v4.1)', () => {
    const ids = Object.values(FAVORS).flatMap((l) => l.map((f) => f.id));
    for (const id of ids) expect(svg.includes(`<symbol id="t-${id}"`), id).toBe(true);
  });
  it('drawings hold no text and no outside links', () => {
    expect(svg).not.toMatch(/<text|<image|<script|href=/);
  });
});
