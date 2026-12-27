/** Action map (SPEC §8.1): every control is an action; keys always by `event.code`. */
/** Keyboard and mouse only, one child (D91). */
export type Action =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'confirm'
  | 'primary'
  | 'cancel'
  | 'hint'
  | 'undo'
  | 'pause'
  /** Touch the next toy in the scenery (v3.2): what a mouse does by pressing it. */
  | 'toy';

export type Keymap = Record<string, Action>;

/** The keys (arrows + WASD + Enter/Space). */
export const KEYMAP_SOLO: Keymap = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  KeyW: 'up',
  KeyS: 'down',
  KeyA: 'left',
  KeyD: 'right',
  Enter: 'confirm',
  NumpadEnter: 'confirm',
  Space: 'primary', // the big button ("여기!", "계산"); where there is none it confirms like Enter
  Escape: 'cancel',
  Backspace: 'undo',
  KeyH: 'hint',
  KeyP: 'pause',
  KeyB: 'toy',
};

/** Codes whose browser default (scroll, back, zoom) must be prevented while playing. */
export const PREVENT_DEFAULT = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
  'Backspace',
]);

/** Cross layout for 4-choice answers: ↑ ← → ↓ map to choice slots 0..3. */
export const CROSS_SLOTS: Record<'up' | 'left' | 'right' | 'down', 0 | 1 | 2 | 3> = {
  up: 0,
  left: 1,
  right: 2,
  down: 3,
};
