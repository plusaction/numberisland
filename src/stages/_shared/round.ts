/**
 * Shared, pure round bookkeeping for every stage (P5/P6): adaptive question choice, answer log, hints,
 * coins, medals. Stages embed `RoundCore` in their state and call these helpers from `step`.
 */
import { BALANCE } from '../../domain/balance';
import type { TermSetting } from '../../domain/curriculum/curriculum';
import {
  type CarryPolicy,
  CURRICULUM,
  levelIndex,
  levelSpec,
  termRank,
} from '../../domain/curriculum/curriculum';
import {
  type AdaptiveState,
  clampLevel,
  createAdaptiveState,
  DEFAULT_SETTINGS,
  isAllowed,
} from '../../domain/edu/adaptive';
import { generateQuestion } from '../../domain/edu/generate';
import {
  type Asked,
  answerQuestion,
  createSession,
  nextQuestion,
  type SessionState,
} from '../../domain/edu/session';
import {
  CARRY_AFTER_STREAK,
  fitsStep,
  type NumberStep,
  STEP_SOURCES,
  type StepSource,
  stepShift,
} from '../../domain/edu/steps';
import type { LevelId, Question, SkillId } from '../../domain/edu/types';
import { aimsAt, type Weakness } from '../../domain/edu/weakness';
import { createRng, type Rng, type RngState } from '../../domain/rng/rng';
import { coinsForAnswer, starsFor } from '../../domain/scoring/medals';
import {
  type AnswerRecord,
  type RoundResult,
  type StageId,
  THREE_TERM_STAGES,
} from '../../domain/stage/types';

export interface RoundOptions {
  puzzles?: number;
  /** -1 easier / 0 auto / +1 harder (hub difficulty selector). */
  shift?: -1 | 0 | 1;
  /** Local calendar day (review scheduling). */
  day?: number;
  adaptive?: AdaptiveState;
  /** School-term setting (grade 1 by default): stages never serve content above it. */
  term?: TermSetting;
  /** Hub "쉽게" step (1–5) for stages that stage a fixed easy ladder (bomb); 0/undefined = adaptive. */
  easyStep?: number;
  /**
   * The island's number step (① one-digit, ② two-digit with one-digit, ③ two-digit with two-digit, D61;
   * ④ three-digit and ⑤ four-digit for grade 2, V2 7.1):
   * when set, every question has that shape and `shift` only tunes non-number feel. Unset = the older
   * adaptive-level path (kept for replays and tests).
   */
  step?: NumberStep;
  /** Questions of the last rounds of this game, not to be asked again right away (V3 7.3). */
  recent?: readonly string[];
  /** The slip the child makes most these days (v4.0): now and then a sum that could bring it up. */
  weak?: Weakness | null;
}

export interface RoundCore {
  stage: StageId;
  tick: number;
  rng: RngState;
  session: SessionState;
  shift: -1 | 0 | 1;
  term: TermSetting;
  easyStep: number;
  /** Number step for this round (0 = adaptive-level path). */
  step: NumberStep | 0;
  weak: Weakness | null;
  day: number;
  puzzles: number;
  index: number;
  asked: Asked | null;
  puzzleHints: number;
  /** Hints spent on this puzzle before a "retry with new numbers" (still count for records/coins). */
  hintCarry: number;
  puzzleWrong: number;
  puzzleStart: number;
  answers: AnswerRecord[];
  hintsUsed: number;
  wrong: number;
  correct: number;
  coins: number;
  streak: number;
  /** Puzzles in a row missed on the first try (V2 R2): two or more → the step's gentlest questions. */
  missRun: number;
  highlights: string[];
  done: boolean;
}

