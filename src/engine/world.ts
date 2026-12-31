/**
 * RenderWorld: renderer + scene + camera + lights + post + particles + quality governor.
 * Owns resize, tier switching and renderer recovery after device/context loss (SPEC §6.5, §7.2).
 */

import {
  atan,
  color,
  mix,
  positionWorld,
  positionWorldDirection,
  screenUV,
  smoothstep,
  texture,
  time,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';
import {
  BackSide,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshBasicNodeMaterial,
  type Node,
  type Object3D,
  PerspectiveCamera,
  PMREMGenerator,
  type RenderTarget,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
  type WebGPURenderer,
} from 'three/webgpu';
import { createRng } from '../domain/rng/rng';
import { extraImport } from '../infra/platform/chunk';
import { type Backend, createRenderer, type RendererHandle } from '../infra/render/renderer';
import { createPost, type Post } from './fx/post';
import { revealHidden } from './fx/post-types';
import { setDisposeGate } from './geo/release';
import { refreshDigitAtlas } from './numbers/number-label';
import { PALETTE } from './palette';
import { createParticles, type ParticleSystem } from './particles';
import type { BurstKind, PhysicsFx } from './physics/physics';
import {
  createGovernor,
  isMobile,
  MOBILE_DPR_CAP,
  maxTier,
  type QualityGovernor,
  TIER_CONFIG,
  TIERS,
  type Tier,
  type TierMemory,
} from './quality/quality';
import {
  invalidateSharedMaterials,
  lowVariant,
  waterSkyBottom,
  waterSkyTop,
  waterSunDir,
  waterTime,
} from './tsl/materials';
import { noiseTexture } from './tsl/noise-texture';

export interface WorldOptions {
  canvas: HTMLCanvasElement;
  forceWebGL?: boolean;
  tier?: Tier;
  lockTier?: boolean;
  /** What this device was found to manage last time (D148). */
  remembered?: (b: Backend) => TierMemory | null;
  /** The quality tier changed by itself: worth remembering. */
  onTier?: (b: Backend, found: TierMemory) => void;
  onBackendChange?: (b: Backend) => void;
  onRecovered?: () => void;
  /** Rendering cannot continue at all (both backends failed): show the kid-safe error screen. */
  onFatal?: (err: unknown) => void;
  /** Called when recovery swapped the canvas element (input listeners must re-attach). */
  onCanvasReplaced?: (canvas: HTMLCanvasElement) => void;
}

export interface SkyPreset {
  top: string;
  bottom: string;
}

/** The least light a map mood may have: night maps become a soft dusk, never dark (D69). */
export const MOOD_FLOOR = { sunI: 2.5, hemi: 0.65, skyTop: 0.34, skyBottom: 0.5 } as const;

const liftTmp = new Color();
const liftHsl = { h: 0, s: 0, l: 0 };
/** `hex` with its HSL lightness raised to at least `min` (pure apart from a scratch colour). */
export function liftLightness(hex: string, min: number): string {
  liftTmp.set(hex).getHSL(liftHsl);
  if (liftHsl.l >= min) return hex;
  return `#${liftTmp.setHSL(liftHsl.h, liftHsl.s, min).getHexString()}`;
}

/**
 * The other way (D71): a pastel so pale it reads as white under a bright sun is brought down to at most
 * `max` lightness and given at least `minSat` saturation, so the toys and numbers on it stand out.
 */
export function capLightness(hex: string, max: number, minSat = 0, maxSat = 1): string {
  // measured in sRGB, as the hex is written: in linear space a pale pastel already sits near 0.66 and the cap
  // barely moved it (V3 rainbow pass)
  liftTmp.set(hex).getHSL(liftHsl, SRGBColorSpace);
  if (liftHsl.l <= max && liftHsl.s >= minSat) return hex;
  // a near-white pastel has HSL saturation ~1, so darkening it alone gives a loud colour: keep it soft
  const sat = Math.min(Math.max(liftHsl.s, minSat), Math.max(maxSat, minSat));
  return `#${liftTmp.setHSL(liftHsl.h, sat, Math.min(liftHsl.l, max), SRGBColorSpace).getHexString()}`;
}

/**
 * A look laid over a mood (V3): multipliers on tone-mapping exposure, sun, sky fill, environment light and fog
 * distance. The rainbow island's open-sea stages use it so their pastels keep their colour instead of
 * washing to white under the bright sky.
 */
export interface Grade {
  exposure: number;
  /** Sun strength: a strong sun pushes pastel grounds into the tone curve's white shoulder. */
  sun: number;
  hemi: number;
  env: number;
  fog: number;
  /** How far the horizon colour leans towards the sky top (0: as the mood says), so it is not a white band. */
  sky: number;
}

/** Under the sea (V3 5.1, the coral village and its games): bright sand, a soft fill, the mood's own blue fog. */
export const UNDERWATER_GRADE: Readonly<Grade> = {
  exposure: 1.1,
  sun: 1.02,
  hemi: 1.05,
  env: 0.8,
  fog: 1,
  sky: 0,
};

/**
 * The open-sky look (V3 4.6, D88) for the rainbow island and the cloud city: a little less sun, flat sky fill and
 * mirror light (those lift every shadow towards white; the neutral tone curve of D93 needs far less of a cut), fog pushed out so the sea or cloud stays coloured to the horizon.
 * The sun never drops below the mood floor, so nothing gets dark (D69). The horizon leans towards the sky top.
 */
export const OPEN_SKY_GRADE: Readonly<Grade> = {
  exposure: 1.02,
  sun: 0.86,
  hemi: 0.8,
  env: 0.8,
  fog: 2.2,
  sky: 0.75,
};

/** A stage map's light: sky gradient, and optionally sun colour/strength, sky-light strength and fog range. */
export interface Mood {
  sky: SkyPreset;
  sun?: string;
  sunI?: number;
  hemi?: number;
  fogNear?: number;
  fogFar?: number;
}

export const SKIES = {
  day: { top: '#9fd8ff', bottom: '#fff1d6' },
  sunset: { top: '#ffb8a8', bottom: '#ffe9b8' },
  night: { top: '#4b4f8f', bottom: '#b9a6f2' },
} as const satisfies Record<string, SkyPreset>;

/**
 * Soft drifting clouds over the sky gradient (D93), looked up in the shared noise texture by viewing direction,
 * so they stay in the sky when the camera turns. They take the horizon's colour, so a night sky gets lilac
 * clouds and a sunset peach ones. The azimuth repeats a whole number of times: no seam behind the camera.
 */
function skyWithClouds(sky: Node<'vec3'>, horizon: Node<'color'>): Node<'vec3'> {
  const d = positionWorldDirection;
  const az = atan(d.x, d.z.negate()).div(Math.PI * 2);
  const drift = time.mul(0.0012);
  const at = vec2(az.mul(3).add(drift), d.y.mul(1.9));
  // heaps with a lit top and a shaded belly (v4.1): the same cloud a little higher up tells which side is which
  const heap = (at: Node<'vec2'>) =>
    texture(noiseTexture(), at)
      .b.mul(0.58)
      .add(texture(noiseTexture(), at.mul(vec2(1, 1.3))).g.mul(0.32))
      .add(texture(noiseTexture(), at.mul(vec2(3, 3.2))).g.mul(0.1));
  const n = heap(at);
  const over = heap(at.add(vec2(0.012, 0.045)));
  const band = smoothstep(-0.32, -0.02, d.y).mul(smoothstep(0.8, 0.34, d.y));
  const cloud = smoothstep(0.47, 0.6, n).mul(band).mul(0.92);
  const lit = smoothstep(-0.07, 0.09, n.sub(over));
  const top = vec3(horizon.mul(0.18).add(0.86));
  const belly = vec3(horizon.mul(0.45)).add(sky.mul(0.42)).add(0.06);
  // a warm glow round the sun, so the sky has a side the light comes from
  const glow = d.dot(waterSunDir).max(0);
  const warm = glow.pow(6).mul(0.12).add(glow.pow(60).mul(0.25));
  return mix(sky.add(vec3(1, 0.86, 0.6).mul(warm)), mix(belly, top, lit), cloud);
}

export class RenderWorld {
  handle!: RendererHandle;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(40, 16 / 9, 0.1, 200);
  /** Number of renderer recoveries (debug HUD / tests). */
  recoveries = 0;
  readonly sun = new DirectionalLight('#fff1d8', 3.2);
  /** Ambient fill is mostly image-based now (sky environment map); the hemisphere only lifts shadows. */
  readonly hemi = new HemisphereLight('#dff3ff', '#f2d9b8', 0.45);
  private sky: SkyPreset = SKIES.day;
  private envTarget: RenderTarget | null = null;
  /**
   * Baked environment cubes by sky (V3 6.1): stages and islands switch skies all the time, and every fresh
   * bake built a new scene, cube camera and node graph that three kept alive. A few skies cover them all.
   */
  private readonly envCache = new Map<string, RenderTarget>();
  private envKey = '';
  /** The background gradient reads these, so a sky change is two colour writes, not a new node graph. */
  private readonly bgTop = uniform(new Color());
  private readonly bgBottom = uniform(new Color());
  private bgSet = false;
  /** Last frame's renderer counters (debug HUD, bench, e2e budgets). */
  readonly stats = { drawCalls: 0, triangles: 0, geometries: 0, textures: 0, frameMs: 0 };
  particles!: ParticleSystem;
  governor!: QualityGovernor;
  private post!: Post;
  private resizeObs: ResizeObserver | null = null;
  private recovering = false;
  private particlesLost = false;
  /** Both backends failed; frame() is a no-op. */
  fatal = false;
  private disposed = false;
  drawCalls = 0;
  /** Decorative physics, lazy-loaded (separate chunk) once a tier that allows it is running. */
  physics: PhysicsFx | null = null;
  private physicsLoading: Promise<void> | null = null;
  private ground = { y: 0, radius: 7 };

  private constructor(private opts: WorldOptions) {
    setDisposeGate(this.disposeGate);
    this.scene.add(this.sun, this.sun.target, this.hemi);
    this.sun.position.set(6, 12, 7);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.radius = 4;
    this.sun.shadow.bias = -0.0008;
    const s = this.sun.shadow.camera;
    s.left = -10;
    s.right = 10;
    s.top = 10;
    s.bottom = -10;
    s.near = 1;
    s.far = 40;
    this.scene.fog = new Fog('#fff1d6', 34, 95);
    this.setSky(SKIES.day);
  }

  static async create(opts: WorldOptions): Promise<RenderWorld> {
    const w = new RenderWorld(opts);
    await w.boot(opts.forceWebGL ?? false);
    return w;
  }

  get renderer(): WebGPURenderer {
    return this.handle.renderer;
  }

  get backend(): Backend {
    return this.handle.backend;
  }

  get tier(): Tier {
    return this.governor.tier;
  }

  private async boot(forceWebGL: boolean) {
    this.handle = await createRenderer({
      canvas: this.opts.canvas,
      ...(forceWebGL ? { forceWebGL: true } : {}),
      onLost: (info) => {
        console.warn('[render] lost', info);
        void this.recover(info.backend === 'webgpu');
      },
      onGpuError: (msg) => {
        // validation errors while drawing usually mean a black or broken picture: one move to WebGL2
        console.warn('[render] gpu error', msg);
        if (++this.gpuErrors >= 3 && !this.triedWebGL) {
          this.triedWebGL = true;
          void this.recover(true);
        }
      },
    });
    this.opts.onBackendChange?.(this.handle.backend);
    // Governor is per backend: after a WebGPU → WebGL2 fallback the tier is clamped to what WebGL2 can do.
    const known = this.opts.lockTier ? null : (this.opts.remembered?.(this.handle.backend) ?? null);
    const prev = this.governor?.tier ?? this.opts.tier ?? known?.tier;
    const top = maxTier(this.handle.backend);
    const start = prev && TIERS.indexOf(prev) <= TIERS.indexOf(top) ? prev : top;
    this.governor = createGovernor(
      this.handle.backend,
      prev ? start : undefined,
      this.opts.lockTier ?? false,
      isMobile(),
      known?.cap,
    );
    this.applyTier();
    performance.mark('ni:backend-ready');
    this.dropEnvCache(); // cubes baked by a previous renderer are not valid on this one
    this.bakeEnvironment();
    performance.mark('ni:env-baked');
    // warm the physics chunk in the background so the first celebration already has bodies
    globalThis.setTimeout?.(() => this.loadPhysics(), 1500);
    this.resize();
    if (!this.resizeObs && typeof ResizeObserver !== 'undefined') {
      this.resizeObs = new ResizeObserver(() => this.resize());
      this.resizeObs.observe(this.opts.canvas);
    }
  }

  /** Rebuild after loss: WebGPU loss falls back to WebGL2. Scene graph is kept, so we return to the same screen. */
  private async recover(wasWebGPU: boolean) {
    if (this.recovering || this.disposed) return;
    this.recovering = true;
    try {
      this.post?.dispose();
      this.scene.remove(this.particles.object);
      this.particles.dispose();
      this.particlesLost = true;
      this.handle.dispose();
      // A canvas keeps its first context type forever: WebGPU → WebGL2 needs a fresh canvas element.
      const old = this.opts.canvas;
      const fresh = old.cloneNode(false) as HTMLCanvasElement;
      old.replaceWith(fresh);
      this.resizeObs?.disconnect();
      this.resizeObs = null;
      this.opts.canvas = fresh;
      this.opts.onCanvasReplaced?.(fresh);
      try {
        await this.boot(wasWebGPU || (this.opts.forceWebGL ?? false));
      } catch (err) {
        console.warn('[render] recovery failed, retrying on WebGL2', err);
        try {
          await this.boot(true);
        } catch (err2) {
          this.fatal = true;
          this.opts.onFatal?.(err2);
          return;
        }
      }
      await refreshDigitAtlas();
      invalidateSharedMaterials();
      // GPU resources belonged to the lost device: force every material/texture to re-upload.
      this.scene.traverse((o) => {
        const mat = (o as { material?: { dispose?: () => void; needsUpdate?: boolean } }).material;
        if (mat) {
          mat.dispose?.();
          mat.needsUpdate = true;
        }
      });
      this.setCanvasShown(!this.warming);
      this.opts.onRecovered?.();
      this.recoveries++;
    } finally {
      this.recovering = false;
    }
  }

  /** Test hook: simulate a context loss. */
  async simulateLoss() {
    await this.recover(this.backend === 'webgpu');
  }

  private baseMood: {
    sky: SkyPreset;
    sun: number;
    sunI: number;
    hemi: number;
    near: number;
    far: number;
  } | null = null;
  private grade: Grade | null = null;
  private gradedLights: { sunI: number; hemi: number } | null = null;
  private baseExposure = -1;
  /**
   * Lay a grade over the light (null: back to plain). Exposure and mirror light change now; sun, sky fill,
   * fog and horizon follow the next `setMood` (a stage sets its grade, then its mood; `clearMood` restores
   * the island's). `lightsNow` (a hub, which has no mood) scales the sun and sky fill at once instead.
   */
  setGrade(g: Grade | null, lightsNow = false) {
    // a grade that scaled the lights directly (a hub) gives them back first, so a mood captures plain values
    if (this.gradedLights) {
      this.sun.intensity = this.gradedLights.sunI;
      this.hemi.intensity = this.gradedLights.hemi;
      this.gradedLights = null;
    }
    this.grade = g;
    this.applyExposure();
    if (this.scene.environment) this.scene.environmentIntensity = ENV_INTENSITY * (g?.env ?? 1);
    if (g && lightsNow) {
      const sunI = this.sun.intensity;
      this.gradedLights = { sunI, hemi: this.hemi.intensity };
      // never below the mood floor (D69) unless the light was already lower
      this.sun.intensity = Math.max(sunI * g.sun, Math.min(sunI, MOOD_FLOOR.sunI));
      this.hemi.intensity *= this.gradeHemi(g);
    }
  }

  /** The low tier has no environment light, so its picture came out dull: a little more exposure makes up for it. */
  private applyExposure() {
    if (this.baseExposure < 0) this.baseExposure = this.renderer.toneMappingExposure;
    const low = this.governor.tier === 'low' ? LOW_TIER_EXPOSURE : 1;
    this.renderer.toneMappingExposure = this.baseExposure * (this.grade?.exposure ?? 1) * low;
  }

  /**
   * The grade's sky-fill cut is there to offset the mirror light of the environment map; the low tier has none,
   * and cutting the fill there only made the picture dim — it gets more instead, or every shaded side (the
   * island's rim, the trees) went almost black.
   */
  private gradeHemi(g: Grade): number {
    return this.scene.environment ? g.hemi : LOW_TIER_FILL;
  }

  /** The grade laid over the light now (a scene only takes off its own). */
  get currentGrade(): Grade | null {
    return this.grade;
  }

  /**
   * A stage map's mood (D62): its own sky, sun colour/strength and fog. The island's mood is kept and comes
   * back with `clearMood()` when the stage ends.
   */
  setMood(m: Mood) {
    const fog = this.scene.fog as Fog;
    this.baseMood ??= {
      sky: this.sky,
      sun: this.sun.color.getHex(),
      sunI: this.sun.intensity,
      hemi: this.hemi.intensity,
      near: fog.near,
      far: fog.far,
    };
    const b = this.baseMood;
    this.sun.color.set(m.sun ?? b.sun);
    // night and dusk maps stay readable (D69, "no dark"): a floor on the light and on the sky's lightness
    const g = this.grade;
    this.sun.intensity = Math.max(MOOD_FLOOR.sunI, (m.sunI ?? b.sunI) * (g?.sun ?? 1));
    this.hemi.intensity = Math.max(MOOD_FLOOR.hemi, m.hemi ?? b.hemi) * (g ? this.gradeHemi(g) : 1);
    fog.near = (m.fogNear ?? b.near) * (g?.fog ?? 1);
    fog.far = (m.fogFar ?? b.far) * (g?.fog ?? 1);
    const top = liftLightness(m.sky.top, MOOD_FLOOR.skyTop);
    const bottom = liftLightness(m.sky.bottom, MOOD_FLOOR.skyBottom);
    this.setSky({
      ...m.sky,
      top,
      bottom: g?.sky ? `#${new Color(bottom).lerp(new Color(top), g.sky).getHexString()}` : bottom,
    });
  }

  clearMood() {
    const b = this.baseMood;
    if (!b) return;
    this.baseMood = null;
    const fog = this.scene.fog as Fog;
    this.sun.color.setHex(b.sun);
    this.sun.intensity = b.sunI;
    this.hemi.intensity = b.hemi;
    fog.near = b.near;
    fog.far = b.far;
    this.setSky(b.sky);
  }

  setSky(sky: SkyPreset) {
    this.sky = sky;
    this.bgTop.value.set(sky.top);
    this.bgBottom.value.set(sky.bottom);
    if (!this.bgSet) {
      const t = smoothstep(0.0, 1.0, screenUV.y.oneMinus());
      this.scene.backgroundNode = skyWithClouds(mix(this.bgBottom, this.bgTop, t), this.bgBottom);
      this.bgSet = true;
    }
    (this.scene.fog as Fog).color.set(sky.bottom);
    // the water mirrors this sky (every tier, environment map or not) and the sun's glare
    waterSkyTop.value.set(sky.top);
    waterSkyBottom.value.set(sky.bottom);
    waterSunDir.value.copy(this.sun.position).normalize();
    if (this.handle) this.bakeEnvironment();
  }

  /**
   * Image-based lighting + reflections: a tiny procedural sky (gradient dome, warm sun disc, sandy ground
   * bounce) is pre-filtered once into a PMREM cube and used as `scene.environment`. Glossy plastic, jelly
   * and water reflect it; no image files are loaded (P1). Rebaked only when the sky preset changes.
   */
  private dropEnvCache() {
    for (const rt of this.envCache.values()) rt.dispose();
    this.envCache.clear();
    this.envTarget = null;
    this.envKey = '';
  }

  private showEnv(key: string, rt: RenderTarget) {
    this.envKey = key;
    this.envTarget = rt;
    this.scene.environment = this.governor.tier === 'low' ? null : rt.texture;
    this.scene.environmentIntensity = ENV_INTENSITY * (this.grade?.env ?? 1);
  }

  private bakeEnvironment() {
    const p = this.sun.position;
    const key = `${this.sky.bottom}|${this.sky.top}|${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}`;
    if (key === this.envKey && this.envTarget) return;
    const hit = this.envCache.get(key);
    if (hit) {
      this.showEnv(key, hit);
      return;
    }
    const env = new Scene();
    const mat = new MeshBasicNodeMaterial({ side: BackSide });
    const up = smoothstep(-0.05, 0.6, positionWorld.normalize().y);
    const sky = mix(color(new Color(this.sky.bottom)), color(new Color(this.sky.top)), up);
    const ground = color(new Color('#d9c3a0')).mul(0.55);
    const horizon = smoothstep(-0.08, 0.02, positionWorld.normalize().y);
    const sunDir = vec3(this.sun.position.x, this.sun.position.y, this.sun.position.z).normalize();
    const sunDisc = smoothstep(0.995, 0.999, positionWorld.normalize().dot(sunDir)).mul(40);
    // what the toys mirror (v4.1, D154): a big soft window up at the left, a long lamp behind and a small one at the
    // right, as round a photographer's table — before, a glossy toy had only an empty sky to shine with
    const dir = positionWorld.normalize();
    const lamp = (at: Vector3, w: number, h: number, power: number) => {
      const f = at.clone().normalize();
      const rx = new Vector3(0, 1, 0).cross(f).normalize();
      const ry = f.clone().cross(rx);
      const on = dir.dot(vec3(f.x, f.y, f.z));
      const u = dir.dot(vec3(rx.x, rx.y, rx.z)).abs();
      const v = dir.dot(vec3(ry.x, ry.y, ry.z)).abs();
      return smoothstep(w, w * 0.82, u)
        .mul(smoothstep(h, h * 0.82, v))
        .mul(smoothstep(0, 0.1, on))
        .mul(power);
    };
    const lamps = lamp(new Vector3(-0.75, 0.8, 0.55), 0.3, 0.24, 4.2)
      .add(lamp(new Vector3(0.1, 0.42, -1), 0.75, 0.1, 3))
      .add(lamp(new Vector3(1, 0.5, 0.5), 0.1, 0.3, 2.6));
    mat.colorNode = mix(ground, sky, horizon)
      .add(vec3(1, 0.95, 0.85).mul(sunDisc))
      .add(vec3(1, 0.98, 0.94).mul(lamps));
    const dome = new Mesh(new SphereGeometry(10, 48, 24), mat);
    env.add(dome);
    const gen = new PMREMGenerator(this.renderer);
    try {
      const rt = gen.fromScene(env, 0.02, 0.1, 50);
      // keep a handful; the oldest one not on screen goes first
      if (this.envCache.size >= ENV_CACHE_MAX) {
        for (const [k, old] of this.envCache)
          if (old !== this.envTarget) {
            old.dispose();
            this.envCache.delete(k);
            break;
          }
      }
      this.envCache.set(key, rt);
      this.showEnv(key, rt);
    } catch (err) {
      console.warn('[render] environment bake failed; using lights only', err);
    } finally {
      gen.dispose();
      dome.geometry.dispose();
      mat.dispose();
    }
  }

  private loadPhysics(): Promise<void> {
    if (this.physicsLoading || this.disposed || !TIER_CONFIG[this.governor.tier].physics) {
      return this.physicsLoading ?? Promise.resolve();
    }
    this.physicsLoading = extraImport(() => import('./physics/physics'))
      .then(({ createPhysicsFx }) => createPhysicsFx())
      .then((fx) => {
        if (this.disposed) {
          fx.dispose();
          return;
        }
        fx.setGround(this.ground.y, this.ground.radius);
        this.physics = fx;
        this.scene.add(fx.object);
        void this.prepare(fx.object);
      })
      .catch((err) => console.warn('[physics] unavailable; particles only', err));
    return this.physicsLoading;
  }

  /**
   * Physical burst (coins, candy, pebbles, drops). Returns false when physics is off for this tier, the child
   * prefers reduced motion, or the chunk is still loading — callers keep their particle effect either way.
   */
  burst(kind: BurstKind, at: { x: number; y: number; z: number }, count: number, colors?: readonly string[]) {
    if (!TIER_CONFIG[this.governor.tier].physics) return false;
    if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    if (!this.physics) {
      void this.loadPhysics();
      return false;
    }
    this.physics.burst(kind, at, count, colors);
    return true;
  }

  /** Scene ground for physics bodies (top height + radius of the play area). */
  setGround(y: number, radius: number) {
    this.ground = { y, radius };
    this.physics?.setGround(y, radius);
  }

  /** Called on scene changes: drop leftover bodies. */
  clearFx() {
    this.physics?.clear();
  }

  private frameNo = 0;
  /** Swap shared PBR materials ↔ flat Lambert stand-ins when entering/leaving the low tier. */
  applyMaterialTier() {
    const low = this.governor.tier === 'low';
    this.scene.environment = low ? null : (this.envTarget?.texture ?? null);
    this.scene.traverse((o) => {
      const mesh = o as { material?: unknown; userData: Record<string, unknown> };
      const mat = mesh.material as { userData: Record<string, unknown>; transparent: boolean } | undefined;
      if (!mat || Array.isArray(mat)) return;
      if (low && !mat.userData.isLow) {
        const v = lowVariant(mat);
        if (v) {
          mesh.userData.fullMaterial = mat;
          mesh.material = v;
        }
      } else if (!low && mat.userData.isLow && mesh.userData.fullMaterial) {
        mesh.material = mesh.userData.fullMaterial;
        delete mesh.userData.fullMaterial;
      }
    });
  }

  setTier(tier: Tier) {
    this.governor.tier = tier;
    this.applyTier();
  }

  /** The tier moved by itself: note it for the next visit, then put it on. */
  private onTierChange(tier: Tier) {
    this.opts.onTier?.(this.backend, { tier, cap: this.governor.cap });
    console.info(`[quality] ${tier}`);
  }

  private applyTier(keepRatio = false) {
    const cfg = TIER_CONFIG[this.governor.tier];
    this.applyExposure(); // also puts the grade back on a recreated renderer
    if (!keepRatio) this.applyRatio();
    this.renderer.shadowMap.enabled = cfg.shadows !== 'off';
    this.sun.shadow.radius = cfg.shadows === 'soft' ? 4 : 1;
    if (this.sun.shadow.mapSize.x !== cfg.shadowMapSize) {
      this.sun.shadow.mapSize.set(cfg.shadowMapSize, cfg.shadowMapSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.post?.dispose();
    this.post = createPost(this.renderer, this.scene, this.camera, cfg);
    this.applyMaterialTier();
    const wantGpu = this.backend === 'webgpu' && cfg.gpuParticles;
    if (!this.particles || this.particlesLost || this.particles.gpu !== wantGpu) {
      if (this.particles) {
        this.scene.remove(this.particles.object);
        this.particles.dispose();
      }
      this.particles = createParticles(cfg, this.backend === 'webgpu', createRng('particles'));
      this.scene.add(this.particles.object);
      this.particlesLost = false;
    }
  }

  private applyRatio() {
    const cfg = TIER_CONFIG[this.governor.tier];
    const cap = isMobile() ? Math.min(cfg.dprCap, MOBILE_DPR_CAP) : cfg.dprCap;
    this.renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, cap) * this.governor.sharp);
  }

  resize() {
    const c = this.opts.canvas;
    const w = c.clientWidth || 1;
    const h = c.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // portrait phones: widen the view so the diorama's sides are not cut off (scenes frame for landscape)
    this.camera.zoom = Math.min(1, Math.max(0.55, this.camera.aspect / 0.85));
    this.camera.updateProjectionMatrix();
  }

  private warming: Promise<void> | null = null;
  /** The new scene's late parts are still on their way: whatever is added now is made with the rest. */
  private gathering = false;
  private warmRun = 0;
  /** The child is not watching anything move closely (set every frame by the scene): quality may change. */
  calm = false;
  /**
   * Make every shader the scene needs *before* it is first seen, and draw it once behind the curtain: what
   * `compileAsync` does not reach (shadow map, sea mirror, glow) is made by that hidden picture. Without it the
   * first frames of a new scene stop while dozens of materials compile. Never waits longer than `maxMs`.
   */
  warm({ arriving = null, maxMs = 4000 }: { arriving?: Promise<unknown> | null; maxMs?: number } = {}) {
    // hide the stale picture (the previous scene, or black on some GPUs) and show the CSS sky meanwhile
    this.setCanvasShown(false);
    this.blankChecks = 0;
    this.blankRun = 0;
    return this.prepareAll(arriving, maxMs, () => {});
  }

  /**
   * One scene has gone and the next is not built yet: nobody sees the picture change, and the next one is built for
   * the quality it will be drawn in.
   */
  betweenScenes() {
    const sharp = this.governor.sharp;
    const tier = this.governor.settle();
    if (!tier) {
      if (sharp !== this.governor.sharp) this.applyRatio();
      return;
    }
    this.setCanvasShown(false);
    this.applyTier();
    this.onTierChange(tier);
  }

  /** The last picture stays while the shaders of another quality are made, then it takes over. */
  private changeTier(tier: Tier) {
    this.applyTier(true);
    this.onTierChange(tier);
    void this.prepareAll(null, 2500, () => this.applyRatio());
  }

  private prepareAll(arriving: Promise<unknown> | null, maxMs: number, before: () => void): Promise<void> {
    const wait = (ms: number) => new Promise<void>((done) => globalThis.setTimeout(done, ms));
    this.compiling++;
    this.gathering = true;
    const run = ++this.warmRun;
    const compile = (async () => {
      // a slow network does not hold the picture back: a part that comes later is made on its own (`prepare`)
      if (arriving) await Promise.race([arriving, wait(ARRIVE_MAX_MS)]).catch(() => {});
      if (run !== this.warmRun || this.disposed) return; // another scene has taken over
      this.applyMaterialTier();
      const made = this.post.compile();
      this.gathering = false;
      await made;
    })()
      .catch(() => {})
      .finally(() => this.compileDone());
    const job = Promise.race([compile, wait(maxMs)]).then(() => {
      if (run === this.warmRun) {
        this.gathering = false;
        before();
        if (!this.recovering && !this.fatal && !this.disposed) this.hiddenPicture();
        this.warming = null;
        this.governor.rest(1500);
        this.setCanvasShown(true);
      }
      performance.mark('ni:warm-done');
    });
    this.warming = job;
    return job;
  }

  private hiddenPicture() {
    const hide = revealHidden(this.scene);
    try {
      this.post.render();
    } catch (err) {
      console.warn('[render] first picture', err);
    }
    hide();
  }

  /**
   * Something new comes into a scene that is up: its shaders are made while it is still hidden, then it shows.
   * Nothing on screen waits for it.
   */
  prepare(o: Object3D): Promise<void> {
    if (this.gathering || this.recovering || this.fatal || this.disposed) return Promise.resolve();
    this.compiling++;
    this.applyMaterialTier();
    const made = this.post
      .compile(o)
      .catch(() => {})
      .finally(() => this.compileDone());
    o.visible = false;
    return Promise.race([made, new Promise<void>((done) => globalThis.setTimeout(done, 1500))]).then(() => {
      o.visible = true;
    });
  }

  /** Shader compiles in flight, and scene teardowns waiting for them (see `setDisposeGate`). */
  private compiling = 0;
  private heldReleases: { release: () => void; at: number }[] = [];
  private holdTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly disposeGate = (release: () => void) => {
    if (this.compiling > 0 && !this.disposed) {
      this.heldReleases.push({ release, at: performance.now() });
      this.armHoldTimer();
    } else release();
  };
  /** A compile that never settles (lost device) must not hold memory for ever: let go of old holds only. */
  private armHoldTimer() {
    if (this.holdTimer || this.heldReleases.length === 0) return;
    const oldest = this.heldReleases[0]?.at ?? performance.now();
    this.holdTimer = setTimeout(
      () => {
        this.holdTimer = null;
        const now = performance.now();
        const due = this.heldReleases.filter((h) => now - h.at >= HOLD_MAX_MS);
        this.heldReleases = this.heldReleases.filter((h) => now - h.at < HOLD_MAX_MS);
        for (const h of due) h.release();
        this.armHoldTimer();
      },
      Math.max(0, oldest + HOLD_MAX_MS - performance.now()),
    );
  }
  private compileDone() {
    this.compiling = Math.max(0, this.compiling - 1);
    if (this.compiling === 0) this.flushReleases();
  }
  private flushReleases() {
    if (this.holdTimer) clearTimeout(this.holdTimer);
    this.holdTimer = null;
    const held = this.heldReleases.splice(0);
    for (const h of held) h.release();
  }

  /** No shader compile running and no scene teardown waiting for one (leak checks read counts only then). */
  get settled(): boolean {
    return this.compiling === 0 && this.heldReleases.length === 0;
  }

  /** True when what the player sees is the current scene: stage clocks only run then (WorldHost). */
  get ready(): boolean {
    return !this.warming && !this.recovering && !this.fatal;
  }

  private setCanvasShown(on: boolean) {
    const c = this.opts.canvas;
    c.style.opacity = on ? '' : '0';
    const holder = c.parentElement;
    if (holder) {
      if (on) delete holder.dataset.warming;
      else holder.dataset.warming = '1';
    }
  }

  private blankChecks = 0;
  private blankRun = 0;
  private probe: CanvasRenderingContext2D | null = null;
  /** Times a fully black picture was caught (debug HUD / tests). */
  blankFrames = 0;
  /**
   * Safety net for drivers that render nothing (a black screen) without reporting an error: on WebGPU, right
   * after a scene appears, copy the just-drawn picture into an 8×8 canvas (stops at the first lit picture). Every scene has a
   * sky, so an all-black picture means the GPU path is broken → move once to WebGL2 (same scene).
   */
  private checkBlank() {
    // a readback stalls the GPU queue: only on WebGPU (where silent black screens were reported), a few
    // samples per scene, and none once one real picture was seen
    if (this.backend !== 'webgpu' || this.blankChecks >= 4 || this.frameNo % 30 !== 0) return;
    this.blankChecks++;
    try {
      if (!this.probe) {
        const c = document.createElement('canvas');
        c.width = 8;
        c.height = 8;
        this.probe = c.getContext('2d', { willReadFrequently: true });
      }
      const p = this.probe;
      if (!p) return;
      p.clearRect(0, 0, 8, 8);
      p.drawImage(this.opts.canvas, 0, 0, 8, 8);
      const d = p.getImageData(0, 0, 8, 8).data;
      let lit = 0;
      for (let i = 0; i < d.length; i += 4) lit += (d[i] ?? 0) + (d[i + 1] ?? 0) + (d[i + 2] ?? 0);
      if (lit > 64 * 6) {
        this.blankRun = 0;
        this.blankChecks = 4; // the picture is fine: stop looking for this scene
        return;
      }
    } catch {
      return;
    }
    this.blankFrames++;
    if (++this.blankRun < 3) return;
    console.warn('[render] the picture stays black');
    this.blankRun = 0;
    if (this.backend === 'webgpu' && !this.triedWebGL) {
      this.triedWebGL = true;
      void this.recover(true);
    }
  }

  /** Per-frame: particles + render + quality sampling. `frameMs` is the running average (debug HUD). */
  frame(dt: number, frameMs: number) {
    if (this.recovering || this.fatal) return;
    // shaders still compiling in the background: keep the last picture (the scene still updates)
    if (this.warming) return;
    // new objects appear during play (fish, slimes): keep the low-tier material swap current
    if (++this.frameNo % 20 === 0 && this.governor.tier === 'low') this.applyMaterialTier();
    waterTime.value += Math.min(dt, 1 / 20);
    this.physics?.step(Math.min(dt, 1 / 20));
    this.particles.update(Math.min(dt, 1 / 20), this.renderer);
    this.post.render();
    this.checkBlank();
    // the first few frames are where shaders compile: mark them for load measurements
    if (this.frameNo <= 3) performance.mark(`ni:frame-${this.frameNo}`);
    const info = this.renderer.info as {
      render?: { drawCalls?: number; calls?: number; triangles?: number };
      memory?: { geometries?: number; textures?: number };
    };
    this.drawCalls = info.render?.drawCalls ?? info.render?.calls ?? 0;
    this.stats.drawCalls = this.drawCalls;
    this.stats.triangles = info.render?.triangles ?? 0;
    this.stats.geometries = info.memory?.geometries ?? 0;
    this.stats.textures = info.memory?.textures ?? 0;
    this.stats.frameMs = frameMs;
    const sharp = this.governor.sharp;
    const changed = this.governor.sample(dt * 1000, this.calm);
    if (!changed && sharp !== this.governor.sharp) this.applyRatio();
    if (changed) this.changeTier(changed);
    this.checkBackendSpeed(frameMs);
  }

  private emaMs = 16.7;
  private slowAtLowMs = 0;
  private triedWebGL = false;
  private gpuErrors = 0;
  /**
   * Measured backend choice: if WebGPU is still too slow at the lowest tier (some mobile drivers), switch
   * once to WebGL2 through the recovery path (same scene, fresh canvas) and let the governor re-tier there.
   */
  private checkBackendSpeed(frameMs: number) {
    this.emaMs = this.emaMs * 0.9 + frameMs * 0.1;
    if (this.backend !== 'webgpu' || this.triedWebGL || this.governor.locked || this.tier !== 'low') {
      this.slowAtLowMs = 0;
      return;
    }
    this.slowAtLowMs = this.emaMs > 30 ? this.slowAtLowMs + frameMs : 0;
    if (this.slowAtLowMs > 4000) {
      this.triedWebGL = true;
      console.info('[render] WebGPU too slow at the lowest tier; trying WebGL2');
      void this.recover(true);
    }
  }

  dispose() {
    this.disposed = true;
    this.flushReleases();
    setDisposeGate(null);
    this.resizeObs?.disconnect();
    this.post?.dispose();
    this.particles?.dispose();
    this.physics?.dispose();
    this.dropEnvCache();
    this.handle?.dispose();
  }
}

export { PALETTE };

/** Environment cubes kept for reuse (one per sky; each is a small 256² PMREM). */
const ENV_CACHE_MAX = 8;
/** How strongly the baked sky lights glossy toys (a grade may scale it). */
const ENV_INTENSITY = 0.6;
const LOW_TIER_EXPOSURE = 1.1;
const LOW_TIER_FILL = 2;
/** Longest a scene teardown waits for a shader compile before letting go anyway. */
const HOLD_MAX_MS = 15_000;
/** Longest a new scene's first picture waits for the parts of it that are still being fetched. */
const ARRIVE_MAX_MS = 1200;
