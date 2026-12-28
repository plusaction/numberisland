/** The guests' colours: the dex card (SVG) and the friends on the island (3D) are painted alike. */
import type { StageId } from '../stage/types';
import type { DexEntry } from './dex';

/** Body / accent colours per stage (a stage's three guests are one family, each a shade apart). */
const FAMILY: Record<StageId, readonly [string, string]> = {
  bomb: ['#ff8f70', '#ffd166'],
  zombie: ['#8bd48f', '#b9a6f2'],
  fishing: ['#6fd0e3', '#ffb38a'],
  slime: ['#a8ebd8', '#ff8fab'],
  escape: ['#b9a6f2', '#ffd166'],
  pizza: ['#ffd166', '#ff8f70'],
  cardbattle: ['#ff8fab', '#6fd0e3'],
  race: ['#7fb2ff', '#ffd166'],
  frog: ['#9be07a', '#ff8fab'],
  scale: ['#ffb38a', '#7fb2ff'],
  fruit: ['#ff9f9f', '#8bd48f'],
  bubble: ['#bfe6ff', '#ff8fab'],
  train: ['#ff7f9f', '#bfe6ff'],
  bee: ['#ffd84d', '#8a6a5c'],
  castle: ['#c9b6ff', '#ffb38a'],
  rocket: ['#8fa6ff', '#ffd166'],
  elevator: ['#ffc27a', '#b9a6f2'],
  coins: ['#f7d070', '#8bd48f'],
  kangaroo: ['#e0a884', '#a8ebd8'],
  parcel: ['#d9b48a', '#ff8fab'],
  octopus: ['#ff8f9f', '#ffd166'],
  shells: ['#ffc4d6', '#bfe6ff'],
  shoal: ['#ffb14d', '#6fd0e3'],
  submarine: ['#ffd84d', '#7fb2ff'],
};

/** A shade of a hex colour: k < 0 darker, k > 0 lighter. */
export function shade(hex: string, k: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) =>
    Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k),
  );
  return `#${ch.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

export function dexColors(e: DexEntry): { body: string; accent: string } {
  const [body, accent] = FAMILY[e.stage];
  return { body: shade(body, [0, -0.1, 0.18][e.k] ?? 0), accent };
}