export function initRound(
  stage: StageId,
  seed: number | string,
  start: LevelId,
  opts: RoundOptions = {},
): RoundCore {
  const rng = createRng(`${stage}:${seed}`);
  const adaptive = opts.adaptive ?? { ...emptyAdaptive(start) };
  return {
    stage,
    tick: 0,
    rng: rng.state(),
    session: {
      ...createSession({ ...adaptive, level: adaptive.level ?? start }),
      recentKeys: (opts.recent ?? []).slice(-BALANCE.recentRounds),
    },
    shift: opts.step ? stepShift(opts.step) : (opts.shift ?? 0),
    term: opts.term ?? DEFAULT_SETTINGS.term,
    easyStep: !opts.step && opts.shift === -1 ? (opts.easyStep ?? 0) : 0,
    step: opts.step ?? 0,
    weak: opts.weak ?? null,
    day: opts.day ?? 0,
    puzzles: opts.puzzles ?? BALANCE.round.puzzles,
    index: 0,
    asked: null,
    puzzleHints: 0,
    hintCarry: 0,
    puzzleWrong: 0,
    puzzleStart: 0,
    answers: [],
    hintsUsed: 0,
    wrong: 0,
    correct: 0,
    coins: 0,
    streak: 0,
    missRun: 0,
    highlights: [],
    done: false,
  };
}

/** The term shapes sentences of three numbers: everywhere at step ①, at every step in the three-number stages. */
const shapeTerm = (core: Pick<RoundCore, 'stage'> & Partial<Pick<RoundCore, 'term' | 'step'>>) =>
  THREE_TERM_STAGES.includes(core.stage) || core.step === 1 ? core.term : undefined;

function emptyAdaptive(start: LevelId): AdaptiveState {
  return createAdaptiveState(start);
}

/** Run `fn` with a live Rng restored from the core, then store the advanced state back. */
export function withRng<T>(core: RoundCore, fn: (rng: Rng) => T): { core: RoundCore; value: T } {
  const rng = createRng(core.rng);
  const value = fn(rng);
  return { core: { ...core, rng: rng.state() }, value };
}

/**
 * `withRng` for a change of the whole core: the random numbers it used stay used. (V3 7.3: the old state came back,
 * so the next question was drawn from the very same numbers — one round in four asked the same thing twice running.)
 */
function advanceRng(core: RoundCore, fn: (rng: Rng) => RoundCore): RoundCore {
  const r = withRng(core, fn);
  return { ...r.value, rng: r.core.rng };
}

/** The question really asked is the one not to ask again (not the engine's first idea, which a stage may drop). */
const remember = (session: SessionState, before: readonly string[], q: Question): SessionState => ({
  ...session,
  recentKeys: [...before, q.key].slice(-BALANCE.sessionAvoid),
});

/** Is a level usable for a stage that needs these skills, and within the child's school term? */
function levelFits(level: LevelId, usable: readonly SkillId[], term: TermSetting): boolean {
  return (
    isAllowed(levelSpec(level), { ...DEFAULT_SETTINGS, term }) &&
    levelSpec(level).skills.some((s) => usable.includes(s))
  );
}

/** Nearest level in the same band (prefer the next one up, then down) that has a usable skill. */
export function stageLevel(
  level: LevelId,
  usable: readonly SkillId[],
  shift: -1 | 0 | 1,
  term: TermSetting = DEFAULT_SETTINGS.term,
): LevelId {
  const settings = { ...DEFAULT_SETTINGS, term };
  // shift steps over levels outside the term (A5 for grade 1) and stops at the ceiling
  let base = clampLevel(level, settings);
  // "쉽게" (−1) goes two levels down so it is clearly easier; "어렵게" (+1) one level up
  let steps = shift === -1 ? 2 : shift === 1 ? 1 : 0;
  for (let j = levelIndex(base) + shift; steps > 0 && j >= 0 && j < CURRICULUM.length; j += shift) {
    const spec = CURRICULUM[j];
    if (spec && isAllowed(spec, settings)) {
      base = spec.id;
      steps--;
    }
  }
  const i = levelIndex(base);
  if (levelFits(base, usable, term)) return base;
  const band = levelSpec(base).band;
  for (let d = 1; d < CURRICULUM.length; d++) {
    for (const j of [i + d, i - d]) {
      const l = CURRICULUM[j];
      if (l && (l.band === band || band === '0') && levelFits(l.id, usable, term)) return l.id;
    }
  }
  return clampLevel('A2', settings);
}

