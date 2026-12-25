/**
 * 🎒 Keyrings (V3 3.2): forty little charms a child gets for collecting challenge badges, in one fixed order —
 * no luck, no price. What is owned is counted from the badges, which are never taken away, so a keyring can
 * never close again (P2). Up to six hang on the bag; taking one off only takes it off the bag.
 */
import { BALANCE } from './balance';

export type KeyringGroup = 'shape' | 'fruit' | 'num' | 'gem';
export const KEYRING_GROUPS: readonly KeyringGroup[] = ['shape', 'fruit', 'num', 'gem'];
/** Charms per group. */
export const KEYRING_GROUP_SIZE = 10;

export interface Keyring {
  id: string;
  group: KeyringGroup;
  /** Which charm of its group (0–9; for `num` it is the digit itself). */
  n: number;
}

/** In the order they open: one of each group in turn, so the new one is always a different kind. */
export const KEYRINGS: readonly Keyring[] = Array.from(
  { length: KEYRING_GROUPS.length * KEYRING_GROUP_SIZE },
  (_, k) => {
    const group = KEYRING_GROUPS[k % KEYRING_GROUPS.length] as KeyringGroup;
    const n = Math.floor(k / KEYRING_GROUPS.length);
    return { id: `${group}.${n}`, group, n };
  },
);

/** Badges needed for the k-th keyring (0-based): one each at first, then two each. */
export function badgesForKeyring(k: number): number {
  const { oneEach } = BALANCE.keyrings;
  return k < oneEach ? k + 1 : oneEach + (k - oneEach + 1) * 2;
}

/** The keyrings owned with this many badges. */
export const keyringsOpen = (badges: number): readonly Keyring[] =>
  KEYRINGS.filter((_, k) => badges >= badgesForKeyring(k));

/** The ones that opened while the badge count went from `before` to `after`. */
export const keyringsNewlyOpen = (before: number, after: number): readonly Keyring[] =>
  KEYRINGS.filter((_, k) => before < badgesForKeyring(k) && after >= badgesForKeyring(k));

/** How many more badges open this keyring (0 = owned). */
export const badgesToKeyring = (id: string, badges: number): number =>
  Math.max(0, badgesForKeyring(KEYRINGS.findIndex((r) => r.id === id)) - badges);

/** What really hangs on the bag: owned, known, no doubles, at most six (a saved file may hold anything). */
export function keyringsWorn(on: readonly string[], badges: number): readonly Keyring[] {
  const owned = keyringsOpen(badges);
  return [...new Set(on)]
    .map((id) => owned.find((r) => r.id === id))
    .filter((r): r is Keyring => !!r)
    .slice(0, BALANCE.keyrings.slots);
}

/** Hang an owned keyring on the bag, or take it off again. A full bag, or one not owned yet, changes nothing. */
export function toggleKeyring(
  on: readonly string[],
  id: string,
  badges: number,
): { on: string[]; did: 'on' | 'off' | 'full' | 'locked' } {
  const worn = keyringsWorn(on, badges).map((r) => r.id);
  if (worn.includes(id)) return { on: worn.filter((x) => x !== id), did: 'off' };
  if (!keyringsOpen(badges).some((r) => r.id === id)) return { on: worn, did: 'locked' };
  if (worn.length >= BALANCE.keyrings.slots) return { on: worn, did: 'full' };
  return { on: [...worn, id], did: 'on' };
}
