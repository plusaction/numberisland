import { describe, expect, it } from 'vitest';
import { loadToyPhys } from '../../src/engine/physics/toyphys';
import { createKoi, scareKoi, swimKoi } from '../../src/engine/water/koi';
import { createPool, type Pool } from '../../src/engine/water/pool';

const RX = 6.9;
const RZ = 3.5;
const half = (h: number) => {
  const e = (h >> 10) & 31;
  const v = e ? (1 + (h & 1023) / 1024) * 2 ** (e - 15) : 0;
  return h & 0x8000 ? -v : v;
};
/** Height of the water at (x, z), read from the texture the shader sees. */
const height = (p: Pool, x: number, z: number) => {
  const {
    data,
    width,
    height: rows,
  } = p.texture.image as { data: Uint16Array; width: number; height: number };
  const i = Math.floor((x / (RX * 2) + 0.5) * width);
  const j = Math.floor((z / (RZ * 2) + 0.5) * rows);
  return half(data[(j * width + i) * 4] as number);
};
const all = (p: Pool) => {
  const { data } = p.texture.image as { data: Uint16Array };
  const out: number[] = [];
  for (let i = 0; i < data.length; i += 4) out.push(half(data[i] as number));
  return out;
};
const pond = async () => {
  const p = createPool(RX, RZ);
  await p.loading;
  expect(p.ready).toBe(true);
  return p;
};
const run = (p: Pool, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) p.step(1 / 60);
};
const f = { x: 0, y: 0, z: 0, sx: 0, sz: 0 };

