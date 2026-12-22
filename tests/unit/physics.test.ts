import { BoxGeometry, type InstancedMesh, Matrix4, Mesh, Scene, TorusGeometry, Vector3 } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { createPhysicsFx, furnitureOf } from '../../src/engine/physics/physics';
import built from '../../src/engine/physics/toyphys.json';
import { WAVES_POND, WAVES_SEA, waveHeight } from '../../src/engine/water/waves';
import { physicsSourceHash } from '../../tools/build-physics';

describe('[F3] 장식 물리 (동전·사탕·조약돌·물방울)', () => {
  it('bodies fall, bounce, come to rest on the ground and despawn after their lifetime', async () => {
    const fx = await createPhysicsFx();
    fx.setGround(0, 7);
    fx.burst('coin', { x: 0, y: 2, z: 0 }, 12);
    expect(fx.live).toBe(12);
    let minY = Number.POSITIVE_INFINITY;
    for (let i = 0; i < 60 * 3; i++) fx.step(1 / 60);
    // all coins are on the slab or the table, none fell through
    const coins = fx.object.children[0] as unknown as {
      count: number;
      getMatrixAt(i: number, m: unknown): void;
    };
    expect(coins.count).toBe(12);
    const m = new Matrix4();
    const p = new Vector3();
    for (let i = 0; i < coins.count; i++) {
      coins.getMatrixAt(i, m);
      p.setFromMatrixPosition(m);
      minY = Math.min(minY, p.y);
    }
    expect(minY).toBeGreaterThan(-1.3); // table top is 1.2 below the slab
    for (let i = 0; i < 60 * 3; i++) fx.step(1 / 60);
    expect(fx.live).toBe(0);
    fx.dispose();
  });

  it('per-kind pools are capped (oldest bodies are recycled, no unbounded growth)', async () => {
    const fx = await createPhysicsFx();
    for (let i = 0; i < 10; i++) fx.burst('candy', { x: 0, y: 2, z: 0 }, 20);
    expect(fx.live).toBeLessThanOrEqual(60);
    fx.clear();
    expect(fx.live).toBe(0);
    fx.dispose();
  });

  const heights = (fx: Awaited<ReturnType<typeof createPhysicsFx>>, kind: number) => {
    const mesh = fx.object.children[kind] as InstancedMesh;
    const m = new Matrix4();
    return Array.from({ length: mesh.count }, (_, i) => {
      mesh.getMatrixAt(i, m);
      return new Vector3().setFromMatrixPosition(m).y;
    });
  };

  it('[D94] bodies land on the furniture of the scene, not inside it', async () => {
    const scene = new Scene();
    const bench = new Mesh(new BoxGeometry(7.8, 1, 7.8));
    bench.position.y = 0.5;
    bench.castShadow = true;
    scene.add(bench);
    const fx = await createPhysicsFx();
    scene.add(fx.object);
    fx.setGround(0, 7);
    fx.burst('coin', { x: 0, y: 1.6, z: 0 }, 10); // cut gems lie down, they do not roll off
    for (let i = 0; i < 60 * 3; i++) fx.step(1 / 60);
    const on = heights(fx, 0).filter((y) => y > 1);
    expect(on.length).toBeGreaterThanOrEqual(5); // most stay on the 1-high bench; none is stuck in it
    expect(heights(fx, 0).every((y) => y > 1 || y < 0.2)).toBe(true);
    fx.dispose();
  });

  it('[D94] the thing a burst comes from, hidden things and rings are not solid', () => {
    const scene = new Scene();
    const add = (geo: BoxGeometry | TorusGeometry, x: number) => {
      const m = new Mesh(geo);
      m.position.x = x;
      m.castShadow = true;
      scene.add(m);
      return m;
    };
    add(new BoxGeometry(1, 1, 1), 0);
    add(new BoxGeometry(1, 1, 1), 3);
    add(new BoxGeometry(1, 1, 1), 5).visible = false;
    add(new TorusGeometry(1, 0.2), -3);
    expect(furnitureOf(scene, { x: 0, y: 0, z: 0 }).map((f) => f.at.x)).toEqual([3]);
  });

  it('[D94] the same burst rolls the same way (fixed step), and the module is built from the current Rust', async () => {
    const run = async (hz: number) => {
      const fx = await createPhysicsFx();
      fx.burst('candy', { x: 0, y: 2, z: 0 }, 8);
      for (let i = 0; i < hz * 2; i++) fx.step(1 / hz);
      const h = heights(fx, 1).map((y) => y.toFixed(3));
      fx.dispose();
      return h;
    };
    expect(await run(60)).toEqual(await run(60));
    expect(built.source).toBe(physicsSourceHash());
  });
});

describe('[F3] 물결 (Gerstner) — CPU와 셰이더가 같은 파도', () => {
  it('surface height stays within the summed amplitudes and actually moves over time', () => {
    for (const w of [WAVES_POND, WAVES_SEA]) {
      const amp = w.list.reduce((a, x) => a + x.amp, 0);
      let lo = 0;
      let hi = 0;
      for (let t = 0; t < 10; t += 0.37) {
        const h = waveHeight(w, 1.3, -0.7, t);
        lo = Math.min(lo, h);
        hi = Math.max(hi, h);
        expect(Math.abs(h)).toBeLessThanOrEqual(amp + 1e-9);
      }
      expect(hi - lo).toBeGreaterThan(amp * 0.5);
    }
  });
});
