/**
 * Which big moment a finished round earned (V3 4.1, SPEC §12.2). One round shows one at most, the biggest: a new
 * course, then the first success of a skill, then a record against the child's own past. The rest still stands on
 * the result card, so nothing is lost. The fourth one, the friend growing up, belongs to the island (feeding).
 */
import { levelIndex } from '../curriculum/curriculum';
import type { LevelId, SkillId } from '../edu/types';
import type { Achievement } from './achievement';

export type Ceremony =
  | { kind: 'course' }
  | { kind: 'first'; skill: SkillId }
  | { kind: 'record'; achievement: Achievement }
  | { kind: 'evolve'; stage: 1 | 2 };

export function ceremonyFor(
  bestBefore: LevelId,
  bestAfter: LevelId,
  achievement: Achievement,
  playedBefore: boolean,
): Exclude<Ceremony, { kind: 'evolve' }> | null {
  if (levelIndex(bestAfter) > levelIndex(bestBefore)) return { kind: 'course' };
  if (achievement.kind === 'firstSkill') return { kind: 'first', skill: achievement.skill };
  // a record needs a past to beat: the first round of a game is a first clear, not a record
  if (playedBefore && (achievement.kind === 'moreStars' || achievement.kind === 'moreCorrect'))
    return { kind: 'record', achievement };
  return null;
}
