/**
 * Finger preview (V2 2.4): while a finger holds a toy that carries a number, that number is shown big just
 * above the finger (a small toy under a fingertip is otherwise hidden by the finger itself). The runtime
 * says what is pressed; the stage screen draws it. Plain observable — no DOM here.
 */
export interface Preview {
  text: string;
  /** Normalised device coords of the press. */
  x: number;
  y: number;
}

type Listener = (p: Preview | null) => void;
const listeners = new Set<Listener>();
let current: Preview | null = null;

export function setPreview(p: Preview | null) {
  if (p === current || (p && current && p.text === current.text && p.x === current.x && p.y === current.y))
    return;
  current = p;
  for (const fn of listeners) fn(p);
}

export function onPreview(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
