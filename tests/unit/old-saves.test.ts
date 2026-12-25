import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { dexOpen } from '../../src/domain/dex/dex';
import { keyringsOpen } from '../../src/domain/keyrings';
import { decorOpen } from '../../src/domain/meta';
import { parseProfile } from '../../src/infra/storage/schema';

/**
 * [V3.1 4.4] Saves written by the real v2.0.0 and v3.0.0 code (a child playing 15 minutes a day, after 1, 10 and
 * 30 days; made with those versions' own simulation) with what was open there. In V3.1, where things open more
 * slowly, nothing is less and nothing is locked again (P2).
 */
interface Old {
  version: string;
  day: number;
  open: { decor: number; dex?: string[]; keyrings?: string[] };
  // biome-ignore lint/suspicious/noExplicitAny: a profile of an older version
  profile: any;
}
const saves = JSON.parse(
  gunzipSync(readFileSync(new URL('../fixtures/old-saves.json.gz', import.meta.url))).toString(),
) as Old[];

describe('[V3.1 4.4] v2.0·v3.0에서 만든 저장', () => {
  it('covers both versions', () => expect(new Set(saves.map((s) => s.version)).size).toBe(2));
  for (const s of saves)
    it(`v${s.version}, ${s.day}일째: 줄거나 다시 잠긴 것 0`, () => {
      const old = s.profile;
      const { profile: p } = parseProfile(structuredClone(old));
      expect(decorOpen(p)).toBeGreaterThanOrEqual(s.open.decor);
      expect(dexOpen(p).map((d) => d.id)).toEqual(expect.arrayContaining(s.open.dex ?? []));
      expect(keyringsOpen(p).map((k) => k.id)).toEqual(expect.arrayContaining(s.open.keyrings ?? []));
      expect(p.economy.coins).toBe(old.economy.coins);
      expect(p.economy.snacks).toBeGreaterThanOrEqual(old.economy.snacks);
      expect(p.trophies.total).toBeGreaterThanOrEqual(old.trophies.total);
      expect(p.friendFed).toBe(old.friendFed);
      expect(p.toys).toEqual(expect.arrayContaining(old.toys));
      expect(p.badges).toEqual(expect.arrayContaining(old.badges));
      for (const [stage, n] of Object.entries(old.maps))
        expect(p.maps[stage as keyof typeof p.maps] ?? 1, `${stage} maps`).toBeGreaterThanOrEqual(
          n as number,
        );
      for (const [stage, st] of Object.entries(
        old.stageStats as Record<string, { stars: number; plays: number }>,
      ))
        expect(p.stageStats[stage as keyof typeof p.stageStats], stage).toMatchObject({
          stars: st.stars,
          plays: st.plays,
        });
    });
});
