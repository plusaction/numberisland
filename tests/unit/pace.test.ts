import { describe, expect, it } from 'vitest';
import { createFixedLoop, STEP, snapToSteps } from '../../src/engine/loop/fixed-loop';
import { paceOf } from '../../src/engine/loop/pace';
import { createGovernor, readTierMemory } from '../../src/engine/quality/quality';
import { standAt, stepWalk } from '../../src/scenes/island/walk';

/** Gaps between pictures (seconds) as real screens give them. */
const wobble = (i: number) => Math.sin(i * 12.9898) * 0.0012;
const SCREENS: Record<string, (i: number) => number> = {
  '60 Hz': () => 1 / 60,
  '60 Hz, a hair early and late': (i) => 1 / 60 + wobble(i),
  '59.94 Hz': () => 1 / 59.94,
  '75 Hz': () => 1 / 75,
  '120 Hz': () => 1 / 120,
  '144 Hz': (i) => 1 / 144 + wobble(i) / 4,
  '60 Hz with a missed picture now and then': (i) => (i % 17 === 0 ? 2 / 60 : 1 / 60),
};

describe('[E] even movement on every screen (D148)', () => {
  const ground = { obstacles: [], edge: 1000, body: 0.36 };

  for (const [name, gap] of Object.entries(SCREENS))
    it(`the walker moves by the time that passed, in every picture: ${name}`, () => {
      const s = standAt(0, 0, 0);
      const loop = createFixedLoop(
        { update: (dt) => void stepWalk(s, ground, { x: 1, z: 0 }, dt), render: () => {}, free: () => true },
        undefined,
      );
      for (let i = 0; i < 120; i++) loop.advance(gap(i)); // up to full speed
      for (let i = 0; i < 300; i++) {
        const x = s.x;
        loop.advance(gap(i));
        expect((s.x - x) / gap(i)).toBeCloseTo(3.3, 1);
      }
    });

  it('a game still advances in exact steps, one per picture on a 60 Hz screen that jitters', () => {
    const steps: number[] = [];
    let n = 0;
    const loop = createFixedLoop(
      {
        update: (dt) => {
          expect(dt).toBe(STEP);
          n++;
        },
        render: () => {},
      },
      undefined,
    );
    for (let i = 0; i < 600; i++) {
      n = 0;
      loop.advance(1 / 60 + wobble(i));
      steps.push(n);
    }
    expect(new Set(steps)).toEqual(new Set([1]));
  });

  it('snaps only what is as good as on the beat', () => {
    expect(snapToSteps(0.0171)).toBe(STEP);
    expect(snapToSteps(0.0329)).toBe(2 * STEP);
    expect(snapToSteps(1 / 75)).toBe(1 / 75);
    expect(snapToSteps(1 / 144)).toBe(1 / 144);
  });

  it('a slow picture of the island is walked through in short steps, and a pause is capped', () => {
    const dts: number[] = [];
    const loop = createFixedLoop(
      { update: (dt) => void dts.push(dt), render: () => {}, free: () => true },
      undefined,
    );
    loop.advance(0.1);
    expect(dts.length).toBe(3);
    expect(Math.max(...dts)).toBeLessThanOrEqual(1 / 30 + 1e-9);
    dts.length = 0;
    loop.advance(9);
    expect(dts.reduce((a, b) => a + b, 0)).toBeCloseTo(0.25, 6);
  });
});

