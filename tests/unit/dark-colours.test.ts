import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * V2 3.3 — "no dark colours" kept as a rule, not a habit: every colour written in the 3D scenes is light
 * (HSL lightness ≥ 0.3), except the few dark accents that are meant to be dark and small. Map skies may be
 * written dark: they are lifted to a soft dusk at runtime (MOOD_FLOOR, D69, tested in graphics-audit).
 */
const ALLOWED: Record<string, string> = {
  '#3b3355': 'ink: outlines, number digits, eyes (the one dark tone, small)',
  '#2b2f3a': 'portal toys: eyes only',
  '#2a2440': 'little critters: eyes only',
  '#0b5f86': 'deep water at the bottom of the sea shader (mixed with #2fb4cc toward the surface)',
  '#3a2a66': 'slime contact shadow tint (a shadow, never a surface)',
};

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
  });
}

function lightness(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255) as [
    number,
    number,
    number,
  ];
  return (Math.max(r, g, b) + Math.min(r, g, b)) / 2;
}

describe('[F1] 어두운 색 금지 (V2 3.3)', () => {
  it('scene colours are light; dark ones only in the allow-list or a map sky', () => {
    const bad: string[] = [];
    for (const f of [...files('src/stages'), ...files('src/scenes'), ...files('src/engine')]) {
      if (/maps\.ts$/.test(f)) continue; // skies: lifted at runtime (D69)
      for (const m of readFileSync(f, 'utf8').matchAll(/'(#[0-9a-fA-F]{6})'/g)) {
        const hex = (m[1] as string).toLowerCase();
        if (lightness(hex) < 0.3 && !ALLOWED[hex]) bad.push(`${f}: ${hex}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
