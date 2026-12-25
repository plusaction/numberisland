/** The egg a stage's next guest waits in (V3 3.4): the cracks grow with every finished round (shape, not colour: P9). */
const LINE = { stroke: '#1b3550', strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

export function EggIcon({ cracks }: { cracks: 0 | 1 | 2 | 3 }) {
  return (
    <svg className="egg-icon" viewBox="0 0 60 60" aria-hidden="true">
      <path d="M30 5C42 5 51 23 51 36C51 49 42 56 30 56S9 49 9 36C9 23 18 5 30 5z" fill="#fff3d6" />
      <circle cx="20" cy="42" r="5.5" fill="#6fd0e3" />
      <circle cx="40" cy="46" r="4" fill="#ff8fab" />
      <circle cx="40" cy="22" r="4.5" fill="#ffd166" />
      <path d="M18 27Q20 17 26 13" fill="none" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" />
      {cracks > 0 && <path d="M10 33L17 28L23 34L29 27" fill="none" {...LINE} strokeWidth={2.6} />}
      {cracks > 1 && <path d="M29 27L35 34L41 28L50 33" fill="none" {...LINE} strokeWidth={2.6} />}
      {cracks > 2 && (
        <path d="M23 34L25 42M35 34L33 40M29 27L30 19" fill="none" {...LINE} strokeWidth={2.6} />
      )}
      <path
        d="M30 5C42 5 51 23 51 36C51 49 42 56 30 56S9 49 9 36C9 23 18 5 30 5z"
        fill="none"
        {...LINE}
        strokeWidth={3}
      />
    </svg>
  );
}