describe('[D97] 연못 물결 (Rust 물결 계산)', () => {
  it('a splash spreads as a ring: it arrives later further out, comes back from the bank and dies down', async () => {
    const p = await pond();
    p.drop(0, 0, 0.6, 3);
    const first: Record<number, number> = {};
    for (let i = 0; i < 60 * 4; i++) {
      p.step(1 / 60);
      for (const x of [1.5, 3, 4.5]) if (!first[x] && Math.abs(height(p, x, 0)) > 0.003) first[x] = i / 60;
    }
    expect(first[1.5]).toBeGreaterThan(0.1);
    expect(first[3]).toBeGreaterThan((first[1.5] as number) + 0.2);
    expect(first[4.5]).toBeGreaterThan((first[3] as number) + 0.2);
    // no water made or lost
    const h = all(p);
    expect(Math.abs(h.reduce((a, b) => a + b, 0) / h.length)).toBeLessThan(1e-4);
    run(p, 12);
    expect(Math.max(...all(p).map(Math.abs))).toBeLessThan(0.004);
    p.dispose();
  });

  it('a lily pad rides the ring: it rises, leans and drifts, stays by its number, and settles again', async () => {
    const p = await pond();
    p.floats(1);
    p.place(0, 2, 0, 0.5);
    p.drop(0, 0, 0.7, 3);
    let up = 0;
    let lean = 0;
    let drift = 0;
    for (let i = 0; i < 60 * 4; i++) {
      p.step(1 / 60);
      p.at(0, f);
      up = Math.max(up, Math.abs(f.y));
      lean = Math.max(lean, Math.abs(f.sx));
      drift = Math.max(drift, Math.hypot(f.x - 2, f.z));
    }
    expect(up).toBeGreaterThan(0.01);
    expect(lean).toBeGreaterThan(0.02);
    expect(drift).toBeLessThan(0.13);
    run(p, 12);
    p.at(0, f);
    expect(Math.abs(f.y)).toBeLessThan(0.004);
    expect(Math.hypot(f.x - 2, f.z)).toBeLessThan(0.01);
    // a frog sits on it: it lies deeper, and pushing it down makes waves of its own
    p.place(0, 2, 0, 0.5, 0.04);
    p.push(0, -1.5);
    run(p, 0.8);
    expect(Math.max(...all(p))).toBeGreaterThan(0.004);
    run(p, 10);
    p.at(0, f);
    expect(f.y).toBeLessThan(-0.02);
    p.dispose();
  });

  it('nothing thrown in can break it, and the breeze stays a breeze', async () => {
    const p = await pond();
    p.floats(2);
    p.place(0, 0, 0, 0.5);
    p.place(1, 6.8, 3.4, 0.5); // on the bank: ignored
    for (let i = 0; i < 300; i++) {
      p.drop((i % 13) - 6, (i % 7) - 3, 0.5, 60);
      p.push(0, 50, 50, -50);
      p.step(i % 5 ? 1 / 60 : 3);
    }
    p.drop(Number.NaN, 0, 1, 1);
    p.drop(1e9, -1e9, 1, 1);
    p.step(1 / 60);
    expect(all(p).every((h) => Number.isFinite(h) && Math.abs(h) < 0.4)).toBe(true);
    expect(Number.isFinite(p.at(0, f).y)).toBe(true);
    p.dispose();
    const q = await pond();
    q.wind(0.1);
    run(q, 20);
    const top = Math.max(...all(q).map(Math.abs));
    expect(top).toBeGreaterThan(0.01);
    expect(top).toBeLessThan(0.05);
    q.dispose();
  });

  it('the same splash makes the same waves, whatever the frame rate; two ponds never mix', async () => {
    const a = await pond();
    const b = await pond();
    a.drop(1, 0.5, 0.5, 2);
    for (let i = 0; i < 120; i++) a.step(1 / 60);
    b.drop(1, 0.5, 0.5, 2);
    for (let i = 0; i < 60; i++) b.step(1 / 30);
    expect(height(b, 2, 1)).toBeCloseTo(height(a, 2, 1), 3);
    a.dispose();
    b.step(1 / 60);
    b.dispose();
    expect((await loadToyPhys()).pool_new).toBeTypeOf('function');
  });

  it('without the solver (low tier) the pond is simply calm: pads stay where they belong', async () => {
    const p = createPool(RX, RZ, false);
    await p.loading;
    expect(p.ready).toBe(false);
    p.floats(1);
    p.place(0, 2, 1, 0.5, 0.04);
    p.drop(0, 0, 1, 3);
    p.push(0, -2);
    p.step(1 / 60);
    expect(p.at(0, f)).toEqual({ x: 2, y: 0, z: 1, sx: 0, sz: 0 });
    p.dispose();
  });

  it('koi stay in the pond, and dart away from a splash', () => {
    const koi = createKoi([
      ['#fff', '#f80'],
      ['#fa0', '#fff'],
    ]);
    for (let i = 0; i < 60 * 120; i++) {
      swimKoi(koi, RX, RZ, i / 60, 1 / 60);
      if (i % 200 === 0) scareKoi(koi, 0, 0);
      for (const k of koi) expect(Math.hypot(k.pose.x / RX, k.pose.y / RZ)).toBeLessThan(0.87);
    }
    const k = koi[0];
    if (!k) throw new Error('no koi');
    const d = Math.hypot(k.pose.x - 0.3, k.pose.y);
    scareKoi([k], 0.3, 0, 99);
    for (let i = 0; i < 20; i++) swimKoi([k], 99, 99, 0, 1 / 60);
    expect(Math.hypot(k.pose.x - 0.3, k.pose.y)).toBeGreaterThan(d);
  });

  it('[D100] the round fishing pond keeps its calm: eight swimmers, a catch and floating leaves for a minute', async () => {
    const p = createPool(4.6, 4.6, true, 128);
    await p.loading;
    p.wind(0.1);
    p.floats(7);
    for (let i = 0; i < 7; i++) p.place(i, Math.cos(i) * 4, Math.sin(i) * 4, 0.38);
    let top = 0;
    for (let i = 0; i < 60 * 60; i++) {
      for (let k = 0; k < 8; k++) {
        const a = i * 0.003 + (k / 8) * Math.PI * 2;
        p.drop(Math.cos(a) * 3.7, Math.sin(a) * 2.9, 0.3, 0.34);
      }
      if (i % 240 === 0) p.drop(0, 0.6, 0.9, 4);
      p.step(1 / 60);
      if (i % 30 === 0) top = Math.max(top, ...all(p).map(Math.abs));
    }
    expect(top).toBeGreaterThan(0.01); // it lives
    expect(top).toBeLessThanOrEqual(0.2201); // and never climbs over the bank
    for (let i = 0; i < 7; i++) {
      p.at(i, f);
      expect(Math.hypot(f.x - Math.cos(i) * 4, f.z - Math.sin(i) * 4)).toBeLessThan(0.6);
    }
    run(p, 0.1);
    p.dispose();
  });
});
