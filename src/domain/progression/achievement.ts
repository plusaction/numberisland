import type { SkillId } from '../edu/types';
import type { Stars } from '../scoring/medals';
import type { StageId } from '../stage/types';

/** What a round newly achieved, against the child's own past only (the result screen's one line). */
export type Achievement =
  | { kind: 'firstSkill'; skill: SkillId }
  | { kind: 'firstClear'; stage: StageId }
  | { kind: 'moreStars'; stage: StageId; stars: Stars }
  | { kind: 'fewerHints'; diff: number }
  | { kind: 'moreCorrect'; diff: number }
  | { kind: 'perfect' }
  | { kind: 'effort'; correct: number }
  | { kind: 'rankUp'; rank: number };
