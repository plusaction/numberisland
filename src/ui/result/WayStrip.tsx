/**
 * "이렇게도 풀 수 있어!" (v4.0): one sum of the round done another way, as jumps along a number line. It stands
 * on the result card; there is nothing to press, going on is skipping it.
 */
import type { AnotherWay } from '../../domain/edu/another-way';
import { ko } from '../../i18n/ko';
import './way.css';

/** Tens are blue and ones green, as everywhere in the game. */
const placeOf = (j: number) => (j % 10 ? 1 : j % 100 ? 10 : 100);

const minus = (n: number) => (n < 0 ? '−' : '+');
const W = 300;
const H = 92;
const LINE = 62;

/** The sum as it was asked: "13 − 8". */
const asked = (w: AnotherWay) =>
  w.operands.map((n, i) => (i === 0 ? `${n}` : ` ${w.ops[i - 1] === '+' ? '+' : '−'} ${n}`)).join('');

/** What the jumps say: "8 + 2 + 3 = 13", or for counting up "8 + 2 + 3 = 13" with the jumps as the answer. */
const jumped = (w: AnotherWay) => `${w.start}${w.jumps.map((j) => ` ${minus(j)} ${Math.abs(j)}`).join('')}`;

export function WayStrip({ way }: { way: AnotherWay }) {
  const stops = way.jumps.reduce<number[]>((at, j) => [...at, (at[at.length - 1] ?? 0) + j], [way.start]);
  const lo = Math.min(...stops);
  const hi = Math.max(...stops);
  // near stops keep a little room between their numbers (…45 and 46 on a line from 27)
  const order = [...new Set(stops)].sort((x, y) => x - y);
  const gap = 40;
  const free = W - 48 - gap * (order.length - 1);
  const x = (v: number) => {
    const i = order.indexOf(v);
    return 24 + i * gap + (free * (v - lo)) / Math.max(1, hi - lo);
  };
  const up = way.kind === 'countUp';
  const end = stops[stops.length - 1] ?? 0;
  return (
    <figure className="way" data-testid="another-way" data-kind={way.kind}>
      <figcaption>{ko.result.otherWayTitle}</figcaption>
      <p className="way-sum">
        {asked(way)} = <b>{way.answer}</b>
        {up && way.jumps.length > 1 && (
          <small>
            {way.jumps.join(' + ')} = {way.answer}
          </small>
        )}
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${jumped(way)} = ${end}`}>
        <line x1={8} y1={LINE} x2={W - 8} y2={LINE} className="way-line" />
        {way.jumps.map((j, i) => {
          const a = x(stops[i] ?? 0);
          const b = x(stops[i + 1] ?? 0);
          const mid = (a + b) / 2;
          // a short step back after a long jump arcs lower, so the two do not cross their numbers
          const back = Math.abs(b - a) < 70 && way.kind === 'round';
          // a short jump on arcs lower too, its number above it: inside it stood on the arrow
          const small = !back && Math.abs(b - a) < 64;
          const top = back ? 38 : small ? 33 : 14;
          const s = Math.sign(b - a) * 5;
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: the jumps never change order
            <g key={i} className="way-jump" data-place={placeOf(j)}>
              <path d={`M ${a} ${LINE - 4} Q ${mid} ${2 * top - LINE} ${b} ${LINE - 6}`} />
              <path d={`M ${b - s - 3} ${LINE - 15} L ${b} ${LINE - 6} L ${b - s * 2.4} ${LINE - 8}`} />
              <text x={back ? Math.max(a, b) + 16 : mid} y={back ? 34 : small ? 24 : top + 22}>
                {minus(j)}
                {Math.abs(j)}
              </text>
            </g>
          );
        })}
        {order.map((v) => (
          <g key={v} className={v === (up ? -1 : way.answer) ? 'way-stop way-end' : 'way-stop'}>
            <circle cx={x(v)} cy={LINE} r={5} />
            <text x={x(v)} y={LINE + 24}>
              {v}
            </text>
          </g>
        ))}
      </svg>
    </figure>
  );
}
