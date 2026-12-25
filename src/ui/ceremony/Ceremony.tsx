/**
 * The four big moments (V3 4.1, SPEC §12.2): the first success of a skill, a new course, a record, the friend
 * growing up. Each has its own picture and sound, lasts under three seconds and is skipped by any key, a click or
 * the button. Nothing flashes (S2): the backdrop fades in once, and only shapes move. Reduced motion: a still picture.
 */
import { type CSSProperties, type ReactNode, useEffect, useRef } from 'react';
import type { Ceremony as Moment } from '../../domain/progression/ceremony';
import { ko } from '../../i18n/ko';
import { audio } from '../../infra/audio/audio';
import type { SfxId } from '../../infra/audio/sfx';
import { achievementText } from '../achievementText';
import { Button } from '../components/Button';

/** How long it stays by itself, and how long the first press is ignored (the round's last key is still down). */
const STAY_MS = 2800;
const DEAF_MS = 400;

const SOUND: Record<Moment['kind'], [SfxId, number][]> = {
  first: [
    ['pop', 0.1],
    ['star', 0.5],
    ['tada', 0.8],
  ],
  course: [
    ['slide', 0.2],
    ['levelup', 0.8],
  ],
  record: [
    ['whoosh', 0.1],
    ['bell', 0.9],
    ['tada', 1.1],
  ],
  evolve: [
    ['slime.squish', 0.2],
    ['slime.squish', 0.8],
    ['levelup', 1.3],
  ],
};

export function Ceremony({ moment, still, onDone }: { moment: Moment; still: boolean; onDone(): void }) {
  const box = useRef<HTMLDivElement | null>(null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const born = performance.now();
    const before = document.activeElement;
    let over = false;
    const end = () => {
      if (over) return;
      over = true;
      done.current();
    };
    const timer = window.setTimeout(end, STAY_MS);
    for (const [id, delay] of SOUND[moment.kind]) audio.play(id, { delay: still ? 0 : delay });
    // every key belongs to the ceremony while it is up. It ends on the way UP: a key still held down would press
    // the button that comes next
    const downs = new Set<string>();
    const key = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (performance.now() - born < DEAF_MS) return;
      if (e.type === 'keydown' && !e.repeat) downs.add(e.code);
      else if (e.type === 'keyup' && downs.has(e.code)) end();
    };
    const click = (e: Event) => {
      e.stopPropagation();
      if (performance.now() - born >= DEAF_MS) end();
    };
    const el = box.current;
    el?.focus({ preventScroll: true });
    el?.addEventListener('click', click);
    window.addEventListener('keydown', key, true);
    window.addEventListener('keyup', key, true);
    return () => {
      window.clearTimeout(timer);
      el?.removeEventListener('click', click);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('keyup', key, true);
      if (before instanceof HTMLElement && before !== document.body && before.isConnected)
        before.focus({ preventScroll: true });
    };
  }, [moment, still]);
  const about =
    moment.kind === 'first'
      ? ko.skills[moment.skill]
      : moment.kind === 'record'
        ? achievementText(moment.achievement)
        : moment.kind === 'evolve'
          ? ko.friend.stages[moment.stage]
          : null;
  return (
    <div
      ref={box}
      className={`ceremony ceremony-${moment.kind}`}
      data-still={still || undefined}
      data-testid="ceremony"
      data-kind={moment.kind}
      role="dialog"
      aria-modal="true"
      aria-label={about ? `${ko.ceremony[moment.kind]} ${about}` : ko.ceremony[moment.kind]}
      tabIndex={-1}
    >
      <Sparks />
      <svg className="ceremony-art" viewBox="0 0 320 220" aria-hidden="true">
        {ART[moment.kind](moment)}
      </svg>
      <p className="ceremony-title">{ko.ceremony[moment.kind]}</p>
      {about && <p className="ceremony-about">{about}</p>}
      <Button data-testid="ceremony-skip">{ko.ceremony.skip}</Button>
    </div>
  );
}

/** Paper stars drifting outward behind the picture. */
function Sparks() {
  return (
    <div className="ceremony-sparks" aria-hidden="true">
      {Array.from({ length: 14 }, (_, i) => i).map((i) => {
        const a = (i / 14) * Math.PI * 2;
        const far = 34 + (i % 3) * 7;
        return (
          <i
            key={i}
            style={
              {
                '--x': `${(Math.cos(a) * far).toFixed(1)}vmin`,
                '--y': `${(Math.sin(a) * far * 0.8).toFixed(1)}vmin`,
                '--c': ['#ffd23f', '#ff7fa8', '#4fc3ff', '#7ee08a'][i % 4],
                animationDelay: `${0.5 + (i % 5) * 0.09}s`,
              } as CSSProperties
            }
          />
        );
      })}
    </div>
  );
}

