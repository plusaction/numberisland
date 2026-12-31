/**
 * Every tunable number of the game economy and pacing lives here (SPEC §12.1).
 * Values are design estimates pending playtests (see DECISIONS.md).
 */
export const BALANCE = {
  coins: {
    correct: 1,
    correctNoHint: 2,
    /** Two gems a star (V3.1 4.3, SPEC §12.1: 120–180 a day); index = stars, 0 stars still get the first two. */
    clearByStars: [2, 2, 4, 6] as const,
    oddFishBonus: 3,
    goldenFish: 2,
  },
  snacks: { perCorrect: 3 },
  /** Winds of the reel after a right catch (taps, never timed); two fish on the line are heavier. */
  fishing: { reelWinds: 3, reelWindsPair: 5 },
  evolution: { stage2: 5, stage3: 12 },
  /** Snacks at which the friend gets something new to wear, for good: heart, tail, stars, cape, flower, crown. */
  friendWear: [2, 5, 8, 12, 18, 25],
  /** Coins ever earned that open the island decorations, in order (coins are never spent). */
  decorAt: [
    30, 90, 200, 380, 600, 850, 1150, 1500, 1900, 2350,
    // the rainbow island's ten (V2 R5 / D81): a long tail so there is still something ahead after a month
    2900, 3500, 4200, 5000, 6000, 7200, 8600, 10200, 12000, 14000,
    // the cloud city's ten and the coral village's ten (v4.0), on their own marks between the rainbow island's
    1300,
    1800, 2500, 3300, 4300, 5500, 7000, 8800, 11000, 13500, 2100, 2800, 3700, 4700, 6200, 7700, 9500, 11800,
    14500, 17500,
  ] as const,
  /** Rounds each of an island's five favours takes (v4.0). */
  favorRounds: [1, 1, 1, 2, 2],
  /**
   * Monster dex (V3 3.1): a stage's three guests hatch after this many finished rounds of it (never closes).
   * The next one waits as an egg that cracks a little more with every round (V3 3.4).
   */
  dex: {
    /**
     * V3.1 4.3: the first island's guests come at once (a new friend on every game of the first days), the other
     * islands' after a few rounds; about 60 % of the 72 in a month, all of them after two (SPEC §12.1).
     */
    plays: { first: [1, 5, 16], later: [3, 9, 20] } as Record<'first' | 'later', readonly number[]>,
  },
  /**
   * Keyrings (V3 3.2): the first one after `first` trophies, then one more every `every`; `slots` on the bag.
   * (Until V3.1 they came from the 72 badges, most of which are won in the first two weeks.)
   */
  keyrings: { first: 8, every: 50, slots: 6 },
  /** The marks before V3.1: only the save migration reads them, so that what was open stays open (P2). */
  beforeV17: {
    dexPlays: [1, 3, 6],
    keyringsOneEach: 20,
    decorAt: [
      30, 70, 120, 180, 260, 350, 460, 600, 760, 950, 1300, 1800, 2500, 3400, 4500, 6000, 8000, 10500, 14000,
      19000,
    ],
  },
  /**
   * Number tree (V3 3.3): right answers of a skill for its leaf / blossom / fruit; how many play days are kept for
   * "last week's me"; the mastery that hung a fruit on the tree before answers were counted (migration only).
   */
  growth: { at: [1, 10, 30] as const, keepDays: 28, oldFruitMastery: 0.85 },
  trophies: { byStars: [1, 2, 3, 5] as const },
  // eight ranks of the first weeks, then six more for the long run (V2 R5 / D81); a rank is never lost
  ranks: [0, 10, 30, 60, 100, 160, 240, 350, 500, 700, 950, 1250, 1600, 2000] as const,
  /**
   * Orbs (= stars) that open an island's three festivals (V3 3.5). Two stars in every game (16 / 8) reach the
   * second one everywhere; the third asks for a few three-star games, never for all of them. Design estimate.
   */
  orbs: {
    festivalAt: { 1: [8, 14, 20], 2: [8, 14, 20], 3: [4, 7, 10], 4: [4, 7, 10] } as Record<
      1 | 2 | 3 | 4,
      readonly number[]
    >,
  },
  medals: { twoStarMaxHints: 2, threeStarMaxWrong: 1 },
  round: { puzzles: 8 },
  /**
   * V2 R2 — adapting inside the number step: after this many puzzles in a row missed on the first try, the
   * next ones are the step's gentlest shape (no carrying, plain + / −, the smallest numbers of the step) until
   * a first-try right. After `easierAfterRounds` rounds in a row ending with ≤ `easierMaxStars` stars, the
   * island offers "한 단계 쉽게 해 볼까?" once (a suggestion only: the child or grown-up can say no).
   */
  adapt: { gentleAfterMisses: 2, easierAfterRounds: 3, easierMaxStars: 1 },
  /** Right answers in a row that light up a combo (badge, glow, rising chime). A miss quietly starts over. */
  combo: { steps: [3, 5, 8] as const },
  /** Frog: this many right jumps in a row turn the frog golden for the rest of the streak (never random). */
  frog: { goldenStreak: 5 },
  /** Rooms per escape round (the last one is the treasure room with the two-step boss lock). */
  escape: { rooms: 4 },
  /** Card battle: at most 5 duels (first to 3 wins), +1 coin for an exact PERFECT. */
  cards: { rounds: 5, perfectBonus: 1 },
  /** The last puzzle of a round is the "big one": same maths, extra coins for solving it. */
  finaleBonus: 2,
  /**
   * V2 5.3: one bonus puzzle at a fixed place in every long round (the 4th — never random, announced on screen):
   * solving it (any try) adds these coins. Rounds shorter than `minPuzzles` have none.
   */
  bonus: { at: 3, coins: 2, minPuzzles: 6 },
  /** 💣 🟢 ⚖️ share of puzzles made with a second right answer of the same size (V3.1 Phase 3). */
  secondWayChance: 0.6,
  /**
   * The slip of the last `window` answers (v4.0): it counts from `slips` times on, until `healed` sums that could
   * have brought it up went right. A round asks for it at its 3rd and 6th puzzle (`weakTurn`).
   */
  weakness: { window: 60, slips: 3, healed: 4, every: 3 },
  /** Slime: coins for making the target in the fewest merges ("깔끔!"). */
  slimeNeatBonus: 1,
  /** Fishing: coins for also catching the second pair when the pond holds one (optional). */
  secondPairBonus: 2,
  /** Pizza shop: orders per round (roles swap each order), +1 tip coin from the VIP (always order 3). */
  pizza: { orders: 5, vipBonus: 1 },
  /** Zombies: waves × zombies per wave; walking speed (door in ~28 s, slower after refused cards); boss coins. */
  zombie: {
    waves: 3,
    perWave: 3,
    walkPerSecond: 0.03,
    bossBonus: 2,
    maxNumber: 20,
    miniBonus: 2,
    miniWalkPerSecond: 0.022,
  },
  /** Race (real time, D35): track squares; every `turboEvery`-th right answer in a row is a turbo; coin per star. */
  race: {
    length: 12,
    turboEvery: 3,
    starCoin: 1,
    /** V7: a coin at once for a dash, two for a bubble that is still whole at the finish line. */
    dashGem: 1,
    bubbleGem: 2,
    /** Cruising speed on a full tank (squares / s); the tank lasts `fuelSeconds` after a right answer. */
    cruise: 0.3,
    fuelSeconds: 6,
    /** Ticks a boost takes to cover its square(s). */
    boostTicks: 45,
    /**
     * D79 (V2 R1): thinking is never a race against the clock. After this many seconds on one question the
     * rivals only keep the child's own pace (gaps frozen, their seeded boosts/slips paused) until it is answered.
     */
    thinkFreeSeconds: 4,
    /** Rivals' cruising speed (squares / s) by hub difficulty. */
    rival: { easy: 0.14, normal: 0.19, hard: 0.25 },
  },
  /** Steps of the bomb squad's "쉽게" ladder (one-digit + one-digit … three one-digit numbers). */
  bombEasySteps: 5,
  rest: { defaultMinutes: 15, durationSec: 20 },
  dailyLimit: { defaultMinutes: 40 },
  praise: { noRepeatWindow: 8 },
  recentAvoid: 10,
  /** A session never repeats a question (QUALITY96 E7); remembered keys per session. */
  sessionAvoid: 100,
  /** Questions remembered from one round to the next (about two rounds; ① has only a few dozen in all). */
  recentRounds: 16,
  /** Re-ask a missed concept with new numbers within this many questions (SPEC §9.6). */
  retryWithin: 3,
} as const;
