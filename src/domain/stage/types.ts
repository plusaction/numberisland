/** Pure stage contracts shared by stage rules, replays and the shell (SPEC §6.4). */
import type { AdaptiveState } from '../edu/adaptive';
import type { LevelId, SkillId } from '../edu/types';
import type { Stars } from '../scoring/medals';

export const STAGE_IDS = [
  'bomb',
  'zombie',
  'fishing',
  'slime',
  'escape',
  'pizza',
  'cardbattle',
  'race',
  // 무지개 섬 (D64): opens once every first-island stage has been played through once
  'frog',
  'scale',
  'fruit',
  // 무지개 섬 놀이 다섯 개 더 (D70)
  'bubble',
  'train',
  'bee',
  'castle',
  'rocket',
  // 장난감 도시 구름섬 (V2 7.3): three- and four-digit numbers
  'elevator',
  'coins',
  'kangaroo',
  'parcel',
  // 바닷속 산호 마을 (V3 5.1): three terms, fact families, stories, two carries
  'octopus',
  'shells',
  'shoal',
  'submarine',
] as const;
export type StageId = (typeof STAGE_IDS)[number];

export type IslandId = 1 | 2 | 3 | 4;
export const ISLAND_IDS: readonly IslandId[] = [1, 2, 3, 4];
/** Which stages live on which island (the hub shows one island at a time; the boat goes between them). */
export const ISLAND_STAGES: Record<IslandId, readonly StageId[]> = {
  1: ['bomb', 'zombie', 'fishing', 'slime', 'escape', 'pizza', 'cardbattle', 'race'],
  2: ['frog', 'scale', 'fruit', 'bubble', 'train', 'bee', 'castle', 'rocket'],
  3: ['elevator', 'coins', 'kangaroo', 'parcel'],
  4: ['octopus', 'shells', 'shoal', 'submarine'],
};
export const islandOf = (s: StageId): IslandId => ISLAND_IDS.find((i) => ISLAND_STAGES[i].includes(s)) ?? 1;

export type StageGroup = 'block' | 'collect' | 'together' | 'rainbow' | 'city' | 'coral';
export const STAGE_GROUP: Record<StageId, StageGroup> = {
  bomb: 'block',
  zombie: 'block',
  fishing: 'collect',
  slime: 'collect',
  escape: 'collect',
  pizza: 'together',
  cardbattle: 'together',
  race: 'together',
  frog: 'rainbow',
  scale: 'rainbow',
  fruit: 'rainbow',
  bubble: 'rainbow',
  train: 'rainbow',
  bee: 'rainbow',
  castle: 'rainbow',
  rocket: 'rainbow',
  elevator: 'city',
  coins: 'city',
  kangaroo: 'city',
  parcel: 'city',
  octopus: 'coral',
  shells: 'coral',
  shoal: 'coral',
  submarine: 'coral',
};
/** Implemented stages (others show "준비 중" in the hub). */
export const PLAYABLE: readonly StageId[] = [
  'fishing',
  'bomb',
  'slime',
  'escape',
  'cardbattle',
  'pizza',
  'race',
  'zombie',
  'frog',
  'scale',
  'fruit',
  'bubble',
  'train',
  'bee',
  'castle',
  'rocket',
  'elevator',
  'coins',
  'kangaroo',
  'parcel',
  'octopus',
  'shells',
  'shoal',
  'submarine',
];

/**
 * Stages built round three numbers in one sentence (V3 5.2): there the term decides how big the numbers are
 * (one-digit in grade 1 at every step), so the step's own two-number shape does not apply.
 */
export const THREE_TERM_STAGES: readonly StageId[] = ['octopus'];

/** One simulation tick of semantic input (already resolved from pointer/keys/pad by the scene). */
export interface InputFrame<A> {
  tick: number;
  actions: readonly A[];
}

export interface AnswerRecord {
  questionId: string;
  level: LevelId;
  skill: SkillId;
  correct: boolean;
  hintsUsed: number;
  given: number | null;
  answer: number;
  /** The numbers in the order they were asked (the id keeps + sums sorted). */
  operands?: readonly number[];
  misconception?: string;
  /** Simulation ticks from puzzle shown to this answer (fluency only, never shown to the child). */
  ticks: number;
}

export interface RoundResult {
  stage: StageId;
  cleared: boolean;
  puzzles: number;
  correct: number;
  wrong: number;
  hintsUsed: number;
  stars: Stars;
  coins: number;
  answers: AnswerRecord[];
  /** Signature/fun counters for "새로 해낸 것" lines. */
  highlights: string[];
  /** Adaptive state after the round (written back to the profile). */
  adaptiveAfter?: AdaptiveState;
  /** The hub "쉽게" step this round was played at (bomb ladder). */
  easyStep?: number;
  /** Which of the stage's five maps this round was played on (0–4); its mission is judged on this result. */
  map?: number;
  /** Stage counters for map missions (race place, card wins, neat merges, pizzas served…). */
  stats?: Record<string, number>;
}

/**
 * Pure rules contract every stage implements (P5/P6): deterministic init/step,
 * and a solver used to prove every generated puzzle is solvable (G1).
 */
export interface StageRules<S, A> {
  id: StageId;
  init(seed: number | string, level: LevelId, opts?: { puzzles?: number }): S;
  step(state: S, input: InputFrame<A>): S;
  isDone(state: S): boolean;
  summary(state: S): RoundResult;
}

/**
 * The highest number step each stage plays (V2 7.2). Stages whose pieces are tens and ones (fruit boxes,
 * castle rods), whose path is a two-digit number line (frog, train), whose code lock has two digits (escape)
 * or whose decoys are built for two-digit sums (bubble, scale, bee, pizza, zombie) keep their ③ shape when
 * the island is on ④/⑤. The rest play three- and four-digit numbers too.
 */
export const STAGE_STEP_CAP: Record<StageId, 3 | 4 | 5> = {
  fishing: 5,
  bomb: 5,
  slime: 5,
  escape: 3,
  cardbattle: 5,
  pizza: 3,
  race: 5,
  zombie: 3,
  frog: 3,
  scale: 3,
  fruit: 3,
  bubble: 3,
  train: 3,
  bee: 3,
  castle: 3,
  rocket: 5,
  elevator: 5,
  coins: 5,
  kangaroo: 5,
  parcel: 5,
  octopus: 3,
  shells: 3,
  shoal: 5,
  submarine: 4,
};
