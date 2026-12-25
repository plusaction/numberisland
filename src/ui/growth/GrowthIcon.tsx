/** One skill's place on the number tree (V3 3.3): bud, leaf pair, blossom, apple — the same shapes as on the island. */
import type { GrowthStage } from '../../domain/growth';

const LINE = { stroke: '#1b3550', strokeWidth: 3, strokeLinejoin: 'round' as const };

export function GrowthIcon({ stage }: { stage: GrowthStage }) {
  return (
    <svg className="growth-icon" viewBox="0 0 60 60" aria-hidden="true">
      {stage === 0 && (
        <>
          <circle
            cx="30"
            cy="30"
            r="19"
            fill="#ffffff"
            fillOpacity="0.55"
            {...LINE}
            strokeWidth={2.5}
            strokeDasharray="5 5"
          />
          <path d="M30 40Q21 32 30 20Q39 32 30 40z" fill="#8fc46a" {...LINE} strokeWidth={2.5} />
        </>
      )}
      {stage === 1 && (
        <>
          <path d="M30 54Q29 42 31 32" fill="none" stroke="#1b3550" strokeWidth="8" strokeLinecap="round" />
          <path d="M30 54Q29 42 31 32" fill="none" stroke="#6fae3c" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M31 34Q34 9 56 10Q56 33 31 34z" fill="#c9f06a" {...LINE} />
          <path d="M30 38Q24 18 5 21Q8 40 30 38z" fill="#a6dd4b" {...LINE} />
          <path d="M35 29L48 17M25 34L13 26" fill="none" stroke="#6fae3c" strokeWidth="2.5" />
        </>
      )}
      {stage === 2 && (
        <>
          {[0, 72, 144, 216, 288].map((a) => (
            <ellipse
              key={a}
              cx="30"
              cy="16"
              rx="11"
              ry="13"
              fill="#fff6fb"
              {...LINE}
              transform={`rotate(${a} 30 31)`}
            />
          ))}
          <circle cx="30" cy="31" r="8" fill="#ffc93d" {...LINE} />
        </>
      )}
      {stage === 3 && (
        <>
          <path d="M30 18Q30 9 35 5" fill="none" stroke="#1b3550" strokeWidth="5" strokeLinecap="round" />
          <path d="M32 14Q40 2 52 9Q45 20 32 14z" fill="#8fd64a" {...LINE} />
          <path
            d="M30 19Q40 12 49 20Q57 30 49 44Q42 56 30 52Q18 56 11 44Q3 30 11 20Q20 12 30 19z"
            fill="#f0433f"
            {...LINE}
          />
          <path d="M15 27Q17 22 22 22" fill="none" stroke="#ffd3cc" strokeWidth="4.5" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}
