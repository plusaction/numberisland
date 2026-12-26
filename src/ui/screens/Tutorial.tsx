/**
 * Wordless tutorial (SPEC §11): a ghost hand shows the solution of the first puzzle twice (~15 s),
 * input stays locked meanwhile, then the child solves that same puzzle. Skippable at any time.
 */

import { useEffect, useRef, useState } from 'react';
import { ko } from '../../i18n/ko';
import type { StageRuntime } from '../../stages/_shared/runtime';
import type { AnyStageModule } from '../../stages/registry';
import { Button } from '../components/Button';
import { Icon } from '../icons/Icon';

export function Tutorial({
  runtime,
  mod,
  ready,
  onDone,
}: {
  runtime: StageRuntime<unknown, unknown>;
  mod: AnyStageModule;
  /** Whether the scene is on screen yet (shaders compiled): the demo waits for it, or the child misses it. */
  ready(): boolean;
  onDone(): void;
}) {
  const [pos, setPos] = useState<{ x: number; y: number; press: boolean } | null>(null);
  // keep the latest callback without restarting the demo when the parent re-renders
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const readyRef = useRef(ready);
  readyRef.current = ready;
  useEffect(() => {
    runtime.locked = true;
    const whole = mod.solution(runtime.state) as { id?: number; from?: number; to?: number }[];
    // a gesture takes two looks a move: the first two moves tell it all
    const plan = mod.dragFrom === undefined && mod.dragTo === undefined ? whole : whole.slice(0, 2);
    // `drag`: the hand comes here still pressing, so a pull or a carry looks like one (v3.2)
    const targets: { id: number; drag: boolean }[] = [];
    const press = (id: number) => targets.push({ id, drag: false });
    const carry = (from: number, to: number) =>
      targets.push({ id: from, drag: false }, { id: to, drag: true });
    for (const a of plan) {
      const own = mod.targetOf?.(a as never);
      if (own === null) continue;
      const id = own ?? a.id;
      if (mod.dragFrom !== undefined && id !== undefined) carry(mod.dragFrom, id);
      else if (mod.dragTo !== undefined && id !== undefined) carry(id, mod.dragTo);
      else if (own !== undefined) press(own);
      else if (a.from !== undefined && a.to !== undefined) carry(a.from, a.to);
      else if (id !== undefined) press(id);
    }
    let i = 0;
    let loops = 0;
    // every timer of the demo dies with it (skipping must not fire a late "done")
    const pending: number[] = [];
    if (!targets.length) {
      doneRef.current();
      return;
    }
    const timer = window.setInterval(() => {
      // still showing the sky while the scene gets ready: hold the demo (no hand, no step counted)
      if (!readyRef.current()) return;
      const at = targets[i % targets.length] as (typeof targets)[number];
      const p = runtime.screenPos(at.id);
      if (p) setPos({ x: (p.x + 1) / 2, y: (1 - p.y) / 2, press: at.drag });
      // a carried thing is let go at the end of its way; anything else is pressed on arrival
      pending.push(window.setTimeout(() => setPos((q) => (q ? { ...q, press: !at.drag } : q)), 700));
      i++;
      if (i % targets.length === 0) loops++;
      if (loops >= 2) {
        window.clearInterval(timer);
        pending.push(window.setTimeout(() => doneRef.current(), 1400));
      }
    }, 1600);
    return () => {
      window.clearInterval(timer);
      for (const id of pending) window.clearTimeout(id);
      runtime.locked = false;
    };
  }, [runtime, mod]);
  return (
    <div className="tutorial" data-testid="tutorial">
      <p className="toast">{ko.stageHud.watch}</p>
      {pos && (
        <span
          aria-hidden="true"
          className={`ghost-hand ${pos.press ? 'ghost-press' : ''}`}
          style={{ left: `${pos.x * 100}%`, top: `${pos.y * 100}%` }}
        >
          <Icon e="👆" />
        </span>
      )}
      <Button className="tutorial-skip" onClick={onDone} data-testid="skip-tutorial">
        {ko.stageHud.skip}
      </Button>
    </div>
  );
}
