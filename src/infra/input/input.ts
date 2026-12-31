/**
 * Input manager: the keyboard (event.code) — keyboard and mouse only (D91).
 * Produces per-frame snapshots: `pressed` (edge) and `held`. Pointer picking is done by scenes.
 */
import { type Action, KEYMAP_SOLO, type Keymap, PREVENT_DEFAULT } from './actions';

export interface ActionSnapshot {
  pressed: ReadonlySet<Action>;
  held: ReadonlySet<Action>;
}

const RECENT = 32;

export class InputManager {
  private held = new Set<Action>();
  private pressedQueue = new Set<Action>();
  private keymap: Keymap = KEYMAP_SOLO;
  private listeners: ((a: Action) => void)[] = [];
  /** The last actions pressed, newest last (tests read it). */
  readonly recent: Action[] = [];
  enabled = true;
  /** On the island the space bar jumps, whichever button has the focus (Enter presses it; D153). */
  spacePlays = false;

  constructor(private readonly target: Window = window) {
    target.addEventListener('keydown', this.onDown, { passive: false });
    target.addEventListener('keyup', this.onUp);
    target.addEventListener('blur', this.onBlur);
  }

  setKeymap(map: Keymap) {
    this.keymap = map;
    this.held.clear();
  }

  /** Immediate callback for UI (menus) — gameplay should prefer `snapshot()`. */
  onAction(fn: (a: Action) => void): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }

  private onDown = (e: KeyboardEvent) => {
    const action = this.keymap[e.code];
    const inField = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
    // Let focused buttons keep native Space/Enter activation (keyboard-only play, P9).
    const onButton =
      e.target instanceof HTMLButtonElement &&
      ((e.code === 'Space' && !this.spacePlays) || e.code === 'Enter');
    if (!inField && !onButton && PREVENT_DEFAULT.has(e.code) && action) e.preventDefault();
    if (!this.enabled || !action || inField) return;
    // the focused button presses itself
    if (!e.repeat) this.press(onButton && action === 'primary' ? 'confirm' : action);
    this.held.add(action);
  };

  private press(a: Action) {
    this.pressedQueue.add(a);
    this.recent.push(a);
    if (this.recent.length > RECENT) this.recent.shift();
    for (const l of this.listeners) l(a);
  }

  private onUp = (e: KeyboardEvent) => {
    const action = this.keymap[e.code];
    if (action) this.held.delete(action);
  };

  private onBlur = () => {
    this.held.clear();
  };

  /** Call once per simulation tick. */
  snapshot(): ActionSnapshot {
    const pressed = new Set(this.pressedQueue);
    this.pressedQueue.clear();
    return { pressed, held: new Set(this.held) };
  }

  dispose() {
    this.target.removeEventListener('keydown', this.onDown);
    this.target.removeEventListener('keyup', this.onUp);
    this.target.removeEventListener('blur', this.onBlur);
  }
}
