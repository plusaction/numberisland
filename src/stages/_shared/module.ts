/** Stage plugin contract for the presentation layer (SPEC §6.4): pure rules + 3D scene + HUD hooks. */
import type { Choice, LevelId, Question } from '../../domain/edu/types';
import type { PhaseSpec } from '../../domain/fsm';
import type { CoopState } from '../../domain/stage/coop';
import type { Seat } from '../../domain/stage/turns';
import type { StageId, StageRules } from '../../domain/stage/types';
import type { RenderWorld } from '../../engine/world';
import type { BgmId } from '../../infra/audio/bgm';
import type { PointerInfo } from '../../scenes/common/controller';
import type { RoundCore, RoundOptions } from './round';

export interface StageCtx {
  reducedMotion: boolean;
  shakeIntensity: number;
  /** Gift toys the child already has (bomb shelf); the next one is the reward for finishing this round. */
  toys?: readonly string[];
  /** Which of the stage's five maps to stage (0–4, D62); the rules are the same on every map. */
  map?: number;
}

export interface StageScene<S, A> {
  /** Called every frame with the latest state (and the previous one, to fire one-shot effects). */
  sync(state: S, prev: S | null, dt: number): void;
  /** Pointer → actions (stages with drag keep their own gesture state). */
  pointer(p: PointerInfo, state: S, emit: (a: A) => void): void;
  /** Screen position (NDC) of a keyboard/tutorial target. */
  screenPos(state: S, targetId: number): { x: number; y: number } | null;
  /** Keyboard cursor highlight (null = none). */
  setCursor(targetId: number | null, held: number | null): void;
  /** Hint step ≥3 in "pair" puzzles: make one correct item glow (null = none). */
  setGlow?(targetId: number | null): void;
  dispose(): void;
}

/**
 * 🤝 둘이 동시에 (V3 2.2): the stage staged twice, side by side — lane 1 (left) for P1, lane 2 (right) for
 * P2. Every call names whose lane it is about; a tap tells which lane it landed in.
 */
export interface CoopScene<S, A> {
  sync(state: CoopState<S>, prev: CoopState<S> | null, dt: number): void;
  pointer(p: PointerInfo, state: CoopState<S>, emit: (seat: Seat, a: A) => void): void;
  screenPos(state: CoopState<S>, seat: Seat, targetId: number): { x: number; y: number } | null;
  setCursor(seat: Seat, targetId: number | null): void;
  setGlow?(seat: Seat, targetId: number | null): void;
  /** Lane `seat` is through and waits for the other one (a little cheer, no clock). */
  setWaiting?(seat: Seat, waiting: boolean): void;
  dispose(): void;
}

export interface KeyboardSpec<S, A> {
  /** Ordered selectable targets for ← → navigation. */
  targets(state: S): number[];
  /** Confirm on a target; `held` is a first-step selection (e.g. slime to drag). */
  confirm(state: S, target: number, held: number | null): { action?: A; hold?: number | null };
  /**
   * Direct picks (race): ↑ ← → ↓ (arrows, WASD, pad) each choose an answer at once instead of moving a
   * cursor. Return undefined when that direction has nothing to pick.
   */
  direct?(state: S, dir: 'up' | 'left' | 'right' | 'down'): A | undefined;
}

