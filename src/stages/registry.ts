/** Lazy stage loading: each stage is its own chunk (SPEC §5 code split). */
import type { StageId } from '../domain/stage/types';
import { retryImport } from '../infra/platform/chunk';
import type { StageModule } from './_shared/module';
import type { RoundCore } from './_shared/round';

// biome-ignore lint/suspicious/noExplicitAny: heterogenous plugin registry, typed at the call site
export type AnyStageModule = StageModule<{ phase: string; core: RoundCore } & any, any>;

export const STAGE_LOADERS: Partial<Record<StageId, () => Promise<AnyStageModule>>> = {
  fishing: () => retryImport(() => import('./fishing/index')).then((m) => m.fishingModule as AnyStageModule),
  bomb: () => retryImport(() => import('./bomb/index')).then((m) => m.bombModule as AnyStageModule),
  slime: () => retryImport(() => import('./slime/index')).then((m) => m.slimeModule as AnyStageModule),
  escape: () => retryImport(() => import('./escape/index')).then((m) => m.escapeModule as AnyStageModule),
  pizza: () => retryImport(() => import('./pizza/index')).then((m) => m.pizzaModule as AnyStageModule),
  race: () => retryImport(() => import('./race/index')).then((m) => m.raceModule as AnyStageModule),
  zombie: () => retryImport(() => import('./zombie/index')).then((m) => m.zombieModule as AnyStageModule),
  cardbattle: () =>
    retryImport(() => import('./cardbattle/index')).then((m) => m.cardModule as AnyStageModule),
  frog: () => retryImport(() => import('./frog/index')).then((m) => m.frogModule as AnyStageModule),
  scale: () => retryImport(() => import('./scale/index')).then((m) => m.scaleModule as AnyStageModule),
  fruit: () => retryImport(() => import('./fruit/index')).then((m) => m.fruitModule as AnyStageModule),
  bubble: () => retryImport(() => import('./bubble/index')).then((m) => m.bubbleModule as AnyStageModule),
  train: () => retryImport(() => import('./train/index')).then((m) => m.trainModule as AnyStageModule),
  bee: () => retryImport(() => import('./bee/index')).then((m) => m.beeModule as AnyStageModule),
  castle: () => retryImport(() => import('./castle/index')).then((m) => m.castleModule as AnyStageModule),
  rocket: () => retryImport(() => import('./rocket/index')).then((m) => m.rocketModule as AnyStageModule),
  parcel: () => retryImport(() => import('./parcel/index')).then((m) => m.parcelModule as AnyStageModule),
  kangaroo: () =>
    retryImport(() => import('./kangaroo/index')).then((m) => m.kangarooModule as AnyStageModule),
  coins: () => retryImport(() => import('./coins/index')).then((m) => m.coinsModule as AnyStageModule),
  octopus: () => retryImport(() => import('./octopus/index')).then((m) => m.octopusModule as AnyStageModule),
  shells: () => retryImport(() => import('./shells/index')).then((m) => m.shellsModule as AnyStageModule),
  shoal: () => retryImport(() => import('./shoal/index')).then((m) => m.shoalModule as AnyStageModule),
  submarine: () =>
    retryImport(() => import('./submarine/index')).then((m) => m.submarineModule as AnyStageModule),
  elevator: () =>
    retryImport(() => import('./elevator/index')).then((m) => m.elevatorModule as AnyStageModule),
};
