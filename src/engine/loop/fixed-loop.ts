/**
 * Fixed 60 Hz simulation + interpolated rendering (SPEC §6.3).
 * The accumulator is capped (no spiral of death) and the loop pauses while the tab is hidden.
 *
 * Two clocks (D148). A game is judged and replayed, so it advances in exact 60 Hz steps. A scene that judges nothing
 * (the island) advances by the time that really passed, once a picture: with fixed steps a 75 or 144 Hz screen — or
 * a 60 Hz one whose pictures come a hair early or late — showed the walker standing still in one picture and
 * jumping two steps in the next.
 *
 * A game's *picture* runs on the second clock too (v4.1, D155): its rules take exact steps, but what is shown moves by
 * the time that really passed. Each step is told its share of that time (`shown`), and a picture between two steps
 * (a fast screen) is drawn all the same, with `between`. Springs, swims and walks are then even at 75, 120 and 144 Hz.
 */
export const STEP = 1 / 60;
const MAX_FRAME = 0.25;
/** The longest step of a free-running scene: a slower picture is walked through in several (walls, springs). */
const MAX_FREE_STEP = 1 / 30;
/** A picture this close to a whole number of steps counts as exactly that (timer jitter, 59.94 Hz screens). */
const SNAP = 0.002;

/** Time of one picture, put on the 60 Hz grid when it is as good as on it. */
export function snapToSteps(dt: number): number {
  const n = Math.round(dt / STEP);
  return n > 0 && Math.abs(dt - n * STEP) < SNAP ? n * STEP : dt;
}

export interface LoopCallbacks {
  /**
   * Advance the simulation: by exactly STEP seconds, or by the picture's own time while `free` says so. `shown` =
   * the real seconds the picture moves on with this step.
   */
  update(dt: number, tick: number, shown: number): void;
  /** A picture without a step of its own: only what is seen moves on, by so many seconds. */
  between?(shown: number): void;
  /** Draw; alpha ∈ [0,1) is the interpolation factor between the last two simulation states. */
  render(alpha: number, frameDt: number): void;
  /** The scene now up judges nothing: it moves with the pictures instead of in fixed steps. */
  free?(): boolean;
}

export interface FixedLoop {
  start(): void;
  stop(): void;
  readonly running: boolean;
  readonly tick: number;
  /** Frame time EMA in ms (for quality tiers / debug HUD). */
  readonly frameMs: number;
  /** Advance manually (tests, replays). */
  advance(seconds: number): void;
  dispose(): void;
}

export function createFixedLoop(
  cb: LoopCallbacks,
  raf = globalThis.requestAnimationFrame?.bind(globalThis),
): FixedLoop {
  let acc = 0;
  let last = -1;
  let tick = 0;
  let running = false;
  let handle = 0;
  let frameMs = 16.7;
  let hiddenPaused = false;

  const advance = (seconds: number) => {
    if (cb.free?.()) {
      acc = 0;
      const dt = Math.min(seconds, MAX_FRAME);
      if (dt <= 0) return;
      const n = Math.ceil(dt / MAX_FREE_STEP - 1e-6);
      for (let i = 0; i < n; i++) cb.update(dt / n, tick++, dt / n);
      return;
    }
    const dt = Math.min(snapToSteps(seconds), MAX_FRAME);
    acc += dt;
    // a hair under a whole step is a whole step (sums of 1/60 in floating point)
    const n = Math.floor(acc / STEP + 1e-7);
    for (let i = 0; i < n; i++) {
      cb.update(STEP, tick, dt / n);
      tick++;
    }
    acc = Math.max(0, acc - n * STEP);
    if (n === 0 && dt > 0) cb.between?.(dt);
  };

  const frame = (now: number) => {
    if (!running) return;
    const t = now / 1000;
    const dt = last < 0 ? STEP : t - last;
    last = t;
    frameMs = frameMs * 0.9 + dt * 1000 * 0.1;
    advance(dt);
    cb.render(acc / STEP, dt);
    handle = raf ? raf(frame) : 0;
  };

  const onVisibility = () => {
    if (document.hidden && running) {
      hiddenPaused = true;
      stop();
    } else if (!document.hidden && hiddenPaused) {
      hiddenPaused = false;
      start();
    }
  };
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);

  function start() {
    if (running) return;
    running = true;
    last = -1;
    if (raf) handle = raf(frame);
  }
  function stop() {
    running = false;
    if (handle) globalThis.cancelAnimationFrame?.(handle);
    handle = 0;
  }

  return {
    start,
    stop,
    get running() {
      return running;
    },
    get tick() {
      return tick;
    },
    get frameMs() {
      return frameMs;
    },
    advance,
    dispose() {
      stop();
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
    },
  };
}