const INK = '#1b3550';
const LINE = { stroke: INK, strokeWidth: 5, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

function starPath(cx: number, cy: number, r: number) {
  const p = Array.from({ length: 10 }, (_, k) => {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const d = k % 2 ? r * 0.52 : r;
    return `${(cx + Math.cos(a) * d).toFixed(1)} ${(cy + Math.sin(a) * d).toFixed(1)}`;
  });
  return `M${p.join('L')}z`;
}

function Face({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="-15" cy="0" rx="5.5" ry="7.5" fill={INK} />
      <ellipse cx="15" cy="0" rx="5.5" ry="7.5" fill={INK} />
      <circle cx="-13" cy="-3" r="2.2" fill="#fff" />
      <circle cx="17" cy="-3" r="2.2" fill="#fff" />
      <path d="M-9 11Q0 21 9 11" fill="none" {...LINE} strokeWidth={4} />
      <ellipse cx="-26" cy="9" rx="6" ry="4" fill="#ff9fb8" />
      <ellipse cx="26" cy="9" rx="6" ry="4" fill="#ff9fb8" />
    </g>
  );
}

const ART: Record<Moment['kind'], (m: Moment) => ReactNode> = {
  // a star jumps out of an opened present
  first: () => (
    <>
      <g className="c-star">
        <path d={starPath(160, 92, 74)} fill="#ffd23f" {...LINE} />
        <path d={starPath(160, 90, 58)} fill="#ffe58a" />
        <Face x={160} y={90} />
      </g>
      <path d="M92 160H228V204Q228 212 220 212H100Q92 212 92 204z" fill="#ff7fa8" {...LINE} />
      <path d="M146 160H174V212H146z" fill="#fff3bf" {...LINE} />
      <path d="M84 142H236V164H84z" fill="#ff9cbd" {...LINE} className="c-lid" />
    </>
  ),
  // the gate swings open and the road runs to the sun
  course: () => (
    <>
      <path d="M78 206V92Q78 22 160 22T242 92V206z" fill="#a9e2ff" {...LINE} />
      <circle className="c-sun" cx="160" cy="112" r="30" fill="#ffd23f" {...LINE} />
      <path d="M80 206V150Q120 118 160 142T240 146V206z" fill="#8fdc6a" {...LINE} />
      <path d="M128 206Q150 176 150 146H166Q172 176 196 206z" fill="#fff3bf" {...LINE} strokeWidth={4} />
      <g className="c-door c-door-l">
        <path d="M78 206V92Q78 22 160 22V206z" fill="#c58b57" {...LINE} />
        <path d="M100 74V206M130 40V206" {...LINE} strokeWidth={3} />
        <circle cx="146" cy="126" r="7" fill="#ffd23f" {...LINE} strokeWidth={4} />
      </g>
      <g className="c-door c-door-r">
        <path d="M242 206V92Q242 22 160 22V206z" fill="#c58b57" {...LINE} />
        <path d="M220 74V206M190 40V206" {...LINE} strokeWidth={3} />
        <circle cx="174" cy="126" r="7" fill="#ffd23f" {...LINE} strokeWidth={4} />
      </g>
      <path d="M66 208V92Q66 10 160 10T254 92V208" fill="none" stroke={INK} strokeWidth="19" />
      <path d="M66 206V92Q66 10 160 10T254 92V206" fill="none" stroke="#ffffff" strokeWidth="10" />
    </>
  ),
  // the flag goes up on the mountain top
  record: () => (
    <>
      <path d="M20 212L92 118L128 160L176 78L300 212z" fill="#7fb7e8" {...LINE} />
      <path d="M176 78L150 122L166 134L180 120L196 136L214 120z" fill="#ffffff" {...LINE} strokeWidth={4} />
      <path d="M92 118L76 139L92 148L107 136z" fill="#ffffff" {...LINE} strokeWidth={4} />
      <path d="M176 82V8" {...LINE} strokeWidth={7} />
      <g className="c-flag">
        <path d="M179 12Q204 2 224 14T262 12V56Q244 66 224 56T179 58z" fill="#ff6b6b" {...LINE} />
        <path d={starPath(219, 35, 17)} fill="#ffd23f" />
      </g>
    </>
  ),
  // the friend squashes, stretches and is one size bigger
  evolve: (m) => {
    const big = m.kind === 'evolve' && m.stage === 2 ? 1.12 : 0.9;
    return (
      <>
        <ellipse cx="160" cy="206" rx="92" ry="10" fill={INK} opacity="0.18" />
        <g transform={`translate(160 204) scale(${big})`}>
          <g className="c-friend">
            <path d="M-42 -128L-34 -172L-14 -138zM42 -128L34 -172L14 -138z" fill="#ffd23f" {...LINE} />
            <ellipse cx="-34" cy="-8" rx="24" ry="12" fill="#7d5fd6" {...LINE} />
            <ellipse cx="34" cy="-8" rx="24" ry="12" fill="#7d5fd6" {...LINE} />
            <path
              d="M0 -144C54 -144 82 -108 82 -68S50 -10 0 -10S-82 -28 -82 -68S-54 -144 0 -144z"
              fill="#a78bf5"
              {...LINE}
            />
            <ellipse
              cx="-34"
              cy="-112"
              rx="18"
              ry="9"
              fill="#fff"
              opacity="0.5"
              transform="rotate(-28 -34 -112)"
            />
            <Face x={0} y={-78} s={1.5} />
          </g>
        </g>
      </>
    );
  },
};
