/** Quality tiers that adjust themselves to how fast and how evenly the pictures come (SPEC §7.2, D148). */
import type { Backend } from '../../infra/render/renderer';

export type Tier = 'ultra' | 'high' | 'balanced' | 'low';
export const TIERS: readonly Tier[] = ['low', 'balanced', 'high', 'ultra'];

export interface TierConfig {
  dprCap: number;
  post: 'none' | 'min' | 'partial' | 'full';
  gpuParticles: boolean;
  maxParticles: number;
  shadows: 'soft' | 'basic' | 'off';
  shadowMapSize: number;
  /** Decorative rigid-body bursts (coins, candy, drops). */
  physics: boolean;
}

export const TIER_CONFIG: Record<Tier, TierConfig> = {
  ultra: {
    dprCap: 1.75,
    post: 'full',
    gpuParticles: true,
    maxParticles: 50_000,
    shadows: 'soft',
    // the child's friend is seen from close by now (v4.0): shadows with a clean edge
    shadowMapSize: 4096,
    physics: true,
  },
  high: {
    dprCap: 1.5,
    post: 'partial',
    gpuParticles: true,
    maxParticles: 20_000,
    shadows: 'soft',
    shadowMapSize: 2048,
    physics: true,
  },
  balanced: {
    dprCap: 1.25,
    post: 'min',
    gpuParticles: false,
    maxParticles: 2_000,
    shadows: 'basic',
    shadowMapSize: 1024,
    physics: true,
  },
  low: {
    dprCap: 1,
    post: 'none',
    gpuParticles: false,
    maxParticles: 600,
    shadows: 'basic',
    shadowMapSize: 512,
    physics: false,
  },
};

/** Phones/tablets (coarse pointer): lower pixel ratio cap and start one tier lower (thermals, battery). */
export const isMobile = (): boolean => globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;
export const MOBILE_DPR_CAP = 1.25;

export function initialTier(backend: Backend, mobile = false): Tier {
  if (mobile) return 'balanced';
  return backend === 'webgpu' ? 'high' : 'balanced';
}

/**
 * Highest tier a backend may reach. WebGL2 can run contact shadows (high, CPU particles) when the governor
 * measures headroom; screen-space reflections + compute particles (ultra) are WebGPU only.
 */
export function maxTier(backend: Backend): Tier {
  return backend === 'webgpu' ? 'ultra' : 'high';
}

/** What a device was found to manage (kept in IndexedDB per backend, D148). */
export interface TierMemory {
  tier: Tier;
  /** The highest tier worth trying: the one above it was too slow here. */
  cap: Tier;
}

export interface QualityGovernor {
  tier: Tier;
  locked: boolean;
  /** The highest tier it may still climb to. */
  readonly cap: Tier;
  /**
   * How sharp this tier is drawn (share of its pixel ratio). The first answer to a slow device is a slightly softer
   * picture (v4.1, D155): that makes no shader again, a lower tier makes all of them.
   */
  readonly sharp: number;
  /**
   * Feed the time of one picture; returns the new tier if it changed. While the child is watching something move
   * (`calm` false) a change waits, unless the pictures are so slow already that it cannot make them worse.
   */
  sample(frameMs: number, calm?: boolean): Tier | null;
  /** The screen changes: the moment for a change that is due (the only one for a step up). */
  settle(): Tier | null;
  /** Do not count the next so many ms: a scene that has just appeared is not how the device runs. */
  rest(ms: number): void;
}

/** A picture later than this was missed (a 60 Hz screen skipped one). */
const LATE_MS = 28;
/** This share of late pictures is a stutter one can see, although the average looks fine. */
const LATE_SHARE = 0.1;
/** Under 25 pictures a second: change at once. */
const VERY_SLOW_MS = 40;
/** The softer picture: two thirds of the pixels. */
const SOFT = 0.82;

/**
 * First the picture gets softer, then a tier goes: a step down is due when the average picture took > 24 ms (≈ <42 fps) or one in ten came late, for 2 s; a step up
 * when the average is < 12 ms for 6 s. A change makes every shader again, so it is made while nothing moves, and
 * a step up only between two screens. A locked governor never changes (parent setting, `?tier=`).
 */
