/**
 * Post-processing per tier (D16). `none`/`min` are built in; the GTAO + SSR + bloom pipeline for high/ultra
 * lives in a lazy chunk (`post-advanced.ts`): until it has loaded the scene renders directly, so low tiers and
 * phones never download or compile it.
 */

import { float, mix, pass, screenUV, smoothstep } from 'three/tsl';
import { type Camera, RenderPipeline, type Scene, type WebGPURenderer } from 'three/webgpu';
import { extraImport } from '../../infra/platform/chunk';
import type { TierConfig } from '../quality/quality';

import { compileFor, type Post } from './post-types';

export type { Post };

export function createPost(renderer: WebGPURenderer, scene: Scene, camera: Camera, cfg: TierConfig): Post {
  if (cfg.post === 'none') {
    return {
      render: () => renderer.render(scene, camera),
      compile: (only) => compileFor(renderer, scene, camera, null, only),
      dispose: () => {},
    };
  }
  if (cfg.post === 'min') {
    const pipeline = new RenderPipeline(renderer);
    const scenePass = pass(scene, camera);
    const d = screenUV.sub(0.5).length().mul(1.35);
    pipeline.outputNode = scenePass
      .getTextureNode('output')
      .mul(mix(float(1), float(0.86), smoothstep(0.45, 1.0, d)));
    return {
      render: () => pipeline.render(),
      compile: (only) => compileFor(renderer, scene, camera, scenePass, only),
      dispose: () => {
        pipeline.dispose();
        scenePass.dispose();
      },
    };
  }
  let inner: Post | null = null;
  let disposed = false;
  const loaded = extraImport(() => import('./post-advanced')).then(
    ({ createAdvancedPost }) => {
      if (!disposed) inner = createAdvancedPost(renderer, scene, camera, cfg);
    },
    (err) => console.warn('[post] no glow this time; the plain picture stays', err),
  );
  return {
    render: () => (inner ? inner.render() : renderer.render(scene, camera)),
    // the shaders of the plain picture are no use to this one: wait for it (it comes with the world's own code)
    compile: async (only) => {
      if (!inner) await loaded;
      if (!disposed) await (inner?.compile(only) ?? compileFor(renderer, scene, camera, null, only));
    },
    dispose: () => {
      disposed = true;
      inner?.dispose();
    },
  };
}
