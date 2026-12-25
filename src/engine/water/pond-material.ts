/**
 * Clear pond water over the solver's surface (`pool.ts`, D97). One opaque mesh draws everything you see in the
 * pond: the view ray bends at the real, moving surface (Snell), then meets koi and a bed of sand and pebbles;
 * light gathers in bright nets under the crests (caustics from the surface's own curvature); deeper water takes
 * the colour of the pond; the sky and its clouds, the sun's glitter and a line of foam lie on top. Nothing is
 * rendered twice and no screen copy is needed, so it costs one draw on every backend.
 *
 * The mesh is `waterPlane(radius)` scaled to an ellipse: the material works in pond units (metres of play).
 */
import {
  cameraPosition,
  cameraViewMatrix,
  color,
  float,
  max,
  mix,
  positionLocal,
  positionWorld,
  reflect,
  refract,
  sin,
  smoothstep,
  texture,
  uniform,
  varying,
  vec2,
  vec3,
} from 'three/tsl';
import {
  Color,
  type ColorRepresentation,
  type DataTexture,
  MeshStandardNodeMaterial,
  type Node,
} from 'three/webgpu';
import { waterLow, waterSkyBottom, waterSkyTop, waterSunDir, waterTime } from '../tsl/materials';
import { noiseTexture } from '../tsl/noise-texture';
import type { Koi } from './koi';

type F = Node<'float'>;
type V2 = Node<'vec2'>;
type V3 = Node<'vec3'>;

export interface PondLook {
  deep: ColorRepresentation;
  shallow: ColorRepresentation;
  /** Sand of the bed (a little darker than the bank). */
  bed: ColorRepresentation;
}

/** Depth of the middle of the pond, and how deep the koi swim. */
const DEPTH = 0.75;
const KOI_DEPTH = 0.24;