export function createGovernor(
  backend: Backend,
  start?: Tier,
  locked = false,
  mobile = false,
  maxed?: Tier,
): QualityGovernor {
  let ema = 16.7;
  let late = 0;
  let slowFor = 0;
  let fastFor = 0;
  /** After a change, and while a new scene settles, nothing is counted. */
  let cooldown = 0;
  let sharp = 1;
  /** How long the softer picture has been even, and whether full sharpness was tried again. */
  let evenFor = 0;
  let retried = false;
  const top = TIERS.indexOf(maxTier(backend));
  /** Tiers that were too slow are out of reach for good (kept over a reload, too). */
  let cap = Math.min(top, maxed ? TIERS.indexOf(maxed) : top);
  const changed = (t: Tier) => {
    gov.tier = t;
    sharp = 1;
    retried = false;
    evenFor = 0;
    ema = 16.7;
    late = 0;
    slowFor = 0;
    fastFor = 0;
    cooldown = 10_000;
    return t;
  };
  const down = (): Tier | null => {
    const idx = TIERS.indexOf(gov.tier);
    if (slowFor <= 2000) return null;
    if (sharp === 1 && ema <= VERY_SLOW_MS) {
      sharp = SOFT;
      evenFor = 0;
      ema = 16.7;
      late = 0;
      slowFor = 0;
      cooldown = 1500;
      return null;
    }
    if (idx <= 0) return null;
    cap = Math.min(cap, idx - 1);
    return changed(TIERS[idx - 1] as Tier);
  };
  const gov: QualityGovernor = {
    tier: start ?? initialTier(backend, mobile),
    locked,
    get cap() {
      return TIERS[cap] as Tier;
    },
    get sharp() {
      return sharp;
    },
    sample(frameMs, calm = true) {
      if (gov.locked) return null;
      if (cooldown > 0) {
        cooldown -= frameMs;
        return null;
      }
      ema = ema * 0.9 + frameMs * 0.1;
      late = late * 0.995 + (frameMs > LATE_MS ? 0.005 : 0);
      if (ema > 24 || late > LATE_SHARE) {
        slowFor += frameMs;
        fastFor = 0;
      } else {
        slowFor = 0;
        fastFor = ema < 12 ? fastFor + frameMs : 0;
      }
      evenFor = ema < 18 && late < 0.02 ? evenFor + frameMs : 0;
      // softer makes no shader, so it need not wait for a quiet moment; a lower tier does
      return calm || sharp === 1 || ema > VERY_SLOW_MS ? down() : null;
    },
    settle() {
      if (gov.locked || cooldown > 0) return null;
      const idx = TIERS.indexOf(gov.tier);
      const lower = down();
      if (lower) return lower;
      // a slow minute that is over (another program was busy): sharp again, once
      if (sharp < 1 && !retried && evenFor > 20_000) {
        sharp = 1;
        retried = true;
        cooldown = 1500;
        return null;
      }
      return fastFor > 6000 && idx < cap && sharp === 1 ? changed(TIERS[idx + 1] as Tier) : null;
    },
    rest(ms) {
      cooldown = Math.max(cooldown, ms);
    },
  };
  return gov;
}

/** What was kept about this device, checked (null: nothing usable, or older than two weeks: try afresh). */
export function readTierMemory(raw: unknown, backend: Backend, now = Date.now()): TierMemory | null {
  const m = (raw as Record<string, { tier?: unknown; cap?: unknown; at?: unknown }> | undefined)?.[backend];
  const known = (t: unknown): t is Tier => (TIERS as readonly unknown[]).includes(t);
  if (!m || !known(m.tier) || !known(m.cap) || typeof m.at !== 'number') return null;
  if (now - m.at > 14 * 86_400_000 || m.at > now + 86_400_000) return null;
  const max = TIERS.indexOf(maxTier(backend));
  const clamp = (t: Tier) => TIERS[Math.min(max, TIERS.indexOf(t))] as Tier;
  return { tier: clamp(m.tier), cap: clamp(m.cap) };
}

/** `?tier=` from the URL, validated (unknown values are ignored). */
export function tierFromUrl(search: string = globalThis.location?.search ?? ''): Tier | undefined {
  const t = new URLSearchParams(search).get('tier');
  return t && (TIERS as readonly string[]).includes(t) ? (t as Tier) : undefined;
}
