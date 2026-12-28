/**
 * The ground of an island as the walking friend sees it — pure maths (no three.js), unit-tested: round things
 * standing on a round island, is a spot free, the way round from here to there, and a push out of anything
 * walked into.
 */

export interface Obstacle {
  x: number;
  z: number;
  /** The room it takes on the ground (grass and other things keep out of it). */
  r: number;
  /** How far its solid part reaches, when that is not most of `r`: 0 = soft, the friend walks through it (a bush). */
  solid?: number;
}

/** What the friend bumps into: a little less than the room a thing takes, so two things side by side leave a way. */
export const girth = (o: Obstacle) => o.solid ?? o.r * 0.85;

export interface Ground {
  obstacles: readonly Obstacle[];
  /** Walkable disc: the friend's centre stays within this radius. */
  edge: number;
  /** The friend's body radius. */
  body: number;
}

export interface Spot {
  x: number;
  z: number;
}

/** Is the point free (outside every obstacle grown by the body radius plus a margin, inside the edge)? */
export function isFree(w: Ground, x: number, z: number, margin = 0.15): boolean {
  if (Math.hypot(x, z) > w.edge - margin) return false;
  return w.obstacles.every((o) => {
    const r = girth(o);
    return !r || Math.hypot(x - o.x, z - o.z) >= r + w.body + margin;
  });
}

// ── route planning on a coarse grid (cheap: only when a new goal is chosen)
const CELL = 0.3;
type Cell = { i: number; j: number };
const cellX = (w: Ground, i: number) => i * CELL - w.edge;
const size = (w: Ground) => Math.round((w.edge * 2) / CELL) + 1;

function freeGrid(w: Ground): Uint8Array {
  const n = size(w);
  const g = new Uint8Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) g[i * n + j] = isFree(w, cellX(w, i), cellX(w, j), 0.06) ? 1 : 0;
  return g;
}

/** The biggest stretch of open ground on the grid (1 = part of it): pockets with no way out are left out. */
function openGround(w: Ground): Uint8Array {
  const n = size(w);
  const g = freeGrid(w);
  const seen = new Uint8Array(n * n);
  let main: number[] = [];
  for (let k = 0; k < n * n; k++) {
    if (!g[k] || seen[k]) continue;
    const part = [k];
    seen[k] = 1;
    for (let at = 0; at < part.length; at++) {
      const c = part[at] as number;
      const j = c % n;
      for (const nk of [c + n, c - n, j < n - 1 ? c + 1 : -1, j > 0 ? c - 1 : -1]) {
        if (nk < 0 || nk >= n * n || !g[nk] || seen[nk]) continue;
        seen[nk] = 1;
        part.push(nk);
      }
    }
    if (part.length > main.length) main = part;
  }
  const out = new Uint8Array(n * n);
  for (const k of main) out[k] = 1;
  return out;
}

/** The marked cell nearest to a point; `seen`: only one with a straight free way to it. */
function nearestCell(w: Ground, g: Uint8Array, x: number, z: number, seen = false): Cell | null {
  const n = size(w);
  let best: Cell | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  for (let k = 0; k < n * n; k++) {
    if (!g[k]) continue;
    const i = Math.floor(k / n);
    const j = k % n;
    const d = Math.hypot(cellX(w, i) - x, cellX(w, j) - z);
    if (d >= bestD || (seen && !clearLine(w, x, z, cellX(w, i), cellX(w, j), 0.005))) continue;
    bestD = d;
    best = { i, j };
  }
  return best;
}

/** Straight line from a to b keeps clear of everything (for shortening the route). */
function clearLine(w: Ground, ax: number, az: number, bx: number, bz: number, margin = 0.04): boolean {
  const len = Math.hypot(bx - ax, bz - az);
  const steps = Math.max(1, Math.ceil(len / 0.15));
  for (let k = 1; k <= steps; k++) {
    const t = k / steps;
    if (!isFree(w, ax + (bx - ax) * t, az + (bz - az) * t, margin)) return false;
  }
  return true;
}