/** What the HUD needs from any stage state. */
export interface HudView {
  core: RoundCore;
  question: Question | null;
  /** Short goal line, e.g. "🎯 13" / "□ + 5 = 13". */
  goal: string;
  /** Ask the HUD to suggest undo (slime dead end). */
  stuck?: boolean;
  /** Wrong-try feedback to show (changes identity per try). */
  /** `slip`: the named slip behind a built answer (V2 R3) — the made-vs-target picture stays, a cue line joins. */
  wrong: { value: number; made?: number; tag?: string; slip?: string } | null;
  /** Something good just happened (praise toast). */
  success: boolean;
  canUndo?: boolean;
  /**
   * 'pair': the child must *find* the operands (fishing sum/diff, bomb). The hint ladder then shows the
   * target, a strategy and a glowing item — never the operands themselves.
   */
  hintMode?: 'standard' | 'pair';
  target?: number;
  pairOp?: '+' | '-';
  /** A big one-tap key the child should press now (e.g. "감아요!"), with dots for the presses left. */
  primary?: { label: string; left: number; off?: boolean };
  /** Four answers in a cross (↑ ← → ↓) at the bottom; the stage maps a value to an action (`crossAction`). */
  cross?: { choices: readonly Choice[]; tried: readonly number[]; off: boolean };
  /** A mini track under the goal: positions in squares, the child's place (1 = first). */
  race?: {
    me: number;
    rivals: readonly number[];
    length: number;
    place: number;
    stars: readonly number[];
    /** Booster fuel 0..1 (a little gauge). */
    fuel?: number;
  };
  /** The friend says this (speech bubble + read-aloud); spoken again only when `key` changes. */
  say?: { key: string; text: string };
  /** Scene-change card (iris wipe + big title) while `key` is the same. */
  cut?: { key: string; title: string };
  /** Big on-screen toggle keys (e.g. + / −); the stage maps an id to an action with `toggleAction`. */
  toggles?: { id: string; label: string; on: boolean }[];
  /** Step guide: 0 find, 1 think, 2 pick; `found`/`need` for the find step. */
  steps?: { at: 0 | 1 | 2; found: number; need: number };
}

export interface StageModule<S extends { phase: string; core: RoundCore }, A> {
  id: StageId;
  rules: StageRules<S, A> & { init(seed: number | string, level: LevelId, opts?: RoundOptions): S };
  bgm: BgmId;
  createScene(world: RenderWorld, ctx: StageCtx): StageScene<S, A>;
  /** The stage can be played by two children at once (V3 2.2): its two-lane scene. */
  coop?: { createScene(world: RenderWorld, ctx: StageCtx): CoopScene<S, A> };
  keyboard: KeyboardSpec<S, A>;
  hud(state: S): HudView;
  /** Actions that solve the current puzzle (tutorial ghost hand + bots). */
  solution(state: S): A[];
  /** The target an action presses, for the tutorial hand — needed when actions carry no `id` (택배 digits). */
  targetOf?(action: A): number | null;
  hintAction: A;
  /** Dispatched when the child closes hint step 4: same kind of puzzle, new numbers. */
  retryAction: A;
  /** One correct item to glow at hint step 3+ (pair puzzles). */
  glowTarget?(state: S): number | null;
  undoAction?: A;
  /** Ids picked so far, in order (their numbers fly into the goal's ? boxes). */
  picks?(state: S): readonly number[];
  pickValue?(state: S, id: number): number | undefined;
  /**
   * The stage's phases as an explicit table: where the child may act, which phases are timed shows, and
   * what may follow what. Tests check every transition seen in play against it; docs are generated from it.
   */
  phases: Readonly<Record<string, PhaseSpec<string>>>;
  initialPhase: string;
  /**
   * Everything of the stage's own state that its HUD shows, as a short string: the HUD re-renders when this
   * (or the shared round core: phase, question, coins, hints …) changes — not on every tick.
   */
  hudKey(state: S): string;
  /**
   * The stage runs in real time (race): the simulation waits while the hint panel is open, so reading a
   * hint never costs the child a place.
   */
  realtime?: boolean;
  /** The action for a HUD toggle key. */
  toggleAction?(id: string): A;
  /** The action for an answer of the HUD's `cross`. */
  crossAction?(value: number): A;
  /** The round's "big one" is on (last puzzle / match point): the HUD shows the finale ribbon. */
  finale?(state: S): boolean;
  /** A stage's own praise for the answer just given (instead of a line from the common pool). */
  praise?(state: S): string | null;
  /** Dispatched by the HUD's big `primary` key. */
  primaryAction?: A;
  /**
   * A scene point (a `screenPos` id) the toggle keys sit under — e.g. just below the child's cards. The
   * primary key then joins the same row; without it the toggles stay in the bottom-left corner.
   */
  toggleAnchor?: number;
}