export function pondMaterial(
  look: PondLook,
  waves: DataTexture,
  koi: readonly Koi[],
  /** Radius of the round mesh and the ellipse's half axes it is scaled to. */
  size: { radius: number; rx: number; rz: number },
): MeshStandardNodeMaterial {
  const m = new MeshStandardNodeMaterial({ roughness: 0.06, metalness: 0 });
  const half = vec2(size.rx, size.rz);
  const flat = vec2(positionLocal.x, positionLocal.z).div(size.radius);
  // where on the pond this is (before the waves lift it)
  const xz = varying(flat.mul(half)) as unknown as V2;
  const waveAt = (p: V2) => texture(waves, p.div(half.mul(2)).add(0.5), float(0));
  const noise = (p: V2) => texture(noiseTexture(), p);

  const lift = texture(waves, flat.mul(0.5).add(0.5), float(0)).r;
  m.positionNode = positionLocal.add(vec3(0, lift.max(-0.075), 0));

  const w = waveAt(xz);
  // hair-fine ripples of the air, too small for the solver: two drifting noise layers
  const na = noise(xz.mul(0.55).add(vec2(waterTime.mul(0.035), waterTime.mul(0.022))));
  const nb = noise(xz.mul(0.83).sub(vec2(waterTime.mul(0.028), waterTime.mul(0.041))));
  const fine = vec2(na.g.add(nb.b).sub(1), na.b.add(nb.g).sub(1)).mul(0.13);
  // (rings are low on a toy pond: the light sees them about twice as steep as they are)
  const slope = vec2(w.g, w.b).mul(2.1).add(fine);
  const n = vec3(slope.x.negate(), 1, slope.y.negate()).normalize() as unknown as V3;
  m.normalNode = n.transformDirection(cameraViewMatrix);

  const eye = cameraPosition.sub(positionWorld).normalize();
  const down = refract(eye.negate(), n, float(1 / 1.33));
  const step = vec2(down.x, down.z).div(max(down.y.negate(), 0.25)) as unknown as V2;

  const depthAt = (p: V2): F => {
    const e2 = p.div(half).dot(p.div(half));
    return max(float(0.97).sub(e2), 0).mul(1.7).clamp(0, 1).mul(DEPTH) as unknown as F;
  };
  const bedAt = xz.add(step.mul(depthAt(xz.add(step.mul(depthAt(xz)))))) as unknown as V2;
  const depth = depthAt(bedAt);

  // the bed: sand in soft patches, rounded pebbles in a few tints
  const grain = noise(bedAt.mul(0.9));
  const big = noise(bedAt.mul(0.16));
  const cell = noise(bedAt.mul(0.21).add(0.37));
  // (the cell channel is 1 on the borders between cells: the middles are the pebbles)
  const lump = float(1).sub(cell.a);
  const pebble = smoothstep(0.16, 0.3, lump).mul(smoothstep(0.4, 0.62, big.b));
  const sand = color(new Color(look.bed))
    .mul(mix(float(0.8), float(1.12), big.g))
    .mul(grain.r.mul(0.16).add(0.92));
  const stone = mix(vec3(0.62, 0.66, 0.7), vec3(0.93, 0.86, 0.78), noise(bedAt.mul(0.05)).b).mul(
    smoothstep(0.12, 0.6, lump).mul(0.42).add(0.6),
  );
  let bed = mix(sand, stone, pebble) as unknown as V3;

  // caustics: two drifting cell nets pulled about by the waves, plus the light real crests gather below them
  const under = waveAt(bedAt);
  const bend = vec2(under.g, under.b).mul(0.7);
  const net = (p: V2, s: number, vx: number, vz: number) =>
    noise(
      p
        .add(bend)
        .mul(s)
        .add(vec2(waterTime.mul(vx), waterTime.mul(vz))),
    ).a;
  const web = net(bedAt, 0.2, 0.011, 0.007).min(net(bedAt, 0.26, -0.009, 0.012));
  const focus = under.a.mul(0.32).clamp(-0.4, 1.2);
  const rays = smoothstep(0.62, 0.97, web).add(focus.max(0));
  const light = rays.mul(0.6).add(focus.min(0)).add(0.86);

  // koi: seen where the bent ray crosses their depth, with a soft shadow on the bed
  const koiAt = xz.add(step.mul(depthAt(xz).min(KOI_DEPTH))) as unknown as V2;
  let fishRgb = vec3(0, 0, 0) as unknown as V3;
  let fishA = float(0) as unknown as F;
  for (const k of koi) {
    const pose = uniform(k.pose);
    const swim = uniform(k.swim);
    const local = (p: V2) => {
      const d = p.sub(pose.xy).div(swim.y);
      const u = d.dot(pose.zw);
      const across = d.y.mul(pose.z).sub(d.x.mul(pose.w));
      // the body waves from the shoulders back
      const bendy = sin(u.mul(5).add(swim.x)).mul(float(0.5).sub(u).max(0).pow(1.6)).mul(0.09);
      return { u, v: across.add(bendy) };
    };
    const body = (u: F, v: F, soft: number) => {
      const along = u.div(0.46);
      const wide = float(1).sub(along.mul(along)).max(0).sqrt().mul(u.mul(0.12).add(0.16));
      const trunk = smoothstep(0, soft, wide.sub(v.abs()));
      const back = u.negate().sub(0.36);
      const tail = smoothstep(0, soft, back.mul(0.5).add(0.02).sub(v.abs()))
        .mul(smoothstep(-0.02, 0.02, back))
        .mul(float(1).sub(smoothstep(0.24, 0.3, back)))
        .mul(0.85);
      return trunk.max(tail);
    };
    const q = local(koiAt);
    const fin = (side: number) => {
      const fu = q.u.sub(0.12).add(q.v.mul(side).mul(0.7));
      const fv = q.v.mul(side).sub(0.2);
      return smoothstep(1, 0.6, fu.mul(fu).div(0.006).add(fv.mul(fv).div(0.012))).mul(0.6);
    };
    const mask = body(q.u as unknown as F, q.v as unknown as F, 0.03)
      .max(fin(1))
      .max(fin(-1));
    const spots = noise(
      vec2(q.u, q.v)
        .mul(0.36)
        .add(k.seed + 0.31),
    ).b;
    const round = float(1).sub(q.v.abs().mul(3.4)).clamp(0, 1).mul(0.5).add(0.62);
    const skin = mix(color(k.skin), color(k.patch), smoothstep(0.44, 0.5, spots)).mul(round);
    fishRgb = mix(fishRgb, skin, mask) as unknown as V3;
    fishA = fishA.max(mask) as unknown as F;
    const s = local(bedAt.add(vec2(0.1, 0.08)) as unknown as V2);
    bed = bed.mul(
      float(1).sub(body(s.u as unknown as F, s.v as unknown as F, 0.14).mul(0.42)),
    ) as unknown as V3;
  }

  // looking through the water: the longer the way, the more of the pond's own colour
  const slant = float(1).div(max(down.y.negate(), 0.35));
  const clear = (d: F) => d.mul(slant).mul(-1.25).exp();
  const shallow = color(new Color(look.shallow));
  const deep = color(new Color(look.deep));
  const tint = mix(shallow, deep, smoothstep(0.1, DEPTH, depth));
  const wash = mix(vec3(1, 1, 1), shallow, depth.mul(2.2).clamp(0, 0.75));
  const seen = mix(tint, bed.mul(light).mul(wash), clear(depth)).add(
    mix(vec3(1, 0.98, 0.9), shallow, 0.25)
      .mul(rays)
      .mul(depth.mul(3).clamp(0, 0.3)),
  );
  const fish = mix(
    shallow,
    fishRgb.mul(light.mul(0.35).add(0.68)),
    clear(float(KOI_DEPTH)).mul(1.35).min(0.95),
  );
  const body = mix(seen, fish, fishA.mul(smoothstep(0.1, 0.3, depthAt(xz))));

  // foam: a thin lace along the bank and on the broken water of a splash
  const e = xz.div(half).length();
  const lace = na.r.mul(0.6).add(nb.r.mul(0.4));
  const lap = smoothstep(0.957, 0.979, e.add(lace.sub(0.5).mul(0.035)).add(w.r.mul(0.12)));
  const broken = smoothstep(9, 30, w.a.abs()).mul(smoothstep(0.35, 0.6, lace));
  const foam = lap.mul(0.75).add(broken.mul(0.8)).clamp(0, 0.9);
  // each ring is a bright crest between two darker troughs: the curve of the water works like a lens
  const lens = w.a.mul(0.4).clamp(-0.32, 0.6);
  m.colorNode = mix(body.mul(lens.add(1)), vec3(1, 1, 1), foam);
  m.roughnessNode = mix(float(0.07), float(0.7), foam);

  // on the surface: the sky with drifting clouds, a glitter path, a bright lip on each ring
  const refl = reflect(eye.negate(), n);
  const facing = eye.dot(n).clamp(0, 1);
  const fresnel = float(0.03).add(float(0.97).mul(float(1).sub(facing).pow(4)));
  const cloudAt = vec2(refl.x, refl.z).div(refl.y.max(0.25)).mul(0.11).add(xz.mul(0.012));
  const cloud = smoothstep(0.5, 0.72, noise(cloudAt.add(vec2(waterTime.mul(0.002), 0)) as unknown as V2).b);
  const sky = mix(
    mix(waterSkyBottom, waterSkyTop, smoothstep(0, 0.6, refl.y)),
    vec3(1, 1, 1),
    cloud.mul(0.7),
  );
  const sun = refl.dot(waterSunDir).max(0);
  const glitter = sun.pow(260).mul(7).add(sun.pow(28).mul(0.1));
  const lip = slope.dot(vec2(waterSunDir.x, waterSunDir.z)).negate().mul(0.75).clamp(0, 0.5);
  m.emissiveNode = sky
    .mul(fresnel.mul(0.8).add(0.05))
    .add(vec3(1, 0.97, 0.88).mul(glitter.add(lip).add(lens.max(0).mul(0.35))))
    .mul(float(1).sub(foam.mul(0.8)));

  m.userData.lowColor = new Color(look.shallow).getHex();
  m.userData.lowMaterial = waterLow(look.deep, look.shallow, size.radius, false);
  return m;
}