/**
 * A question of the island's number step for a stage: no carrying until the child is on a roll (two right
 * in a row; a miss resets the run), then carrying/borrowing half the time. The adaptive pick's skill is tried
 * first so review and practice still follow the child. Falls back to the other half, then to any shape-fit.
 */
export function stepQuestion(
  core: Pick<RoundCore, 'streak' | 'stage'> & Partial<Pick<RoundCore, 'missRun' | 'term' | 'weak' | 'index'>>,
  step: NumberStep,
  rng: Rng,
  avoid: readonly string[],
  usable: readonly SkillId[],
  wanted?: SkillId,
  prefer?: (q: Question) => boolean,
  keep?: (q: Question) => boolean,
): Question {
  const src = step >= 4 ? sourcesForTerm(STEP_SOURCES[step], core.term) : STEP_SOURCES[step];
  const term = shapeTerm({ ...core, step });
  const ok = (q: Question) =>
    usable.includes(q.skill) && fitsStep(q, step, term) && (!prefer || prefer(q)) && (!keep || keep(q));
  // V2 R2: two first-try misses in a row → the gentlest question of the same step (smallest numbers)
  if ((core.missRun ?? 0) >= BALANCE.adapt.gentleAfterMisses) {
    const soft = gentleQuestion(src.easy, step, rng, avoid, usable, ok);
    if (soft) return soft;
  }
  const weak = weakTurn(core);
  if (weak) {
    // carrying waits for its run of two (D61) unless carrying itself is the slip
    const over = weak.tag === 'CARRY_FORGOTTEN' || weak.tag === 'BORROW_REVERSED';
    const aimed = [...src.easy, ...(over || core.streak >= CARRY_AFTER_STREAK ? src.carry : [])].filter((x) =>
      usable.includes(x.skill),
    );
    for (let i = 0; i < 60 && aimed.length; i++) {
      const c = rng.pick(aimed);
      const q = generateQuestion({
        level: c.level,
        skill: c.skill,
        rng,
        avoid,
        forceSkill: c.force ?? false,
      });
      if (q.skill === c.skill && ok(q) && aimsAt(q, weak) && !avoid.includes(q.key)) return q;
    }
  }
  const carryOn = core.streak >= CARRY_AFTER_STREAK && rng.chance(0.5);
  const tiers = carryOn ? [src.carry, src.easy] : [src.easy, src.carry];
  for (const tier of tiers) {
    const cands = tier.filter((x) => usable.includes(x.skill));
    const ordered = [
      ...cands.filter((x) => x.skill === wanted),
      ...rng.shuffle(cands.filter((x) => x.skill !== wanted)),
    ];
    for (const c of ordered) {
      for (let i = 0; i < 30; i++) {
        const q = generateQuestion({
          level: c.level,
          skill: c.skill,
          rng,
          avoid,
          forceSkill: c.force ?? false,
        });
        if (q.skill === c.skill && ok(q)) return q;
      }
    }
  }
  throw new Error(`no step-${step} question for ${core.stage}`);
}

/**
 * The slip to ask for now (v4.0): at the 3rd and 6th puzzle, so never twice running, never as the first or the
 * last of eight, never the extra one (the 4th, v4.1), and never right after a miss.
 * The question still comes from the step's own sources, so the term and the size of the numbers stay.
 */
export const weakTurn = (
  core: Partial<Pick<RoundCore, 'weak' | 'index' | 'missRun' | 'stage'>>,
): Weakness | null => {
  const { weak, index = 0 } = core;
  if (!weak || (core.missRun ?? 0) > 0) return null;
  // the pizza shop's odd orders are always sums and its even ones always take away: the slip's own kind of order
  if (core.stage === 'pizza') return index === (weak.op === '-' ? 3 : 2) ? weak : null;
  const { every } = BALANCE.weakness;
  return index < 6 && index % every === every - 1 ? weak : null;
};

