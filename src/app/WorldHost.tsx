/**
 * Owns the single canvas + RenderWorld + fixed loop for the whole app; screens swap scene controllers.
 * Pointer events are turned into rays for the active controller (big invisible hit proxies live in scenes).
 */
import {
  createContext,
  lazy,
  type ReactNode,
  Suspense,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Raycaster, Vector2 } from 'three/webgpu';
import { sharedGeometryCount } from '../engine/geo/shapes';
import { createFixedLoop, type FixedLoop } from '../engine/loop/fixed-loop';
import { initDigitAtlas } from '../engine/numbers/number-label';
import { readTierMemory, tierFromUrl } from '../engine/quality/quality';
import { RenderWorld } from '../engine/world';
import { ko } from '../i18n/ko';
import { InputManager } from '../infra/input/input';
import { sharedStore } from '../infra/storage/store';
import type { SceneController } from '../scenes/common/controller';

/** Only with `?debug=1`. */
const DebugHud = lazy(() => import('../ui/hud/DebugHud').then((m) => ({ default: m.DebugHud })));

export interface WorldApi {
  world: RenderWorld;
  input: InputManager;
  setController(c: SceneController | null): void;
}

const Ctx = createContext<WorldApi | null>(null);
export const useWorld = () => useContext(Ctx);

const TIERS_KEY = 'tiers';
/** What `job` gives, or undefined when it fails or takes longer than `ms`. */
const within = <T,>(ms: number, job: Promise<T>): Promise<T | undefined> =>
  Promise.race([job, new Promise<undefined>((r) => setTimeout(() => r(undefined), ms))]).catch(
    () => undefined,
  );

const debug = new URLSearchParams(location.search).get('debug') === '1';

