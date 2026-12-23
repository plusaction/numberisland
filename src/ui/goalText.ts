/** The next goal in words (result card). */
import type { NextGoal } from '../domain/progression/progression';
import { fmt, ko } from '../i18n/ko';

export function goalText(g: NextGoal): string {
  switch (g.kind) {
    case 'rank':
      return fmt(ko.goals.rank, { have: g.have, need: g.need, rank: ko.ranks[g.rank] ?? '' });
    case 'stars':
      return fmt(ko.goals.stars, { stage: ko.stages[g.stage].name, stars: g.stars });
    case 'tryStage':
      return fmt(ko.goals.tryStage, { stage: ko.stages[g.stage].name });
    case 'map':
      return fmt(ko.goals.map, { stage: ko.stages[g.stage].name, map: g.map });
    case 'allDone':
      return ko.goals.allDone;
  }
}
