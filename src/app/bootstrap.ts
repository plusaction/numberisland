/** Boot: open storage, load or create the profile, wire debounced saving (SPEC §8.3). */
import { SCREENS } from '../application/machines';
import { createGameStore, type GameStore } from '../application/stores/game';
import { defaultProfile, fitProfileToTerm, type Profile } from '../domain/profile';
import { audio } from '../infra/audio/audio';
import { setHaptics } from '../infra/platform/haptics';
import { createSaver, type Store, sharedStore } from '../infra/storage/store';
import { keepTabsTogether } from '../infra/storage/tabs';

export interface App {
  store: GameStore;
  db: Store;
  flush(): Promise<void>;
}

export async function bootApp(): Promise<App> {
  const store = createGameStore();
  const db = await sharedStore();
  store.getState().setStorageWarning(!db.persistent);
  // short debounce: a child may close the tab right after an action (pagehide flushes are not guaranteed)
  const saver = createSaver(db, 200, undefined, (sent, onDisk) => tabs.saved(sent, onDisk));
  let adopting = false;
  const tabs = keepTabsTogether({
    db,
    saver,
    current: () => store.getState().profile,
    adopt: (p) => {
      adopting = true; // what the other tab has saved need not be saved again
      store.getState().setProfile(p);
      adopting = false;
    },
  });
  const profiles = await db.listProfiles();
  for (const p of profiles) saver.saw(p);
  const lastId = await db.getMeta<string>('lastProfile');
  const found = profiles.find((p) => p.id === lastId) ?? profiles[0];
  const profile = found && fitProfileToTerm(found);
  if (profile) {
    store.getState().setProfile(profile);
    store.getState().go(profile.placementDone ? 'hub' : 'placement');
  } else {
    store.getState().go('welcome');
  }
  store.subscribe(
    (s) => s.profile,
    (p) => {
      if (p && !adopting) saver.save(p);
    },
  );
  store.subscribe(
    (s) => s.profile?.settings.haptics,
    (on) => setHaptics(on !== false),
    { fireImmediately: true },
  );
  // saved volumes drive the audio buses (they used to stay at the engine defaults)
  store.subscribe(
    (s) => s.profile?.settings.volumes,
    (v) => {
      if (v) audio.setVolumes(v);
    },
    { fireImmediately: true },
  );
  (globalThis as { __store?: GameStore }).__store = store;
  // one call tells a coding agent (or a test) where the app is: screen, legal next screens, stage phase
  // for tests and coding agents: which tune is playing (`bgmId`), audio context state
  (globalThis as { __audio?: unknown }).__audio = audio;
  (globalThis as { __game?: unknown }).__game = {
    snapshot: () => {
      const st = store.getState();
      const stage = (globalThis as { __stage?: { info?: () => unknown } }).__stage;
      return {
        screen: st.screen,
        nextScreens: [...new Set(Object.values(SCREENS.states[st.screen]))],
        selected: st.selected,
        stage: st.screen === 'stage' ? (stage?.info?.() ?? null) : null,
      };
    },
  };
  return { store, db, flush: () => saver.flush() };
}

export function newProfile(nickname: string): Profile {
  const id = `p-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
  return defaultProfile(id, nickname.slice(0, 12), new Date().toISOString());
}
