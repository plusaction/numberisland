import type { DexEntry } from '../../domain/dex/dex';
import { ko } from '../../i18n/ko';

/** A guest's name from ko.ts (three per stage, in shelf order). */
export const dexName = (e: DexEntry): string => ko.dex.names[e.stage][e.k] ?? ko.dex.title;
