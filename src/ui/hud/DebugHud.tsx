import { useEffect, useRef, useState } from 'react';
import { paceOf } from '../../engine/loop/pace';
import type { RenderWorld } from '../../engine/world';

/** How many pictures back the smoothness is read (about ten seconds at 60 Hz). */
const LOOK_BACK = 600;

/**
 * `?debug=1` HUD: backend, tier, frame time, draw calls (SPEC §7.2), and how evenly the pictures come (D148): a
 * photo of it from a grown-up's computer says what an average cannot.
 */
export function DebugHud({ world, frameMs }: { world: RenderWorld | null; frameMs: () => number }) {
  const [, setTick] = useState(0);
  const gaps = useRef<number[]>([]);
  useEffect(() => {
    let id = 0;
    let last = 0;
    const seen = (now: number) => {
      id = requestAnimationFrame(seen);
      // a hidden tab is not a stutter
      if (last && now - last < 3000) {
        gaps.current.push(now - last);
        if (gaps.current.length > LOOK_BACK) gaps.current.shift();
      }
      last = now;
    };
    id = requestAnimationFrame(seen);
    const show = setInterval(() => setTick((n) => n + 1), 500);
    return () => {
      cancelAnimationFrame(id);
      clearInterval(show);
    };
  }, []);
  if (!world) return null;
  const pace = paceOf(gaps.current);
  return (
    <div
      data-testid="debug-hud"
      data-backend={world.backend}
      data-tier={world.tier}
      data-smooth={pace.smooth}
      className="pointer-events-none fixed top-2 left-2 z-50 rounded-lg bg-black/60 px-3 py-2 font-mono text-sm text-white"
    >
      <div>smooth: {pace.smooth}%</div>
      <div>longest: {pace.longest} ms</div>
      <div>late: {pace.late}</div>
      <div>screen: {pace.hz} Hz</div>
      <div>frame: {frameMs().toFixed(1)} ms</div>
      <div>draws: {world.drawCalls}</div>
      <div>tier: {world.tier}</div>
      <div>backend: {world.backend}</div>
      <div>particles: {world.particles.gpu ? 'gpu' : 'cpu'}</div>
    </div>
  );
}
