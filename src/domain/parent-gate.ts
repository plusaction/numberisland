import { createRng } from './rng/rng';

/**
 * The grown-up door's second lock (SPEC §13): after the 3-second hold, one two-digit × one-digit product
 * — multiplication past the times tables is not grade 1–2 maths, so a child does not get in by chance.
 */
export function gateCheck(seed: string): { a: number; b: number } {
  const rng = createRng(seed);
  return { a: rng.int(12, 19), b: rng.int(3, 9) };
}