/**
 * 7.5: a grade-2 step's sources without the levels above the grown-up's term (no term → all of them).
 * ①~③ keep their sources whatever the term (D61: carrying within a step comes from A3/A5 on its own).
 */
export function sourcesForTerm(
  src: (typeof STEP_SOURCES)[NumberStep],
  term: TermSetting | undefined,
): (typeof STEP_SOURCES)[NumberStep] {
  if (!term) return src;
  // a step never reads below its own term (④ = 2-1, ⑤ = 2-2), e.g. a saved step after the term was lowered
  const top = Math.max(termRank(term), termRank(src === STEP_SOURCES[5] ? '2-2' : '2-1'));
  const fits = (x: StepSource) => termRank(levelSpec(x.level).term) <= top;
  return { easy: src.easy.filter(fits), carry: src.carry.filter(fits) };
}

const PLAIN_SKILLS: readonly SkillId[] = ['ADD_NOCARRY', 'SUB_NOBORROW'];
const GENTLE_TRIES = 8;

/**
 * The gentlest question of a step (V2 R2): plain + / − without carrying where the stage has them (else any
 * easy source), the one with the smallest numbers among a few seeded tries. Never leaves the step's shape.
 */
export function gentleQuestion(
  easy: readonly StepSource[],
  step: NumberStep,
  rng: Rng,
  avoid: readonly string[],
  usable: readonly SkillId[],
  ok: (q: Question) => boolean,
): Question | null {
  const own = easy.filter((x) => usable.includes(x.skill));
  const plain = own.filter((x) => PLAIN_SKILLS.includes(x.skill));
  const pool = plain.length ? plain : own;
  let best: Question | null = null;
  for (let i = 0; i < GENTLE_TRIES * 3 && pool.length; i++) {
    const c = rng.pick(pool);
    const q = generateQuestion({ level: c.level, skill: c.skill, rng, avoid, forceSkill: c.force ?? false });
    if (q.skill !== c.skill || !ok(q) || !fitsStep(q, step)) continue;
    if (!best || size(q) < size(best)) best = q;
    if (i >= GENTLE_TRIES && best) break;
  }
  return best;
}

const size = (q: Question) => Math.max(...q.operands, q.result);

/**
 * Pick the next question for a stage: the adaptive engine chooses level/skill, then the stage keeps only
 * skills it can stage (e.g. fishing needs + / − / □). Returns the question and the session bookkeeping.
 */
export function nextStageQuestion(
  core: RoundCore,
  usable: readonly SkillId[],
  prefer?: (q: Question) => boolean,
  /** A stage's own question source (e.g. the bomb's easy ladder); null falls back to the adaptive pick. */
  custom?: (rng: Rng, avoid: readonly string[]) => Question | null,
): RoundCore {
  const before = core.session.recentKeys;
  return advanceRng(core, (rng) => {
    const r = nextQuestion(core.session, rng, core.day);
    let { question } = r.asked;
    const pick = r.asked.pick;
    const own0 = custom?.(rng, before) ?? null;
    // a stage's own question still has to have the island step's shape
    const own = own0 && core.step && !fitsStep(own0, core.step, shapeTerm(core)) ? null : own0;
    if (!own && core.step) {
      const q = stepQuestion(core, core.step, rng, before, usable, pick.skill, prefer);
      return {
        ...core,
        session: remember(r.session, before, q),
        asked: { question: q, pick: { ...pick, skill: q.skill } },
        puzzleHints: 0,
        hintCarry: 0,
        puzzleWrong: 0,
        puzzleStart: core.tick,
      };
    }
    if (own) {
      return {
        ...core,
        session: remember(r.session, before, own),
        asked: { question: own, pick: { ...pick, skill: own.skill } },
        puzzleHints: 0,
        hintCarry: 0,
        puzzleWrong: 0,
        puzzleStart: core.tick,
      };
    }
    const level = stageLevel(question.level, usable, core.shift, core.term);
    const skills = levelSpec(level).skills.filter((s) => usable.includes(s));
    const fits = (x: Question) => usable.includes(x.skill) && (!prefer || prefer(x));
    if (level !== question.level || !fits(question)) {
      // try the adaptive skill first, then every usable skill of the level, then neighbouring levels
      const order = [
        ...new Set([...(skills.includes(pick.skill) ? [pick.skill] : []), ...rng.shuffle(skills)]),
      ];
      let found: Question | null = null;
      const levels = [
        level,
        stageLevel(level, usable, -1, core.term),
        stageLevel(level, usable, 1, core.term),
      ];
      for (const lv of levels) {
        const lvSkills = lv === level ? order : levelSpec(lv).skills.filter((sk) => usable.includes(sk));
        for (const skill of lvSkills) {
          for (let i = 0; i < 25 && !found; i++) {
            const cand = generateQuestion({ level: lv, skill, rng, avoid: before });
            if (fits(cand)) found = cand;
          }
          if (found) break;
        }
        if (found) break;
      }
      if (!found) throw new Error(`no stage question for ${core.stage} at ${level}`);
      question = found;
    }
    return {
      ...core,
      session: remember(r.session, before, question),
      asked: { question, pick: { ...pick, skill: question.skill } },
      puzzleHints: 0,
      hintCarry: 0,
      puzzleWrong: 0,
      puzzleStart: core.tick,
    };
  });
}

