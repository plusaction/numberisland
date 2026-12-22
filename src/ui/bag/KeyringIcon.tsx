/**
 * One keyring: a metal ring, a short chain and its charm, shaded like a clay toy (soft light from the top left,
 * dark outline) — the same look as the monster-dex portraits. Not owned yet = a plain silhouette.
 */
import { useId } from 'react';
import type { Keyring } from '../../domain/keyrings';
import { charmBits, charmHang, DIGIT_COLOR } from './charms';

const LINE = '#3b3355';
const HIDDEN = '#8d84ad';

export function KeyringIcon({ ring, open = true }: { ring: Keyring; open?: boolean }) {
  const id = useId().replace(/:/g, '');
  const bits = charmBits(ring);
  const solid = bits.filter((b) => !b.top);
  return (
    <svg viewBox="0 0 44 60" aria-hidden="true" className="keyring">
      <defs>
        <radialGradient id={id} cx="0.32" cy="0.26" r="0.9">
          <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor={LINE} stopOpacity="0.26" />
        </radialGradient>
      </defs>
      <circle cx="22" cy="8" r="5.4" fill="none" stroke={LINE} strokeWidth="4.4" />
      <circle cx="22" cy="8" r="5.4" fill="none" stroke={open ? '#ffd45e' : HIDDEN} strokeWidth="2" />
      <rect
        x="20.3"
        y="12.5"
        width="3.4"
        height={39 + charmHang(ring) - 12.5}
        rx="1.7"
        fill={open ? '#ffe9a8' : HIDDEN}
        stroke={LINE}
      />
      <g transform="translate(22 39)">
        {solid.map((b) => (
          <path key={b.d} d={b.d} fill={LINE} stroke={LINE} strokeWidth="3.4" strokeLinejoin="round" />
        ))}
        {(open ? bits : solid).map((b) => (
          <path key={b.d} d={b.d} fill={open ? b.c : HIDDEN} />
        ))}
        {open && solid.map((b) => <path key={b.d} d={b.d} fill={`url(#${id})`} />)}
        {ring.group === 'num' && open && (
          <text y="8" textAnchor="middle" className="keyring-digit" fill={DIGIT_COLOR}>
            {ring.n}
          </text>
        )}
      </g>
    </svg>
  );
}
