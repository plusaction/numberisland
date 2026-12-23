/** "🌊 굽이 강가": a stage map as the child sees it (V3 3.4). */
import type { StageId } from '../domain/stage/types';
import { ko } from '../i18n/ko';

export function mapName({ stage, map }: { stage: StageId; map: number }): string {
  const m = ko.maps.stages[stage][map];
  return m ? `${m.icon} ${m.name}` : '';
}