/** Record a puzzle attempt. Wrong attempts never cost anything (P2); only the first try counts for mastery. */
export function recordAttempt(
  core: RoundCore,
  correct: boolean,
  given: number | null,
  misconception?: string,
): RoundCore {
  const asked = core.asked;
  if (!asked) return core;
  const q = asked.question;
  if (!correct) {
    const first = core.puzzleWrong === 0;
    let session = core.session;
    if (first)
      session = answerQuestion(
        session,
        asked,
        { correct: false, hintsUsed: core.puzzleHints + core.hintCarry },
        core.day,
      ).session;
    const rec: AnswerRecord = {
      questionId: q.id,
      operands: q.operands,
      level: q.level,
      skill: q.skill,
      correct: false,
      hintsUsed: core.puzzleHints + core.hintCarry,
      given,
      answer: q.answer,
      ticks: core.tick - core.puzzleStart,
      ...(misconception ? { misconception } : {}),
    };
    return {
      ...core,
      session,
      puzzleWrong: core.puzzleWrong + 1,
      wrong: core.wrong + 1,
      streak: 0,
      missRun: first ? core.missRun + 1 : core.missRun,
      answers: first ? [...core.answers, rec] : core.answers,
    };
  }
  let session = core.session;
  let answers = core.answers;
  if (core.puzzleWrong === 0) {
    session = answerQuestion(
      session,
      asked,
      { correct: true, hintsUsed: core.puzzleHints + core.hintCarry },
      core.day,
    ).session;
    answers = [
      ...answers,
      {
        questionId: q.id,
        operands: q.operands,
        level: q.level,
        skill: q.skill,
        correct: true,
        hintsUsed: core.puzzleHints + core.hintCarry,
        given,
        answer: q.answer,
        ticks: core.tick - core.puzzleStart,
      },
    ];
  }
  const streak = core.streak + 1;
  const highlights = [...core.highlights];
  if (q.tags.includes('SIX_SEVEN')) highlights.push('sixSeven');
  // the announced bonus puzzle (always the same place in the round): extra coins once (V2 5.3)
  const bonus = isBonus(core) && !highlights.includes('bonus');
  if (bonus) highlights.push('bonus');
  return {
    ...core,
    session,
    answers,
    correct: core.correct + 1,
    coins:
      core.coins +
      coinsForAnswer(true, core.puzzleHints + core.hintCarry) +
      (bonus ? BALANCE.bonus.coins : 0),
    streak,
    missRun: core.puzzleWrong === 0 ? 0 : core.missRun,
    highlights,
  };
}

