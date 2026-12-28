import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { dexOpen } from '../../src/domain/dex/dex';
import { noFestivals } from '../../src/domain/festival';
import { keyringsOpen, keyringsWorn } from '../../src/domain/keyrings';
import { decorOn } from '../../src/domain/meta';
import { defaultProfile, HISTORY_LIMIT, pushHistory } from '../../src/domain/profile';
import { ISLAND_STAGES, STAGE_IDS } from '../../src/domain/stage/types';
import { parseProfile } from '../../src/infra/storage/schema';
import { exportProfiles, importProfiles, memoryStore, openStore } from '../../src/infra/storage/store';

const now = '2026-10-20T09:00:00.000Z';

describe('[P4] 데이터 안정성', () => {
  it('IndexedDB round-trip keeps every field', async () => {
    const store = await openStore();
    expect(store.persistent).toBe(true);
    const p = defaultProfile('p1', '하늘', now);
    p.economy.coins = 42;
    p.stageStats.fishing = { stars: 3, plays: 2, bestCorrect: 8 };
    await store.putProfile(p);
    expect(await store.getProfile('p1')).toEqual(p);
  });

  it('max 3 profiles', async () => {
    const s = memoryStore();
    for (const id of ['a', 'b', 'c']) await s.putProfile(defaultProfile(id, id, now));
    await expect(s.putProfile(defaultProfile('d', 'd', now))).rejects.toThrow();
  });

  it('gzip export → import round-trip', async () => {
    const ps = [defaultProfile('x', '별', now), defaultProfile('y', '달', now)];
    const blob = await exportProfiles(ps);
    expect(blob.size).toBeGreaterThan(50);
    expect(await importProfiles(blob)).toEqual(ps);
  });

  it('rejects files that are not backups', async () => {
    const blob = new Blob([JSON.stringify({ hello: 1 })]);
    const gz = await new Response(blob.stream().pipeThrough(new CompressionStream('gzip'))).blob();
    await expect(importProfiles(gz)).rejects.toThrow();
  });

  it('corrupt fields are repaired without losing valid progress (P2)', () => {
    const p = defaultProfile('z', '구름', now) as unknown as Record<string, unknown>;
    (p.economy as { coins: number }).coins = 77;
    p.settings = { broken: true };
    p.adaptive = 'garbage';
    const { profile, repaired } = parseProfile(p, now);
    expect(profile.economy.coins).toBe(77);
    expect(repaired.some((r) => r.startsWith('reset settings'))).toBe(true);
    expect(repaired).toContain('reset adaptive');
    expect(profile.settings.term).toBe('1-2');
  });

  it('a v3 save (before badges / friend / stamps) keeps everything earned when it becomes v4', () => {
    const p = defaultProfile('k', '별', now) as unknown as Record<string, unknown>;
    for (const k of ['badges', 'friendFed', 'decorSeen', 'stamps']) delete p[k];
    p.version = 3;
    p.economy = { coins: 321, snacks: 17 };
    p.trophies = { total: 12 };
    p.toys = ['top', 'robot'];
    p.bombEasyStep = 4;
    const { profile, repaired } = parseProfile(p, now);
    expect(repaired).toEqual([
      'migrated to v4',
      'migrated to v5',
      'migrated to v6',
      'migrated to v7',
      'migrated to v8',
      'migrated to v9',
      'migrated to v10',
      'migrated to v11',
      'migrated to v12',
      'migrated to v13',
      'migrated to v14',
      'migrated to v15',
      'migrated to v16',
      'migrated to v17',
      'migrated to v18',
    ]);
    expect(profile.economy).toEqual({ coins: 321, snacks: 17 });
    expect(profile.trophies.total).toBe(12);
    expect(profile.toys).toEqual(['top', 'robot']);
    expect(profile.bombEasyStep).toBe(4);
    expect(profile.badges).toEqual([]);
  });

  it('a v4 save gets the number step ① and vibration on, keeping every other setting (D61)', () => {
    const p = defaultProfile('s', '숲', now) as unknown as Record<string, unknown>;
    const st = { ...(p.settings as Record<string, unknown>) };
    delete st.numberStep;
    delete st.haptics;
    st.tts = false;
    st.volumes = { bgm: 0.25, sfx: 0.4, voice: 0.4 };
    p.settings = st;
    p.version = 4;
    p.economy = { coins: 99, snacks: 3 };
    const { profile, repaired } = parseProfile(p, now);
    expect(repaired).toEqual([
      'migrated to v5',
      'migrated to v6',
      'migrated to v7',
      'migrated to v8',
      'migrated to v9',
      'migrated to v10',
      'migrated to v11',
      'migrated to v12',
      'migrated to v13',
      'migrated to v14',
      'migrated to v15',
      'migrated to v16',
      'migrated to v17',
      'migrated to v18',
    ]);
    expect(profile.settings.numberStep).toBe(1);
    expect(profile.settings.haptics).toBe(true);
    expect(profile.settings.tts).toBe(false);
    expect(profile.settings.volumes.bgm).toBe(0.25);
    expect(profile.economy.coins).toBe(99);
  });

  it('a v5 save gets five maps per stage with the first one open, keeping everything else (D62)', () => {
    const p = defaultProfile('t', '해', now) as unknown as Record<string, unknown>;
    delete p.maps;
    p.version = 5;
    p.economy = { coins: 50, snacks: 2 };
    const { profile, repaired } = parseProfile(p, now);
    expect(repaired).toEqual([
      'migrated to v6',
      'migrated to v7',
      'migrated to v8',
      'migrated to v9',
      'migrated to v10',
      'migrated to v11',
      'migrated to v12',
      'migrated to v13',
      'migrated to v14',
      'migrated to v15',
      'migrated to v16',
      'migrated to v17',
      'migrated to v18',
    ]);
    expect(profile.maps.fishing).toBe(1);
    expect(profile.maps.race).toBe(1);
    expect(profile.economy.coins).toBe(50);
  });

  it('a v6 save gets the rainbow island stages, starting on island 1, keeping everything else (D64)', () => {
    const p = defaultProfile('t', '해', now) as unknown as Record<string, unknown>;
    p.version = 6;
    delete p.lastIsland;
    delete p.island2Seen;
    const stats = p.stageStats as Record<string, unknown>;
    const maps = p.maps as Record<string, unknown>;
    for (const id of ['frog', 'scale', 'fruit']) {
      delete stats[id];
      delete maps[id];
    }
    maps.fishing = 3;
    p.economy = { coins: 70, snacks: 1 };
    const { profile, repaired } = parseProfile(p, now);
    expect(repaired).toEqual([
      'migrated to v7',
      'migrated to v8',
      'migrated to v9',
      'migrated to v10',
      'migrated to v11',
      'migrated to v12',
      'migrated to v13',
      'migrated to v14',
      'migrated to v15',
      'migrated to v16',
      'migrated to v17',
      'migrated to v18',
    ]);
    expect(profile.lastIsland).toBe(1);
    expect(profile.island2Seen).toBe(false);
    expect(profile.maps.frog).toBe(1);
    expect(profile.maps.fishing).toBe(3);
    expect(profile.stageStats.fruit.plays).toBe(0);
    expect(profile.economy.coins).toBe(70);
  });

  it('[D66] migrates v7 → v8: the all-islands switch starts off, other settings kept', () => {
    const p = defaultProfile('t', '해', now) as unknown as Record<string, unknown>;
    p.version = 7;
    const set = p.settings as Record<string, unknown>;
    delete set.allIslands;
    set.numberStep = 3;
    const { profile, repaired } = parseProfile(p, now);
    expect(repaired).toEqual([
      'migrated to v8',
      'migrated to v9',
      'migrated to v10',
      'migrated to v11',
      'migrated to v12',
      'migrated to v13',
      'migrated to v14',
      'migrated to v15',
      'migrated to v16',
      'migrated to v17',
      'migrated to v18',
    ]);
    expect(profile.settings.allIslands).toBe(false);
    expect(profile.settings.numberStep).toBe(3);
  });

  it('[D70] migrates v8 → v9: five new rainbow stages get empty records, everything earned kept', () => {
    const p = defaultProfile('t', '해', now) as unknown as Record<string, unknown>;
    p.version = 8;
    for (const k of ['stageStats', 'tutorialSeen', 'maps']) {
      const rec = p[k] as Record<string, unknown>;
      for (const s of ['bubble', 'train', 'bee', 'castle', 'rocket']) delete rec[s];
    }
    (p.stageStats as Record<string, { stars: number }>).frog = {
      stars: 3,
      plays: 4,
      bestCorrect: 6,
    } as never;
    (p.maps as Record<string, number>).frog = 4;
    const { profile, repaired } = parseProfile(p, now);
    expect(repaired).toEqual([
      'migrated to v9',
      'migrated to v10',
      'migrated to v11',
      'migrated to v12',
      'migrated to v13',
      'migrated to v14',
      'migrated to v15',
      'migrated to v16',
      'migrated to v17',
      'migrated to v18',
    ]);
    expect(profile.stageStats.bubble).toEqual({ stars: 0, plays: 0, bestCorrect: 0 });
    expect(profile.tutorialSeen.rocket).toBe(false);
    expect(profile.maps.castle).toBe(1);
    expect(profile.stageStats.frog.stars).toBe(3);
    expect(profile.maps.frog).toBe(4);
  });

  it('[V2 6.5] migrates v9 → v10: the wrong-answer notebook starts empty, everything else kept', () => {
    const p = defaultProfile('n', '별', now) as unknown as Record<string, unknown>;
    p.version = 9;
    delete p.notebookDone;
    (p.economy as { coins: number }).coins = 77;
    const { profile, repaired } = parseProfile(p, now);
    expect(repaired).toEqual([
      'migrated to v10',
      'migrated to v11',
      'migrated to v12',
      'migrated to v13',
      'migrated to v14',
      'migrated to v15',
      'migrated to v16',
      'migrated to v17',
      'migrated to v18',
    ]);
    expect(profile.notebookDone).toEqual([]);
    expect(profile.economy.coins).toBe(77);
  });

  it('[V2 7.3] migrates v10 → v11: the cloud island stages get empty records, earned progress stays', () => {
    const p = defaultProfile('m', '바다', now) as unknown as Record<string, unknown>;
    p.version = 10;
    delete p.island3Seen;
    const stats = p.stageStats as Record<string, unknown>;
    delete stats.elevator;
    (stats.frog as { plays: number }).plays = 4;
    (p.economy as { coins: number }).coins = 321;
    const { profile, repaired } = parseProfile(p, now);
    expect(repaired).toEqual([
      'migrated to v11',
      'migrated to v12',
      'migrated to v13',
      'migrated to v14',
      'migrated to v15',
      'migrated to v16',
      'migrated to v17',
      'migrated to v18',
    ]);
    expect(profile.island3Seen).toBe(false);
    expect(profile.stageStats.elevator).toEqual({ stars: 0, plays: 0, bestCorrect: 0 });
    expect(profile.stageStats.frog.plays).toBe(4);
    expect(profile.economy.coins).toBe(321);
  });

  it('[A2] migrates v12 → v13: the number tree is filled from the kept answers, old fruits and history stay', () => {
    const p = defaultProfile('t', '해', now) as unknown as Record<string, unknown>;
    p.version = 12;
    delete p.grown;
    delete p.rightDays;
    p.history = [1, 2, 3].map((i) => ({
      qid: `q${i}`,
      skill: 'ADD_CARRY',
      level: 'A2',
      correct: i < 3,
      hints: 0,
      ms: 900,
      given: 1,
      answer: 1,
      at: '2026-12-20T15:30:00.000Z',
      stage: 'fishing',
    }));
    (p.adaptive as { mastery: Record<string, number> }).mastery.SUB_BORROW = 0.95;
    const { profile, repaired } = parseProfile(p, now, -540);
    expect(repaired).toEqual([
      'migrated to v13',
      'migrated to v14',
      'migrated to v15',
      'migrated to v16',
      'migrated to v17',
      'migrated to v18',
    ]);
    expect(profile.grown.ADD_CARRY).toBe(2);
    expect(profile.grown.SUB_BORROW).toBe(30);
    expect(profile.rightDays).toEqual([{ d: '2026-12-21', n: 2 }]);
    expect(profile.history).toHaveLength(3);
    // one broken count is put right alone; the other branches keep theirs
    const hurt = { ...profile, grown: { ...profile.grown, SUB_BORROW: 'x' } };
    expect(parseProfile(hurt, now).profile.grown).toMatchObject({ ADD_CARRY: 2, SUB_BORROW: 0 });
  });

  it('[A5] migrates v13 → v14: no map is promised yet; a broken promise is dropped alone', () => {
    const p = defaultProfile('g', '별', now) as unknown as Record<string, unknown>;
    p.version = 13;
    delete p.gift;
    (p.economy as { coins: number }).coins = 77;
    const { profile, repaired } = parseProfile(p, now);
    expect(repaired).toEqual([
      'migrated to v14',
      'migrated to v15',
      'migrated to v16',
      'migrated to v17',
      'migrated to v18',
    ]);
    expect(profile.gift).toBeNull();
    expect(profile.economy.coins).toBe(77);
    const kept = { ...profile, gift: { day: '2026-12-20', stage: 'pizza', map: 2 } };
    expect(parseProfile(kept, now).profile.gift).toEqual(kept.gift);
    const hurt = parseProfile(
      { ...profile, gift: { day: '2026-12-20', stage: 'pizza', map: 9 } },
      now,
    ).profile;
    expect(hurt.gift === null || (hurt.gift.map >= 1 && hurt.gift.map <= 4)).toBe(true);
    expect(hurt.economy.coins).toBe(77);
  });

  it('[P6] migrates v14 → v15: no festival held yet, every star kept; a broken entry is put right alone', () => {
    const p = defaultProfile('f', '별', now) as unknown as Record<string, unknown>;
    p.version = 14;
    delete p.festivals;
    (p.stageStats as { bomb: { stars: number } }).bomb.stars = 3;
    const { profile, repaired } = parseProfile(p, now);
    expect(repaired).toEqual(['migrated to v15', 'migrated to v16', 'migrated to v17', 'migrated to v18']);
    expect(profile.festivals).toEqual(noFestivals());
    expect(profile.stageStats.bomb.stars).toBe(3);
    const hurt = {
      ...profile,
      festivals: { 1: { held: 2, worn: 1 }, 2: { held: 9, worn: 1 }, 3: 'x' },
    };
    const back = parseProfile(hurt, now).profile.festivals;
    expect(back[1]).toEqual({ held: 2, worn: 1 });
    expect(back[2]).toEqual({ held: 3, worn: 1 }); // past the top: the top (P2)
    expect(back[3]).toEqual({ held: 0, worn: 0 });
  });

  it('[P2] migrates v16 → v17 (V3.1): what the quicker marks had opened stays open, one by one', () => {
    const now = '2026-12-25T00:00:00.000Z';
    const make = (plays: number, badges: number, coins: number) => {
      const p = defaultProfile('k', '지킴이', now) as unknown as Record<string, unknown>;
      p.version = 16;
      delete p.kept;
      p.badges = Array.from({ length: badges }, (_, i) => `pizza.${i}`);
      p.economy = { coins, snacks: 4 };
      p.keyringsOn = badges ? ['shape.0'] : [];
      const stats = p.stageStats as Record<string, { plays: number }>;
      for (const s of STAGE_IDS) stats[s] = { ...(stats[s] as { plays: number }), plays };
      return p;
    };
    const oldRings = (n: number) => (n <= 20 ? n : Math.min(40, 20 + Math.floor((n - 20) / 2)));
    const oldDecor = [
      30, 70, 120, 180, 260, 350, 460, 600, 760, 950, 1300, 1800, 2500, 3400, 4500, 6000, 8000,
    ];
    for (const [plays, badges, coins] of [
      [0, 0, 0],
      [1, 3, 879],
      [3, 27, 2100],
      [5, 60, 5000],
      [6, 72, 9000],
    ] as const) {
      const { profile, repaired } = parseProfile(make(plays, badges, coins), now);
      expect(repaired).toEqual(['migrated to v17', 'migrated to v18']);
      const perGame = [1, 3, 6].filter((n) => plays >= n).length;
      expect(dexOpen(profile).length).toBeGreaterThanOrEqual(perGame * STAGE_IDS.length);
      expect(keyringsOpen(profile)).toHaveLength(oldRings(badges));
      expect(keyringsWorn(profile.keyringsOn, profile)).toHaveLength(badges ? 1 : 0);
      expect(decorOn(profile, 1) + decorOn(profile, 2)).toBe(oldDecor.filter((n) => coins >= n).length);
      expect(profile.economy).toEqual({ coins, snacks: 4 });
      // saved and read again: nothing is counted a second time
      expect(parseProfile(JSON.parse(JSON.stringify(profile)), now).profile).toEqual(profile);
    }
  });

  it('[V3 5.1] migrates v15 → v16: the coral village is new, everything earned and every festival stays', () => {
    const p = defaultProfile('c', '산호', now) as unknown as Record<string, unknown>;
    p.version = 15;
    delete p.island4Seen;
    p.lastIsland = 3;
    p.festivals = { 1: { held: 3, worn: 2 }, 2: { held: 1, worn: 0 }, 3: { held: 2, worn: 2 } };
    for (const rec of ['stageStats', 'tutorialSeen', 'maps'])
      for (const s of ISLAND_STAGES[4]) delete (p[rec] as Record<string, unknown>)[s];
    (p.stageStats as { parcel: object }).parcel = { stars: 3, plays: 9, bestCorrect: 8 };
    (p.maps as { parcel: number }).parcel = 4;
    const { profile, repaired } = parseProfile(p, now);
    expect(repaired).toEqual(['migrated to v16', 'migrated to v17', 'migrated to v18']);
    expect(profile.island4Seen).toBe(false);
    expect(profile.lastIsland).toBe(3);
    expect(profile.stageStats.parcel).toEqual({ stars: 3, plays: 9, bestCorrect: 8 });
    expect(profile.maps.parcel).toBe(4);
    expect(profile.festivals).toEqual({
      1: { held: 3, worn: 2 },
      2: { held: 1, worn: 0 },
      3: { held: 2, worn: 2 },
      4: { held: 0, worn: 0 },
    });
    for (const s of ISLAND_STAGES[4]) {
      expect(profile.stageStats[s]).toEqual({ stars: 0, plays: 0, bestCorrect: 0 });
      expect(profile.maps[s]).toBe(1);
      expect(profile.tutorialSeen[s]).toBe(false);
    }
    // the child comes back to the coral village once it was the last one shown
    expect(parseProfile({ ...profile, lastIsland: 4 }, now).profile.lastIsland).toBe(4);
    expect(parseProfile({ ...profile, lastIsland: 5 }, now).profile.lastIsland).toBe(1);
  });

  it('[P1] migrates v11 → v12: an empty bag, and the badges (so the keyrings) are all kept', () => {
    const p = defaultProfile('m', '바다', now) as unknown as Record<string, unknown>;
    p.version = 11;
    delete p.keyringsOn;
    p.badges = ['frog.noHint', 'frog.perfect'];
    (p.economy as { coins: number }).coins = 321;
    const { profile, repaired } = parseProfile(p, now);
    expect(repaired).toEqual([
      'migrated to v12',
      'migrated to v13',
      'migrated to v14',
      'migrated to v15',
      'migrated to v16',
      'migrated to v17',
      'migrated to v18',
    ]);
    expect(profile.keyringsOn).toEqual([]);
    expect(profile.badges).toEqual(['frog.noHint', 'frog.perfect']);
    expect(profile.economy.coins).toBe(321);
    // a broken bag entry drops only itself
    const fixed = parseProfile({ ...profile, keyringsOn: ['shape.0', 7] }, now).profile;
    expect(fixed.keyringsOn).toEqual(['shape.0']);
    expect(fixed.badges).toHaveLength(2);
  });

  it('migrates v0 drafts and refuses newer versions', () => {
    const p = defaultProfile('m', '바다', now) as unknown as Record<string, unknown>;
    delete p.firsts;
    p.version = 0;
    const { profile, repaired } = parseProfile(p, now);
    expect(profile.version).toBe(18);
    expect(profile.bombEasyStep).toBe(1);
    expect(repaired).toContain('migrated to v1');
    expect(repaired).toContain('migrated to v2');
    expect(repaired).toContain('migrated to v3');
    expect(repaired).toContain('migrated to v4');
    expect(profile.toys).toEqual([]);
    expect(profile).toMatchObject({ badges: [], friendFed: 0, decorSeen: 0, stamps: [] });
    expect(() => parseProfile({ ...p, version: 99 }, now)).toThrow();
  });

  it('one bad history entry drops only that entry; negative coins clamp, snacks kept; one bad stage keeps the rest', () => {
    const base = defaultProfile('f', '꽃', now);
    const entry = {
      qid: 'q',
      skill: 'ADD_CARRY',
      level: 'A2',
      correct: true,
      hints: 0,
      ms: 1,
      given: 1,
      answer: 1,
      at: now,
      stage: 'fishing',
    } as const;
    const raw = structuredClone(base) as unknown as Record<string, unknown>;
    raw.history = [entry, { ...entry, skill: 'NOPE' }, entry];
    raw.economy = { coins: -1, snacks: 50 };
    raw.stageStats = {
      ...base.stageStats,
      fishing: { stars: 3, plays: 4, bestCorrect: 8 },
      bomb: { stars: 9 },
    };
    (raw.adaptive as { mastery: Record<string, unknown> }).mastery.ADD_CARRY = 'x';
    (raw.adaptive as { level: string }).level = 'B3';
    const { profile } = parseProfile(raw, now);
    expect(profile.history).toHaveLength(2);
    expect(profile.economy).toEqual({ coins: 0, snacks: 50 });
    expect(profile.stageStats.fishing.stars).toBe(3);
    expect(profile.stageStats.bomb.stars).toBe(3); // past the top: the top (P2)
    expect(profile.adaptive.level).toBe('B3');
    expect(profile.adaptive.mastery.SUB_BORROW).toBe(base.adaptive.mastery.SUB_BORROW);
  });

  it('saver: debounced write, pagehide flush, failed write is retried not lost', async () => {
    const s = memoryStore();
    const failing = {
      ...s,
      putProfile: async () => {
        throw new Error('quota');
      },
    };
    const { createSaver } = await import('../../src/infra/storage/store');
    const saver = createSaver(failing, 10);
    saver.save(defaultProfile('s', 's', now));
    await saver.flush();
    expect(saver.pending?.id).toBe('s');
    saver.dispose();
    const ok = createSaver(s, 10);
    ok.save(defaultProfile('t', 't', now));
    await ok.flush();
    expect(ok.pending).toBeNull();
    expect(await s.getProfile('t')).not.toBeNull();
    ok.dispose();
  });

  it('history is a ring buffer of 500', () => {
    let h = defaultProfile('h', 'h', now).history;
    for (let i = 0; i < 600; i++) {
      h = pushHistory(h, {
        qid: `q${i}`,
        skill: 'ADD_CARRY',
        level: 'A2',
        correct: true,
        hints: 0,
        ms: 1000,
        given: 1,
        answer: 1,
        at: now,
        stage: 'fishing',
      });
    }
    expect(h).toHaveLength(HISTORY_LIMIT);
    expect(h[0]?.qid).toBe('q100');
  });
});
