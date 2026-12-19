/**
 * 🎉 An island friend pops in to cheer on a combo or the finale puzzle (V2 5.4): the first island's
 * jelly monster, or the rainbow island's cloud sheep / rainbow bird. Small inline drawings next to the
 * badge — never over the play area, picked by rule (no chance), still with reduced motion.
 */
import type { StageId } from '../../domain/stage/types';
import { islandOf } from '../../domain/stage/types';
import { ko } from '../../i18n/ko';

export type CheerWho = 'monster' | 'sheep' | 'bird';

/** Who comes: island 1 → the monster friend; island 2 → sheep on odd combo steps, bird otherwise. */
export function cheerWho(stage: StageId, level: number): CheerWho {
  if (islandOf(stage) === 1) return 'monster';
  return level % 2 === 1 ? 'sheep' : 'bird';
}

const INK = '#3b3355';

function Monster() {
  return (
    <>
      <path d="M14 13 L11 4 L19 10 Z M34 13 L37 4 L29 10 Z" fill="#ffd84d" />
      <ellipse cx="24" cy="27" rx="17" ry="15" fill="#9b7cf0" />
      <ellipse cx="18" cy="24" rx="4" ry="4.6" fill="#fff" />
      <ellipse cx="30" cy="24" rx="4" ry="4.6" fill="#fff" />
      <circle cx="18.6" cy="24.8" r="2.2" fill={INK} />
      <circle cx="30.6" cy="24.8" r="2.2" fill={INK} />
      <ellipse cx="13" cy="30" rx="2.6" ry="1.6" fill="#ff9fb8" />
      <ellipse cx="35" cy="30" rx="2.6" ry="1.6" fill="#ff9fb8" />
      <path d="M19 31 Q24 36 29 31" stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round" />
      <ellipse cx="16" cy="42" rx="5" ry="2.6" fill="#7d5fd6" />
      <ellipse cx="32" cy="42" rx="5" ry="2.6" fill="#7d5fd6" />
    </>
  );
}

const PUFFS = [
  [10, 22],
  [18, 22],
  [26, 22],
  [34, 22],
  [38, 22],
  [14, 32],
  [30, 32],
] as const;

function Sheep() {
  return (
    <>
      {PUFFS.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="8" fill="#ffffff" stroke="#e3e8f5" />
      ))}
      <ellipse cx="24" cy="27" rx="9" ry="8" fill="#ffe7d1" />
      <circle cx="21" cy="26" r="1.6" fill={INK} />
      <circle cx="27" cy="26" r="1.6" fill={INK} />
      <path d="M21.5 30 Q24 32.5 26.5 30" stroke={INK} strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <ellipse cx="14.5" cy="24" rx="3.4" ry="2" fill="#ffd0b0" />
      <ellipse cx="33.5" cy="24" rx="3.4" ry="2" fill="#ffd0b0" />
    </>
  );
}

function Bird() {
  return (
    <>
      <path d="M8 26 Q16 10 22 24 Z" fill="#ff7fa8" />
      <path d="M8 30 Q16 16 22 28 Z" fill="#ffb347" />
      <path d="M8 34 Q16 22 22 32 Z" fill="#4a9fe0" />
      <ellipse cx="27" cy="28" rx="12" ry="10" fill="#ffd84d" />
      <circle cx="31" cy="25" r="2" fill={INK} />
      <path d="M38 27 L45 29 L38 31 Z" fill="#ff9a3c" />
      <ellipse cx="29" cy="31" rx="2.4" ry="1.5" fill="#ff9fb8" />
      <path d="M24 38 L23 43 M30 38 L31 43" stroke="#ff9a3c" strokeWidth="2" strokeLinecap="round" />
    </>
  );
}

export function CheerFriend({ who }: { who: CheerWho }) {
  return (
    <svg
      className={`cheer-friend cheer-${who}`}
      data-testid="cheer-friend"
      data-who={who}
      viewBox="0 0 48 48"
      role="img"
      aria-label={ko.cheer[who]}
    >
      {who === 'monster' ? <Monster /> : who === 'sheep' ? <Sheep /> : <Bird />}
    </svg>
  );
}