export function takeHint(core: RoundCore): RoundCore {
  if (!core.asked || core.puzzleHints >= 4) return core;
  return { ...core, puzzleHints: core.puzzleHints + 1, hintsUsed: core.hintsUsed + 1 };
}

/** The bonus puzzle: a fixed place in long rounds (the 4th), shown with a ribbon — never chance (V2 5.3). */
export const isBonus = (core: Pick<RoundCore, 'index' | 'puzzles'>) =>
  core.puzzles >= BALANCE.bonus.minPuzzles && core.index === BALANCE.bonus.at;

/** The last puzzle of a round — the "big one" (same maths; the stage dresses it up). */
export const isFinale = (core: RoundCore) => core.puzzles > 1 && core.index === core.puzzles - 1;
/** Call right after the finale was solved: the bonus coins and the result badge (never a penalty, P2). */
export function finaleBonus(core: RoundCore): RoundCore {
  if (!isFinale(core) || core.highlights.includes('finale')) return core;
  return { ...core, coins: core.coins + BALANCE.finaleBonus, highlights: [...core.highlights, 'finale'] };
}

/** Advance to the next puzzle index; marks done after the last one. */
export function advancePuzzle(core: RoundCore): RoundCore {
  const index = core.index + 1;
  return { ...core, index, asked: null, done: index >= core.puzzles };
}

export function roundSummary(core: RoundCore): RoundResult {
  const cleared = core.index >= core.puzzles;
  const stars = starsFor({ cleared, hintsUsed: core.hintsUsed, wrong: core.wrong });
  return {
    stage: core.stage,
    cleared,
    puzzles: core.puzzles,
    correct: core.correct,
    wrong: core.wrong,
    hintsUsed: core.hintsUsed,
    stars,
    coins: core.coins,
    answers: core.answers,
    highlights: core.highlights,
    adaptiveAfter: core.session.adaptive,
    ...(core.easyStep > 0 ? { easyStep: core.easyStep } : {}),
  };
}

/** Band of the current puzzle's level ('0' counts as A for staging). */
export function bandOf(level: LevelId): 'A' | 'B' | 'C' {
  const b = levelSpec(level).band;
  return b === '0' ? 'A' : b;
}

export type { CarryPolicy };

/**
 * After hint step 4 (worked demo) the child retries a *new* problem of the same kind with different
 * numbers (SPEC §9.5) — the answer is never filled in. Hints already used still count for the medal.
 */
export function sameKindQuestion(
  core: RoundCore,
  prefer?: (q: Question) => boolean,
  /** Pair-finding puzzles whose kind fixes the answer (e.g. "make 10"): new parts are enough. */
  sameAnswerOk = false,
  /** A stage's own question source (the same one it gives `nextStageQuestion`). */
  custom?: (rng: Rng, avoid: readonly string[]) => Question | null,
): RoundCore {
  const asked = core.asked;
  if (!asked) return core;
  const old = asked.question;
  return advanceRng(core, (rng) => {
    let q = old;
    for (let i = 0; i < 200; i++) {
      const avoid = [...core.session.recentKeys, old.key];
      const cand =
        custom?.(rng, avoid) ??
        generateQuestion({ level: old.level, skill: old.skill, rng, avoid, forceSkill: true });
      if (core.step && !fitsStep(cand, core.step, shapeTerm(core))) continue;
      const sameShape =
        cand.form === old.form &&
        cand.missingIndex === old.missingIndex &&
        cand.ops.length === old.ops.length;
      // new numbers *and* a different answer, so the demo/old puzzle cannot be copied
      if (
        cand.key !== old.key &&
        (sameAnswerOk || cand.answer !== old.answer) &&
        sameShape &&
        (!prefer || prefer(cand))
      ) {
        q = cand;
        break;
      }
    }
    return {
      ...core,
      asked: { ...asked, question: q },
      session: remember(core.session, core.session.recentKeys, q),
      // the new puzzle starts with a fresh hint ladder (no glowing answer); spent hints carry over
      hintCarry: core.hintCarry + core.puzzleHints,
      puzzleHints: 0,
    };
  });
}
