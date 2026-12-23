/**
 * A monster-dex guest drawn from its shape data (V3 3.1): the same front view the F2 silhouette check
 * measures, shaded like a clay toy (a soft light from the top-left, a dark outline). A guest not met yet is
 * its plain silhouette with a "?" (P1: the child can see how many friends are still to meet).
 */
import { useId } from 'react';
import type { DexEntry } from '../../domain/dex/dex';
import { FRAME, lookShapes, type Part, type Shape } from '../../domain/dex/shapes';
import type { StageId } from '../../domain/stage/types';
import { PALETTE } from '../../engine/palette';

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
function shade(hex: string, k: number): string {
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

const SHADOW = '#3b3355';

// frame → SVG: y flips (the frame grows up, SVG grows down)
const sx = (x: number) => x - FRAME.x0;
const sy = (y: number) => FRAME.y1 - y;

/** A square view around the guest's outline (and the ground under it), so every guest fills its card. */
function viewOf(outline: readonly Shape[]): string {
  let x0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  for (const s of outline) {
    if (s.kind === 'ellipse') {
      const c = Math.cos(s.rot ?? 0);
      const n = Math.sin(s.rot ?? 0);
      const hx = Math.hypot(s.rx * c, s.ry * n);
      const hy = Math.hypot(s.rx * n, s.ry * c);
      x0 = Math.min(x0, s.cx - hx);
      x1 = Math.max(x1, s.cx + hx);
      y1 = Math.max(y1, s.cy + hy);
    } else
      for (const [x, y] of s.pts) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  }
  const bottom = -0.14; // a little ground under the feet for the shadow
  const side = Math.max(x1 - x0, y1 - bottom) * 1.08;
  const cx = (x0 + x1) / 2;
  return `${sx(cx - side / 2)} ${sy(bottom + side)} ${side} ${side}`;
}

function ShapeEl({ s, fill, stroke }: { s: Shape; fill: string; stroke?: string }) {
  const line = stroke ? { stroke, strokeWidth: 0.07, strokeLinejoin: 'round' as const } : {};
  if (s.kind === 'ellipse')
    return (
      <ellipse
        cx={sx(s.cx)}
        cy={sy(s.cy)}
        rx={s.rx}
        ry={s.ry}
        transform={s.rot ? `rotate(${(-s.rot * 180) / Math.PI} ${sx(s.cx)} ${sy(s.cy)})` : undefined}
        fill={fill}
        {...line}
      />
    );
  return <polygon points={s.pts.map(([x, y]) => `${sx(x)},${sy(y)}`).join(' ')} fill={fill} {...line} />;
}

const OUTLINE: ReadonlySet<Part> = new Set(['body', 'accent']);

export function DexPortrait({ entry, open, size = 72 }: { entry: DexEntry; open: boolean; size?: number }) {
  const id = useId().replace(/:/g, '');
  const shapes = lookShapes(entry.look);
  const outline = shapes.filter((s) => OUTLINE.has(s.part));
  const c = dexColors(entry);
  const fillOf = (p: Part): string => {
    switch (p) {
      case 'body':
        return `url(#b${id})`;
      case 'accent':
        return `url(#a${id})`;
      case 'eye':
        return PALETTE.white;
      case 'pupil':
        return PALETTE.ink;
      case 'cheek':
        return '#ff9fb8';
      case 'mouth':
        return '#c9506e';
    }
  };
  return (
    <svg viewBox={viewOf(outline)} width={size} height={size} aria-hidden="true" className="dex-portrait">
      <defs>
        <radialGradient id={`b${id}`} cx="0.35" cy="0.3" r="0.85">
          <stop offset="0" stopColor={shade(c.body, 0.45)} />
          <stop offset="0.55" stopColor={c.body} />
          <stop offset="1" stopColor={shade(c.body, -0.22)} />
        </radialGradient>
        <radialGradient id={`a${id}`} cx="0.35" cy="0.3" r="0.9">
          <stop offset="0" stopColor={shade(c.accent, 0.4)} />
          <stop offset="1" stopColor={shade(c.accent, -0.18)} />
        </radialGradient>
      </defs>
      {/* ground shadow */}
      <ellipse cx={sx(0)} cy={sy(0.02)} rx={0.9} ry={0.1} fill={SHADOW} opacity={0.18} />
      {open ? (
        <>
          {/* a dark outline behind everything, then the coloured shapes, then the face */}
          <g>
            {outline.map((s, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: shapes are a fixed list per guest
              <ShapeEl key={`o${i}`} s={s} fill={SHADOW} stroke={SHADOW} />
            ))}
          </g>
          {shapes.map((s, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: shapes are a fixed list per guest
            <ShapeEl key={i} s={s} fill={fillOf(s.part)} />
          ))}
        </>
      ) : (
        <>
          {outline.map((s, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: shapes are a fixed list per guest
            <ShapeEl key={i} s={s} fill="#5a5079" />
          ))}
          <text
            x={sx(0)}
            y={sy(0.55)}
            textAnchor="middle"
            fontSize={0.62}
            fontWeight={900}
            fill={PALETTE.cream}
            opacity={0.9}
          >
            ?
          </text>
        </>
      )}
    </svg>
  );
}
