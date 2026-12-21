/**
 * Game store (zustand vanilla, shared by React UI and the game core). Holds screen + profile state only;
 * persistence is wired in infra by subscribing to `profile`.
 */
import { subscribeWithSelector } from 'zustand/middleware';
import { createStore } from 'zustand/vanilla';
import { BALANCE } from '../../domain/balance';
import { lowRunAfter } from '../../domain/edu/steps';
import { allows } from '../../domain/fsm';
import type { Profile } from '../../domain/profile';
import type { ApplyOutcome } from '../../domain/progression/progression';
import { ISLAND_STAGES, type IslandId, type RoundResult, type StageId } from '../../domain/stage/types';
import { SCREENS, type Screen } from '../machines';

export type { Screen } from '../machines';

export interface GameState {
  screen: Screen;
  profile: Profile | null;
  selected: StageId;
  /** Map picked on the island card per stage (unset = the newest open map). */
  mapPick: Partial<Record<StageId, number>>;
  lastResult: RoundResult | null;
  lastOutcome: ApplyOutcome | null;
  storageWarning: boolean;
  /** Incremented to restart the same stage ("다시 하기"). */
  runId: number;
  /** 👫 번갈아 하기: two children take the puzzles in turn (V2 Phase 8; not saved — picked on the card). */
  players: 1 | 2;
  /** 🤝 둘이 동시에 (V3 2.2): with two players, both play at once side by side instead of in turn. */
  together: boolean;
  /** The two seats' tallies of the round just finished in turn mode (null when played alone). */
  lastDuo: Record<1 | 2, { solved: number; clean: number }> | null;
  /** Rounds in a row with ≤ 1 star above step ① (V2 R2, this visit only): at 3 the island offers a step easier. */
  lowRuns: number;
}

export interface GameActions {
  go(screen: Screen): void;
  setProfile(p: Profile): void;
  select(stage: StageId): void;
  /** Show the other island (D64): its first stage is picked and the island is remembered in the profile. */
  sail(island: IslandId): void;
  pickMap(stage: StageId, map: number): void;
  finishRound(result: RoundResult, outcome: ApplyOutcome): void;
  restart(): void;
  setStorageWarning(on: boolean): void;
  setPlayers(n: 1 | 2): void;
  /** Turn 🤝 둘이 동시에 on (two players at once) or off (back to one player). */
  setTogether(on: boolean): void;
  setDuo(d: Record<1 | 2, { solved: number; clean: number }> | null): void;
  /** Answer the "한 단계 쉽게?" card: yes → one number step down; either way the count starts again. */
  answerEasier(yes: boolean): void;
}

export type GameStore = ReturnType<typeof createGameStore>;

export function createGameStore() {
  return createStore<GameState & GameActions>()(
    subscribeWithSelector((set) => ({
      screen: 'boot',
      profile: null,
      selected: 'fishing',
      mapPick: {},
      lastResult: null,
      lastOutcome: null,
      storageWarning: false,
      runId: 0,
      players: 1,
      together: false,
      lastDuo: null,
      lowRuns: 0,
      // screens follow the SCREENS machine: a move it does not list is refused (and reported), never applied
      go: (screen) =>
        set((s) => {
          if (s.screen === screen) return s;
          if (allows(SCREENS, s.screen, screen)) return { screen };
          console.warn(`[screens] refused ${s.screen} → ${screen}`);
          return s;
        }),
      // a profile just loaded that was last on the rainbow island: the hub opens there again
      setProfile: (profile) =>
        set((s) =>
          !s.profile && profile.lastIsland === 2
            ? { profile, selected: ISLAND_STAGES[2][0] as StageId }
            : { profile },
        ),
      sail: (island) =>
        set((s) => ({
          selected: ISLAND_STAGES[island][0] as StageId,
          profile: s.profile ? { ...s.profile, lastIsland: island } : s.profile,
        })),
      select: (selected) => set({ selected }),
      pickMap: (stage, map) => set((s) => ({ mapPick: { ...s.mapPick, [stage]: map } })),
      finishRound: (lastResult, lastOutcome) =>
        set((s) =>
          // only a running stage can hand over a result (a late timer after "나가기" changes nothing)
          s.screen === 'stage'
            ? {
                lastResult,
                lastOutcome,
                profile: lastOutcome.profile,
                screen: 'result',
                lowRuns: lowRunAfter(
                  s.lowRuns,
                  lastResult.stars,
                  lastOutcome.profile.settings.numberStep,
                  BALANCE.adapt.easierMaxStars,
                ),
              }
            : s,
        ),
      restart: () =>
        set((s) => (allows(SCREENS, s.screen, 'stage') ? { runId: s.runId + 1, screen: 'stage' } : s)),
      setStorageWarning: (storageWarning) => set({ storageWarning }),
      setPlayers: (players) => set({ players, together: false }),
      setTogether: (on) => set(on ? { players: 2, together: true } : { players: 1, together: false }),
      setDuo: (lastDuo) => set({ lastDuo }),
      answerEasier: (yes) =>
        set((s) => {
          const p = s.profile;
          if (!yes || !p || p.settings.numberStep <= 1) return { lowRuns: 0 };
          const numberStep = (p.settings.numberStep - 1) as typeof p.settings.numberStep;
          return { lowRuns: 0, profile: { ...p, settings: { ...p.settings, numberStep } } };
        }),
    })),
  );
}

/** The map a stage starts on: the one picked on the card if it is open, else the newest open map. */
export function currentMap(s: Pick<GameState, 'mapPick' | 'profile'>, stage: StageId): number {
  const open = Math.max(1, s.profile?.maps?.[stage] ?? 1);
  const pick = s.mapPick[stage];
  return pick !== undefined && pick >= 0 && pick < open ? pick : open - 1;
}