export function WorldHost({ children }: { children: ReactNode }) {
  const holder = useRef<HTMLDivElement>(null);
  const [api, setApi] = useState<WorldApi | null>(null);
  const loopRef = useRef<FixedLoop | null>(null);
  const [fatal, setFatal] = useState(false);

  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};
    (async () => {
      const host = holder.current;
      if (!host) return;
      const canvas = document.createElement('canvas');
      canvas.className = 'block h-full w-full';
      canvas.dataset.testid = 'world-canvas';
      canvas.setAttribute('aria-label', ko.a11y.canvas);
      canvas.setAttribute('role', 'img');
      host.appendChild(canvas);
      const input = new InputManager(window);
      let controller: SceneController | null = null;
      const ray = new Raycaster();
      ray.layers.enable(1); // hit proxies (not rendered) live on layer 1
      const ndc = new Vector2();
      let world: RenderWorld | null = null;
      // one finger at a time: the first pointer owns the gesture; capture keeps drags alive outside the canvas
      let activePointer: number | null = null;
      const onPointer = (type: 'down' | 'move' | 'up') => (e: PointerEvent) => {
        const c = e.currentTarget as HTMLCanvasElement;
        // release first, whatever screen we are on: a finger lifted during a screen change must never
        // leave the canvas ignoring all later touches
        const releasing = type === 'up' && e.pointerId === activePointer;
        if (releasing) activePointer = null;
        if (!world || !controller?.pointer) return;
        if (type === 'down') {
          if (activePointer !== null) return;
          activePointer = e.pointerId;
          c.setPointerCapture?.(e.pointerId);
        } else if (!releasing && e.pointerId !== activePointer) return;
        const r = c.getBoundingClientRect();
        ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ndc, world.camera);
        controller.pointer({ type, raycaster: ray, x: ndc.x, y: ndc.y });
      };
      const handlers = { down: onPointer('down'), move: onPointer('move'), up: onPointer('up') };
      const attach = (cv: HTMLCanvasElement) => {
        cv.addEventListener('pointerdown', handlers.down);
        cv.addEventListener('pointermove', handlers.move);
        cv.addEventListener('pointerup', handlers.up);
        cv.addEventListener('pointercancel', handlers.up);
        cv.addEventListener('lostpointercapture', handlers.up);
      };
      attach(canvas);
      const tier = tierFromUrl();
      // startup timing marks (DevTools Performance panel, load measurements)
      performance.mark('ni:world-start');
      // the digit atlas (waits for the number font) is made while the renderer starts, not after it
      const atlasReady = initDigitAtlas();
      // the quality this device managed last time (D148); never worth a long wait
      const db = sharedStore();
      const tiers = tier
        ? undefined
        : await within(
            400,
            db.then((d) => d.getMeta<unknown>(TIERS_KEY)),
          );
      world = await RenderWorld.create({
        canvas,
        ...(tier ? { tier, lockTier: true } : {}),
        remembered: (b) => readTierMemory(tiers, b),
        onTier: (b, found) =>
          void db
            .then(async (d) => {
              const all = (await d.getMeta<object>(TIERS_KEY)) ?? {};
              await d.setMeta(TIERS_KEY, { ...all, [b]: { ...found, at: Date.now() } });
            })
            .catch(() => {}),
        onFatal: () => setFatal(true),
        onCanvasReplaced: (cv) => {
          cv.className = canvas.className;
          cv.dataset.testid = 'world-canvas';
          attach(cv);
        },
      });
      if (disposed) {
        world.dispose();
        input.dispose();
        return;
      }
      const w = world;
      performance.mark('ni:renderer-ready');
      await atlasReady;
      performance.mark('ni:atlas-ready');
      const loop = createFixedLoop({
        // a stage's clock (race fuel, rivals, timers) only runs while its picture is on screen
        update: (dt, _tick, shown) => {
          const snap = input.snapshot();
          if (w.ready || !controller?.waitsForPicture) controller?.update(dt, snap, shown);
        },
        between: (shown) => {
          if (w.ready || !controller?.waitsForPicture) controller?.between?.(shown);
        },
        render: (_a, dt) => {
          w.calm = controller?.calm?.() ?? false;
          w.frame(dt, loop.frameMs);
        },
        free: () => controller?.free ?? false,
      });
      loopRef.current = loop;
      loop.start();
      (globalThis as { __world?: RenderWorld }).__world = w;
      // tests: the last actions from the keyboard
      (globalThis as { __input?: { recent: readonly string[] } }).__input = input;
      // leak checks: how many cached (shared, never disposed) geometries exist
      (globalThis as { __geoCache?: () => number }).__geoCache = sharedGeometryCount;
      setApi({
        world: w,
        input,
        setController(c) {
          controller?.dispose();
          w.clearFx();
          controller = c;
          // a new scene: compile its shaders off the main path before its first frame
          if (c) void w.warm({ arriving: c.arriving ?? null });
          else w.betweenScenes();
        },
      });
      cleanup = () => {
        loop.dispose();
        controller?.dispose();
        input.dispose();
        w.dispose();
        host.replaceChildren();
      };
    })().catch((e) => {
      // no way to draw 3D on this device (or the start failed): say so instead of an empty sea
      console.error('[render] could not start', e);
      if (!disposed) setFatal(true);
    });
    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  return (
    <Ctx.Provider value={api}>
      {/* sky behind the canvas: what shows while the first scene's shaders are still being prepared */}
      <div ref={holder} className="fixed inset-0 world-sky" />
      {debug && (
        <Suspense fallback={null}>
          <DebugHud world={api?.world ?? null} frameMs={() => loopRef.current?.frameMs ?? 0} />
        </Suspense>
      )}
      {children}
      {fatal && (
        <div className="screen-center" role="alertdialog" aria-label={ko.errors.title} data-testid="fatal">
          <div className="card text-center">
            <p className="title">{ko.errors.title}</p>
            <button
              type="button"
              className="toy-btn key-sun mt-4 min-h-16 px-8 text-[1.6rem]"
              onClick={() => location.reload()}
            >
              {ko.errors.retry}
            </button>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}
