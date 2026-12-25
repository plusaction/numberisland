import type { Achievement } from '../domain/progression/progression';
import { fmt, ko } from '../i18n/ko';

/** The one line a round newly achieved. */
export function achievementText(a: Achievement): string {
  switch (a.kind) {
    case 'firstSkill':
      return fmt(ko.achievements.firstSkill, { skill: ko.skills[a.skill] });
    case 'firstClear':
      return fmt(ko.achievements.firstClear, { stage: ko.stages[a.stage].name });
    case 'moreStars':
      return fmt(ko.achievements.moreStars, { stars: a.stars });
    case 'fewerHints':
      return fmt(ko.achievements.fewerHints, { diff: a.diff });
    case 'moreCorrect':
      return fmt(ko.achievements.moreCorrect, { diff: a.diff });
    case 'perfect':
      return ko.achievements.perfect;
    case 'effort':
      return fmt(ko.achievements.effort, { correct: a.correct });
    case 'rankUp':
      return fmt(ko.achievements.rankUp, { rank: ko.ranks[a.rank] ?? '' });
  }
}
