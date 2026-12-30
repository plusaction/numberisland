/** Shared shape of a post-processing chain (kept apart so the lazy chunk does not import its loader). */
import type { Camera, Object3D, PassNode, Scene, WebGPURenderer } from 'three/webgpu';

export interface Post {
  render(): void;
  /**
   * Makes the shaders of the scene — or of one thing in it — for the picture this chain really draws (its own
   * targets), without drawing. A shader made for another target is of no use: three makes it again on the first
   * frame, and that frame stops (D148). What to make is collected before this returns.
   */
  compile(only?: Object3D): Promise<void>;
  dispose(): void;
}

/**
 * Things that are hidden until they are needed (footprints, flying coins, a sign, a second train) are shown for a
 * moment while shaders are made, so they do not stop the first frame they are really used in. Returns how to hide
 * them again.
 */
export function revealHidden(root: Object3D): () => void {
  const shown: Object3D[] = [];
  root.traverse((o) => {
    if (o.visible) return;
    o.visible = true;
    shown.push(o);
  });
  return () => {
    for (const o of shown) o.visible = false;
  };
}

/** See `Post.compile`. `into`: the pass the scene is drawn by (none: straight to the screen). */
export async function compileFor(
  renderer: WebGPURenderer,
  scene: Scene,
  camera: Camera,
  into: PassNode | null,
  only?: Object3D,
): Promise<void> {
  // things outside the view count too: the child turns round and they are there
  const culled: Object3D[] = [];
  (only ?? scene).traverse((o) => {
    if (!o.frustumCulled) return;
    o.frustumCulled = false;
    culled.push(o);
  });
  const hide = revealHidden(only ?? scene);
  const target = renderer.getRenderTarget();
  const mrt = renderer.getMRT();
  let job: Promise<unknown>;
  try {
    if (!only) job = into ? into.compileAsync(renderer) : renderer.compileAsync(scene, camera);
    else {
      if (into) {
        renderer.setRenderTarget(into.renderTarget);
        renderer.setMRT(into.getMRT());
      }
      job = renderer.compileAsync(only, camera, scene);
    }
  } finally {
    renderer.setRenderTarget(target);
    renderer.setMRT(mrt);
    for (const o of culled) o.frustumCulled = true;
    hide();
  }
  await job;
}
