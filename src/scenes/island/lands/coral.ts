/** 🪸 산호 마을 as one land: the village under the sea, its light, its submarine and its four games' models. */
import { submarine } from '../../../engine/life/sea';
import { coralLand } from './coral-land';
import { CORAL_MODELS } from './coral-models';
import type { Land } from './land';

export const CORAL: Land = {
  models: CORAL_MODELS,
  build: coralLand,
  underwater: {
    sky: { top: '#7fdcf2', bottom: '#2f9fd0' },
    sun: '#fff3d6',
    fogNear: 13,
    fogFar: 44,
  },
  grass: ['#3fbf9f', '#6fd6a0', '#2fa7a0'],
  trunk: '#f0788f',
  boat: () => submarine(1.05),
};