describe('[E] quality follows late pictures, at a quiet moment, and is remembered (D148)', () => {
  /** One picture in eight comes two beats late: the average looks fine, the eye sees it stutter. */
  const stutter = (i: number) => (i % 8 === 0 ? 50 : 16.7);

  it('draws softer first (no shader is made again), then goes down once, for a stutter the average does not show', () => {
    const g = createGovernor('webgpu', 'high');
    const seen: string[] = [];
    for (let i = 0; g.sharp === 1 && i < 900; i++) expect(g.sample(stutter(i))).toBeNull();
    expect(g.sharp).toBeLessThan(1);
    expect(g.tier).toBe('high');
    for (let i = 0; i < 1200; i++) {
      const t = g.sample(stutter(i));
      if (t) seen.push(t);
    }
    expect(seen).toEqual(['balanced']);
    expect(g.sharp).toBe(1); // the lower tier starts at its full sharpness
    expect(g.cap).toBe('balanced');
    for (let i = 0; i < 9000; i++) g.sample(5);
    g.settle();
    expect(g.tier).toBe('balanced'); // the tier that stuttered is not tried again
  });

  it('stays there when the softer picture is smooth, and does not climb from it', () => {
    const g = createGovernor('webgpu', 'high');
    for (let i = 0; g.sharp === 1 && i < 900; i++) g.sample(stutter(i));
    for (let i = 0; i < 9000; i++) expect(g.sample(8)).toBeNull();
    expect(g.sharp).toBeLessThan(1);
    // a long even stretch: sharp again when the screen changes, but only once
    expect(g.settle()).toBeNull();
    expect(g.tier).toBe('high');
    expect(g.sharp).toBe(1);
    for (let i = 0; g.sharp === 1 && i < 900; i++) g.sample(stutter(i));
    for (let i = 0; i < 9000; i++) g.sample(8);
    g.settle();
    expect(g.sharp).toBeLessThan(1);
  });

  it('a hiccup now and then changes nothing', () => {
    const g = createGovernor('webgpu', 'high');
    for (let i = 0; i < 6000; i++) expect(g.sample(i % 90 === 0 ? 60 : 16.7)).toBeNull();
  });

  it('while something moves only the sharpness may change, unless it is very slow already', () => {
    const g = createGovernor('webgpu', 'high');
    for (let i = 0; i < 3000; i++) expect(g.sample(stutter(i), false)).toBeNull();
    expect(g.sharp).toBeLessThan(1); // no shader is made for that
    expect(g.tier).toBe('high');
    let quiet: string | null = null;
    for (let i = 0; i < 60 && !quiet; i++) quiet = g.sample(stutter(i), true);
    expect(quiet).toBe('balanced'); // a quiet moment
    const slow = createGovernor('webgpu', 'high');
    let t: string | null = null;
    for (let i = 0; i < 100 && !t; i++) t = slow.sample(60, false);
    expect(t).toBe('balanced');
  });

  it('goes up only between two screens', () => {
    const g = createGovernor('webgpu', 'high');
    for (let i = 0; i < 3000; i++) expect(g.sample(7)).toBeNull();
    expect(g.settle()).toBe('ultra');
    expect(g.settle()).toBeNull();
  });

  it('starts where this device ended last time; stale or broken notes are ignored', () => {
    const now = 1_800_000_000_000;
    const note = { webgpu: { tier: 'balanced', cap: 'balanced', at: now - 86_400_000 } };
    const m = readTierMemory(note, 'webgpu', now);
    expect(m).toEqual({ tier: 'balanced', cap: 'balanced' });
    const g = createGovernor('webgpu', m?.tier, false, false, m?.cap);
    expect(g.tier).toBe('balanced');
    for (let i = 0; i < 3000; i++) g.sample(7);
    expect(g.settle()).toBeNull();
    expect(readTierMemory(note, 'webgl2', now)).toBeNull();
    expect(readTierMemory(note, 'webgpu', now + 20 * 86_400_000)).toBeNull();
    for (const bad of [null, 7, {}, { webgpu: { tier: 'best', cap: 'high', at: now } }, { webgpu: {} }])
      expect(readTierMemory(bad, 'webgpu', now)).toBeNull();
    const high = { webgl2: { tier: 'ultra', cap: 'ultra', at: now } };
    expect(readTierMemory(high, 'webgl2', now)).toEqual({ tier: 'high', cap: 'high' });
  });
});

describe('a game is judged in exact steps and seen in real time (D155)', () => {
  it.each([50, 60, 75, 120, 144])('at %i pictures a second every picture moves on by its own time', (hz) => {
    const shown: number[] = [];
    let steps = 0;
    let now = 0;
    const cb: { now?: (t: number) => void } = {};
    const loop = createFixedLoop(
      {
        update: (dt, _t, s) => {
          expect(dt).toBe(STEP);
          steps++;
          pic += s;
        },
        between: (s) => {
          pic += s;
        },
        render: () => {
          shown.push(pic);
          pic = 0;
        },
      },
      ((f: (t: number) => void) => {
        cb.now = f;
        return 1;
      }) as never,
    );
    let pic = 0;
    loop.start();
    for (let i = 0; i < hz * 2; i++) {
      now += 1000 / hz;
      cb.now?.(now);
    }
    // two seconds of rules, and no picture that stood still or jumped
    expect(Math.abs(steps - 120)).toBeLessThanOrEqual(1);
    for (const s of shown.slice(1)) expect(s).toBeCloseTo(1 / hz, 2);
    loop.dispose();
  });
});

describe('the debug HUD tells an even screen from a stuttering one', () => {
  it('counts late pictures against the screen’s own beat', () => {
    const even = Array.from({ length: 300 }, () => 6.94);
    expect(paceOf(even)).toEqual({ hz: 144, smooth: 100, late: 0, longest: 7 });
    const bad = even.map((g, i) => (i % 10 === 0 ? 30 : g));
    expect(paceOf(bad)).toMatchObject({ hz: 144, smooth: 90, late: 30, longest: 30 });
    expect(paceOf([])).toMatchObject({ smooth: 100 });
  });
});
