/** ☁️ 구름 도시 as one land: the toy town and its four games' models. */

import { cityIsland } from './city-land';
import { CITY_MODELS } from './city-models';
import type { Land } from './land';

export const CITY: Land = { models: CITY_MODELS, build: cityIsland, grass: ['#9fd884', '#b4e391'] };
