/**
 * The egg hatches on the result card (V3 3.4, SPEC §12.2): it rocks, cracks a little more twice, then the new
 * friend is there. About two seconds, no flashing; tapping the egg opens it at once, and with reduced motion the
 * friend is simply there. What hatches was fixed by the finished rounds all along (no draw).
 */
import { useEffect, useState } from 'react';
import type { DexEntry } from '../../domain/dex/dex';
import { fmt, ko } from '../../i18n/ko';
import { audio } from '../../infra/audio/audio';
import { DexPortrait } from './DexPortrait';
import { EggIcon } from './EggIcon';
import { dexName } from './names';

/** Seconds after the egg shows: second crack, last crack, open. */
const BEATS = [0.7, 1.4, 2.2] as const;

export function EggHatch({ entry, delay, still }: { entry: DexEntry; delay: number; still: boolean }) {
  // 0–2: the egg with one more crack each; 3: open
  const [beat, setBeat] = useState(still ? 3 : 0);
  const open = beat >= 3;
  useEffect(() => {
    if (beat >= 3) {
      audio.play('star', { pitch: 1.3 });
      return;
    }
    const wait = (BEATS[beat] ?? 0) - (beat > 0 ? (BEATS[beat - 1] ?? 0) : -delay);
    const t = window.setTimeout(() => {
      if (beat < 2) audio.play('pop', { pitch: 1.1 + beat * 0.2 });
      setBeat((b) => Math.min(3, b + 1));
    }, wait * 1000);
    return () => window.clearTimeout(t);
  }, [beat, delay]);
  return (
    <div className="egg-hatch" role="status" data-testid="new-dex" data-open={open || undefined}>
      {open ? (
        <p className={`prize prize-mint ${still ? '' : 'egg-pop'}`}>
          <span className="prize-icon">
            <DexPortrait entry={entry} open size={64} />
          </span>
          {fmt(ko.dex.newFriend, { name: dexName(entry) })}
        </p>
      ) : (
        <button type="button" className="prize prize-mint egg-shake" onClick={() => setBeat(3)}>
          <span className="prize-icon">
            <EggIcon cracks={(beat + 1) as 1 | 2 | 3} />
          </span>
          {ko.dex.hatching}
        </button>
      )}
    </div>
  );
}
