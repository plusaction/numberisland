/**
 * 🌳 숫자 나무 (V3 3.3, SPEC §12.2): one branch per skill. A right answer makes it grow — leaf, blossom, fruit —
 * and it never goes back (P2). Below it, this week beside last week: the child compared with themself only, and
 * put into words only when it is more.
 */

import { useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import type { GameStore } from '../../application/stores/game';
import type { SkillId } from '../../domain/edu/types';
import { growthSkills, growthStage, toNextStage, weekCompare } from '../../domain/growth';
import { dayKey } from '../../domain/meta';
import { fmt, ko } from '../../i18n/ko';
import { audio } from '../../infra/audio/audio';
import { Button } from '../components/Button';
import { SpeakButton } from '../components/SpeakButton';
import { useSheetKeys } from '../components/useSheetKeys';
import { Icon } from '../icons/Icon';
import { GrowthIcon } from './GrowthIcon';

/** Rows of up to three branches, the short row on top, so the crown is round. */
function rowsOf(skills: readonly SkillId[]): SkillId[][] {
  const first = skills.length % 3 || 3;
  const rows = [skills.slice(0, first)];
  for (let i = first; i < skills.length; i += 3) rows.push(skills.slice(i, i + 3));
  return rows;
}

export function TreeSheet({ store, onClose }: { store: GameStore; onClose(): void }) {
  const profile = useStore(store, (s) => s.profile);
  const sheet = useRef<HTMLElement | null>(null);
  const closeKey = useRef<HTMLButtonElement | null>(null);
  const [picked, setPicked] = useState<SkillId | null>(null);
  useEffect(() => {
    closeKey.current?.focus({ preventScroll: true });
  }, []);
  useSheetKeys(sheet, onClose);
  if (!profile) return null;
  const t = ko.tree;
  const skills = growthSkills(profile.settings.term, profile.grown);
  const week = weekCompare(
    profile.rightDays,
    dayKey(new Date().toISOString(), new Date().getTimezoneOffset()),
  );
  const top = Math.max(1, week.now, week.last);
  const weekLine =
    week.more > 0 ? fmt(t.more, { n: week.more }) : week.now > 0 ? fmt(t.now, { n: week.now }) : t.start;
  /** "받아올림" / "12번 맞혔어요" / "18번 더 맞히면 열매" */
  const about = (s: SkillId): string[] => {
    const n = profile.grown[s];
    const left = toNextStage(n);
    const next = left === null ? t.full : fmt(t.left, { n: left, what: t.stages[growthStage(n) + 1] ?? '' });
    return [ko.skills[s], ...(n > 0 ? [fmt(t.right, { n })] : []), next];
  };
  const said = picked ? about(picked) : [t.hint];
  const rows = rowsOf(skills);
  return (
    <div
      className="sheet-back"
      role="presentation"
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <section
        ref={sheet}
        className="sheet dex-sheet tree-sheet card"
        role="dialog"
        aria-modal="true"
        aria-label={t.title}
        data-testid="tree"
      >
        <header className="dex-head">
          <h2 className="stage-name">
            <Icon e="🌳" /> {t.title}
          </h2>
        </header>
        <div className="tree-body">
          <div className="tree-view" data-rows={rows.length}>
            <TreeArt rows={rows.length} />
            <div className="tree-crown">
              {rows.map((row) => (
                <div key={row[0]} className="tree-row">
                  {row.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className="tree-spot"
                      data-testid="tree-spot"
                      data-skill={s}
                      data-stage={growthStage(profile.grown[s])}
                      aria-pressed={picked === s}
                      onClick={() => {
                        audio.play(profile.grown[s] > 0 ? 'star' : 'ui.tap');
                        setPicked(s);
                      }}
                    >
                      <GrowthIcon stage={growthStage(profile.grown[s])} />
                      <span className="tree-name">{ko.skills[s]}</span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
          <div className="tree-side">
            <p className="tree-say" role="status" data-testid="tree-say">
              {said.map((line) => (
                <span key={line}>{line}</span>
              ))}
            </p>
            <div className="tree-week" data-testid="tree-week" data-now={week.now} data-last={week.last}>
              {(
                [
                  ['last', t.lastWeek, week.last],
                  ['now', t.thisWeek, week.now],
                ] as const
              ).map(([k, name, n]) =>
                k === 'last' && n === 0 ? null : (
                  <p key={k} className={`week-line week-${k}`}>
                    <span>{name}</span>
                    <span className="week-bar" aria-hidden="true">
                      <span style={{ width: `${(n / top) * 100}%` }} />
                    </span>
                    <b>{n}</b>
                  </p>
                ),
              )}
              <p className="week-say" data-testid="week-say">
                {weekLine}
              </p>
            </div>
            <SpeakButton text={`${said.join('. ')}. ${weekLine}`} className="mx-auto mt-2 tree-speak" />
          </div>
        </div>
        <div className="sheet-foot">
          <Button tone="primary" ref={closeKey} onClick={onClose} data-testid="tree-close">
            {t.close}
          </Button>
        </div>
      </section>
    </div>
  );
}

/** The tree behind the branches: a puffy crown that grows with the rows, and a trunk on a tuft of grass. */
function TreeArt({ rows }: { rows: number }) {
  const h = rows * 96 + 16;
  const line = { stroke: '#1b3550', strokeWidth: 4, strokeLinejoin: 'round' as const };
  const puffs = Array.from({ length: rows }, (_, i) => 26 + i * 96 + 38);
  const crown = (dx: number) => (
    <>
      <ellipse cx="170" cy={h * 0.5} rx={128 + dx} ry={h * 0.5 - 6 + dx} />
      {puffs.map((y, i) => {
        // the top puffs sit further in, so the crown is round
        const inset = i === 0 && rows > 1 ? 52 : 0;
        return [68 + inset, 272 - inset].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r={58 + dx} />);
      })}
    </>
  );
  return (
    <svg viewBox={`-6 -8 352 ${h + 78}`} aria-hidden="true">
      <ellipse cx="170" cy={h + 60} rx="118" ry="13" fill="#a7db7c" />
      <path
        d={`M142 ${h - 34}Q150 ${h + 30} 122 ${h + 60}H218Q190 ${h + 30} 198 ${h - 34}z`}
        fill="#a5714a"
        {...line}
      />
      <g fill="#1b3550">{crown(4)}</g>
      <g fill="#74c776">{crown(0)}</g>
      <g fill="#8ad98a" opacity="0.8">
        <ellipse cx="140" cy={h * 0.36} rx="92" ry={h * 0.26} />
      </g>
    </svg>
  );
}
