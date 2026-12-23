/** Which skills each stage trains (hub info card tags + "오늘의 추천"). */
import type { SkillId } from '../edu/types';
import type { StageId } from './types';

export const STAGE_SKILLS: Record<StageId, readonly SkillId[]> = {
  bomb: ['ADD_CARRY', 'SUB_BORROW', 'PLACE_VALUE', 'THREE_TERM'],
  zombie: ['SUB_NOBORROW', 'SUB_BORROW', 'ADD_NOCARRY'],
  fishing: ['ADD_CARRY', 'SUB_BORROW', 'MISSING_TERM'],
  slime: ['ADD_NOCARRY', 'ADD_CARRY', 'SUB_NOBORROW', 'COMPOSE_10'],
  escape: ['MISSING_TERM', 'ADD_CARRY', 'THREE_TERM'],
  pizza: ['ADD_CARRY', 'SUB_BORROW', 'RELATION'],
  cardbattle: ['ADD_CARRY', 'SUB_NOBORROW', 'COMPARE_EXPR'],
  race: ['ADD_CARRY', 'SUB_BORROW', 'SKIP_COUNT'],
  frog: ['SKIP_COUNT', 'COMPOSE_10', 'MISSING_TERM'],
  scale: ['RELATION', 'MISSING_TERM', 'ADD_CARRY'],
  fruit: ['PLACE_VALUE', 'ADD_CARRY', 'SUB_BORROW'],
  bubble: ['COMPARE_EXPR', 'ADD_NOCARRY', 'SUB_NOBORROW'],
  train: ['SKIP_COUNT', 'PLACE_VALUE'],
  bee: ['THREE_TERM', 'COMPOSE_10', 'ADD_CARRY'],
  castle: ['PLACE_VALUE', 'MISSING_TERM'],
  rocket: ['SUB_NOBORROW', 'SUB_BORROW', 'THREE_TERM'],
  coins: ['ADD_NOCARRY', 'ADD_CARRY', 'SUB_NOBORROW', 'SUB_BORROW', 'MISSING_TERM'],
  parcel: ['ADD_NOCARRY', 'ADD_CARRY', 'SUB_NOBORROW', 'SUB_BORROW'],
  kangaroo: ['ADD_NOCARRY', 'ADD_CARRY', 'SUB_NOBORROW', 'SUB_BORROW', 'MISSING_TERM'],
  octopus: ['THREE_TERM', 'COMPOSE_10', 'ADD_CARRY'],
  shells: ['RELATION', 'MISSING_TERM'],
  shoal: ['WORD', 'ADD_CARRY', 'SUB_BORROW'],
  submarine: ['ADD_NOCARRY', 'ADD_CARRY', 'SUB_NOBORROW', 'SUB_BORROW'],
  elevator: ['ADD_NOCARRY', 'ADD_CARRY', 'SUB_NOBORROW', 'SUB_BORROW', 'MISSING_TERM'],
};
