/** Lazy stage loading: each stage is its own chunk (SPEC §5 code split). */
import type { StageId } from '../domain/stage/types';
import type { StageModule } from './_shared/module';
import type { RoundCore } from './_shared/round';

// biome-ignore lint/suspicious/noExplicitAny: heterogenous plugin registry, typed at the call site
export type AnyStageModule = StageModule<{ phase: string; core: RoundCore } & any, any>;

export const STAGE_LOADERS: Partial<Record<StageId, () => Promise<AnyStageModule>>> = {
  fishing: () => import('./fishing/index').then((m) => m.fishingModule as AnyStageModule),
  bomb: () => import('./bomb/index').then((m) => m.bombModule as AnyStageModule),
  slime: () => import('./slime/index').then((m) => m.slimeModule as AnyStageModule),
  escape: () => import('./escape/index').then((m) => m.escapeModule as AnyStageModule),
  pizza: () => import('./pizza/index').then((m) => m.pizzaModule as AnyStageModule),
  race: () => import('./race/index').then((m) => m.raceModule as AnyStageModule),
  zombie: () => import('./zombie/index').then((m) => m.zombieModule as AnyStageModule),
  cardbattle: () => import('./cardbattle/index').then((m) => m.cardModule as AnyStageModule),
  frog: () => import('./frog/index').then((m) => m.frogModule as AnyStageModule),
  scale: () => import('./scale/index').then((m) => m.scaleModule as AnyStageModule),
  fruit: () => import('./fruit/index').then((m) => m.fruitModule as AnyStageModule),
  bubble: () => import('./bubble/index').then((m) => m.bubbleModule as AnyStageModule),
  train: () => import('./train/index').then((m) => m.trainModule as AnyStageModule),
  bee: () => import('./bee/index').then((m) => m.beeModule as AnyStageModule),
  castle: () => import('./castle/index').then((m) => m.castleModule as AnyStageModule),
  rocket: () => import('./rocket/index').then((m) => m.rocketModule as AnyStageModule),
  parcel: () => import('./parcel/index').then((m) => m.parcelModule as AnyStageModule),
  kangaroo: () => import('./kangaroo/index').then((m) => m.kangarooModule as AnyStageModule),
  coins: () => import('./coins/index').then((m) => m.coinsModule as AnyStageModule),
  elevator: () => import('./elevator/index').then((m) => m.elevatorModule as AnyStageModule),
};
