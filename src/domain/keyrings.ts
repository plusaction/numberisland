/**
 * 🎒 Keyrings (V3 3.2): forty little charms a child gets for winning trophies, in one fixed order — no luck, no
 * price. What is owned is counted from the trophies, which are never taken away, so a keyring can never close
 * again (P2). Up to six hang on the bag; taking one off only takes it off the bag.
 */
import { BALANCE } from './balance';
import type { Profile } from './profile';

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

type Holder = Pick<Profile, 'trophies' | 'kept'>;

/** Trophies needed for the k-th keyring (0-based): the first one soon, then one every so many. */
export const trophiesForKeyring = (k: number): number => BALANCE.keyrings.first + k * BALANCE.keyrings.every;

/**
 * The same for this child: one who had more keyrings before V3.1 than the trophies give now goes on from there,
 * one every so many, instead of waiting weeks for the count to catch up.
 */
function markFor(k: number, p: Holder): number {
  const { keyrings: had, keyringsFrom: from } = p.kept;
  if (k < had) return 0;
  const mark = trophiesForKeyring(k);
  return had > 0 && from !== undefined ? Math.min(mark, from + (k - had + 1) * BALANCE.keyrings.every) : mark;
}

/** The keyrings owned: by the trophies won, or kept from before V3.1. */
export const keyringsOpen = (p: Holder): readonly Keyring[] =>
  KEYRINGS.filter((_, k) => p.trophies.total >= markFor(k, p));

/** The ones that opened between two states of a profile. */
export const keyringsNewlyOpen = (before: Holder, after: Holder): readonly Keyring[] => {
  const had = keyringsOpen(before);
  return keyringsOpen(after).filter((r) => !had.includes(r));
};

/** How many more trophies open this keyring (0 = owned). */
export const trophiesToKeyring = (id: string, p: Holder): number =>
  keyringsOpen(p).some((r) => r.id === id)
    ? 0
    : Math.max(
        0,
        markFor(
          KEYRINGS.findIndex((r) => r.id === id),
          p,
        ) - p.trophies.total,
      );

/** What really hangs on the bag: owned, known, no doubles, at most six (a saved file may hold anything). */
export function keyringsWorn(on: readonly string[], p: Holder): readonly Keyring[] {
  const owned = keyringsOpen(p);
  return [...new Set(on)]
    .map((id) => owned.find((r) => r.id === id))
    .filter((r): r is Keyring => !!r)
    .slice(0, BALANCE.keyrings.slots);
}

/** Hang an owned keyring on the bag, or take it off again. A full bag, or one not owned yet, changes nothing. */
export function toggleKeyring(
  on: readonly string[],
  id: string,
  p: Holder,
): { on: string[]; did: 'on' | 'off' | 'full' | 'locked' } {
  const worn = keyringsWorn(on, p).map((r) => r.id);
  if (worn.includes(id)) return { on: worn.filter((x) => x !== id), did: 'off' };
  if (!keyringsOpen(p).some((r) => r.id === id)) return { on: worn, did: 'locked' };
  if (worn.length >= BALANCE.keyrings.slots) return { on: worn, did: 'full' };
  return { on: [...worn, id], did: 'on' };
}