/** A* over the grid (8 directions), then pulled tight: the fewest way points with clear lines between. */
export function planPath(w: Ground, fx: number, fz: number, tx: number, tz: number): Spot[] {
  if (clearLine(w, fx, fz, tx, tz)) return [{ x: tx, z: tz }];
  const n = size(w);
  const g = openGround(w);
  const a = nearestCell(w, g, fx, fz, true) ?? nearestCell(w, g, fx, fz);
  const b = nearestCell(w, g, tx, tz);
  if (!a || !b) return [];
  const key = (c: Cell) => c.i * n + c.j;
  const cost = new Float32Array(n * n).fill(Number.POSITIVE_INFINITY);
  const from = new Int32Array(n * n).fill(-1);
  const open: { k: number; f: number }[] = [{ k: key(a), f: 0 }];
  cost[key(a)] = 0;
  const goal = key(b);
  while (open.length) {
    let bi = 0;
    for (let q = 1; q < open.length; q++)
      if ((open[q] as { f: number }).f < (open[bi] as { f: number }).f) bi = q;
    const { k } = open.splice(bi, 1)[0] as { k: number };
    if (k === goal) break;
    const ci = Math.floor(k / n);
    const cj = k % n;
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue;
        const i = ci + di;
        const j = cj + dj;
        if (i < 0 || j < 0 || i >= n || j >= n || !g[i * n + j]) continue;
        // no corner cutting past a blocked cell
        if (di && dj && (!g[(ci + di) * n + cj] || !g[ci * n + cj + dj])) continue;
        const nk = i * n + j;
        const c = (cost[k] as number) + (di && dj ? Math.SQRT2 : 1);
        if (c < (cost[nk] as number)) {
          cost[nk] = c;
          from[nk] = k;
          open.push({ k: nk, f: c + Math.hypot(i - b.i, j - b.j) });
        }
      }
  }
  if (from[goal] === -1 && goal !== key(a)) return [];
  const cells: Spot[] = [];
  for (let k = goal; k !== -1; k = from[k] as number)
    cells.push({ x: cellX(w, Math.floor(k / n)), z: cellX(w, k % n) });
  cells.reverse();
  cells.push({ x: tx, z: tz });
  // string pulling
  const out: Spot[] = [];
  let ax = fx;
  let az = fz;
  let i = 0;
  while (i < cells.length) {
    let j = cells.length - 1;
    while (j > i && !clearLine(w, ax, az, (cells[j] as { x: number }).x, (cells[j] as { z: number }).z)) j--;
    const p = cells[j] as { x: number; z: number };
    out.push(p);
    ax = p.x;
    az = p.z;
    i = j + 1;
  }
  return out;
}

/** The spot nearest to (x, z) on the open ground (never in a corner with no way out). */
export function openSpot(w: Ground, x: number, z: number): Spot {
  const g = openGround(w);
  const c = nearestCell(w, g, x, z);
  if (!c) return { x, z };
  const at = { x: cellX(w, c.i), z: cellX(w, c.j) };
  return isFree(w, x, z, 0.06) && Math.hypot(at.x - x, at.z - z) < CELL ? { x, z } : at;
}

/** Is there no way from here onto the open ground: shut in between things that were put down around it? */
export function shutIn(w: Ground, x: number, z: number): boolean {
  return nearestCell(w, openGround(w), x, z, true) === null;
}

/** Never inside a thing, never off the island. Returns the last thing touched, or null. */
export function pushOut(w: Ground, s: Spot): Obstacle | null {
  let hit: Obstacle | null = null;
  // (a few passes: leaving one thing must not leave it inside a neighbour or over the edge)
  for (let pass = 0; pass < 4; pass++) {
    for (const o of w.obstacles) {
      if (!girth(o)) continue;
      const R = girth(o) + w.body;
      const dx = s.x - o.x;
      const dz = s.z - o.z;
      const d = Math.hypot(dx, dz);
      if (d >= R) continue;
      const k = d > 1e-6 ? R / d : 1;
      s.x = o.x + (d > 1e-6 ? dx * k : R);
      s.z = o.z + (d > 1e-6 ? dz * k : 0);
      hit = o;
    }
    const r = Math.hypot(s.x, s.z);
    if (r > w.edge) {
      s.x *= w.edge / r;
      s.z *= w.edge / r;
    }
  }
  return hit;
}
