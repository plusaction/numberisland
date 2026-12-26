/**
 * The cloud city's play tops (D93): a bare single-colour disc read as unfinished, so each gets a lighter
 * inlay under the play area and a dressed rim — a soft lawn with flowers on green tops, candy dots (like the
 * first island's play mat) on the others, where tinted grass looked dry or thorny. The rim keeps to the outer edge, clear of everything a child taps.
 */
import { Color, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, SRGBColorSpace } from 'three/webgpu';
import { createRng } from '../../domain/rng/rng';
import { createMeadow, type Keepout } from '../../engine/geo/meadow';
import { disc, roundedBox } from '../../engine/geo/shapes';
import { bob, type Life } from '../../engine/life/life';
import type { Tier } from '../../engine/quality/quality';
import { sandMaterial, toyMaterial } from '../../engine/tsl/materials';
import { airBalloon, cloudSea, skyGarden } from './cloud-sea';
import { type GroundShape, groundTone } from './diorama';

const RIM_COUNTS: Record<Tier, number> = { low: 90, balanced: 220, high: 380, ultra: 480 };
const FLOWERS = ['#ffffff', '#ffd166', '#ff9fc5', '#c7b3ff', '#8fd8f5'] as const;

const DOTS = ['#ffd98a', '#ff9fb8', '#a8dcf5', '#b5e8b0', '#cdbcff', '#ffffff'] as const;

/** Is (x, z) on the play top, `pad` inside its edge? Matches the shapes of `mapDiorama`. */
export function onTop(shape: GroundShape, radius: number, pad: number) {
  return (x: number, z: number): boolean => {
    if (shape === 'square') return Math.max(Math.abs(x), Math.abs(z)) < radius * 0.9 - pad;
    if (shape === 'hex') {
      // a six-sided cylinder has its corners on ±z: three pairs of flat sides
      const inner = radius * 1.06 * Math.cos(Math.PI / 6) - pad;
      return [0, 60, 120].every((deg) => {
        const a = (deg * Math.PI) / 180;
        return Math.abs(x * Math.cos(a) + z * Math.sin(a)) < inner;
      });
    }
    if (shape === 'blob') return Math.hypot(x / 1.14, z / 0.9) < radius - pad;
    if (shape === 'flower') {
      if (Math.hypot(x, z) < radius * 0.82 - pad) return true;
      return [0, 1, 2, 3, 4].some((i) => {
        const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
        return (
          Math.hypot(x - Math.cos(a) * radius * 0.62, z - Math.sin(a) * radius * 0.62) < radius * 0.42 - pad
        );
      });
    }
    return Math.hypot(x, z) < radius - pad;
  };
}

const shift = (hex: string, dl: number, ds = 0) =>
  `#${new Color().setStyle(hex).offsetHSL(0, ds, dl).getHexString(SRGBColorSpace)}`;

/** Flat candy dots evenly round the rim, at the same share of the way out whatever the top's shape. */
function rimDots(shape: GroundShape, radius: number): InstancedMesh {
  const on = onTop(shape, radius, 0);
  const n = 30;
  const dots = new InstancedMesh(disc(0.24, 0.03, 24), toyMaterial('#ffffff', { finish: 'matte' }), n);
  const m = new Matrix4();
  const c = new Color();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    let edge = radius * 0.5;
    while (edge < radius * 1.5 && on(Math.cos(a) * edge, Math.sin(a) * edge)) edge += 0.05;
    m.makeTranslation(Math.cos(a) * edge * 0.87, 0.005, Math.sin(a) * edge * 0.87);
    dots.setMatrixAt(i, m);
    dots.setColorAt(i, c.set(DOTS[i % DOTS.length] as string));
  }
  dots.receiveShadow = true;
  return dots;
}

/** What floats far out behind the play top: striped balloons and little gardens, bobbing slowly. */
function farSky(tier: Tier, life: Life): Group {
  const g = new Group();
  const put = (o: Group, x: number, y: number, z: number, s: number, amp: number, speed: number) => {
    o.position.set(x, y, z);
    o.scale.setScalar(s);
    o.name = 'far-toy';
    g.add(o);
    bob(life, [o], amp, speed);
  };
  put(airBalloon('#ff8fa3', '#fff3dc'), -10.6, -0.9, -7.5, 1.05, 0.24, 0.5);
  put(skyGarden('a', '#7fd08a'), 13.2, 0.7, -10, 1.1, 0.16, 0.42);
  if (tier !== 'low') {
    put(airBalloon('#7fc4f5', '#ffe08a'), 7.6, -0.6, -14, 1.1, 0.26, 0.44);
    put(skyGarden('b', '#ffa9cb'), -16.5, 1.8, -17, 1.25, 0.18, 0.38);
  }
  return g;
}

export function cloudTop(
  shape: GroundShape,
  color: string,
  radius: number,
  o: { tier: Tier; seed: string; still: boolean; life: Life; avoid?: readonly Keepout[] },
): Group {
  const g = new Group();
  g.name = 'cloud-top';
  g.add(cloudSea(o.tier), farSky(o.tier, o.life));
  const tone = groundTone(color, 'cloud');
  const r = radius * 0.72;
  const mat = sandMaterial(shift(tone, 0.05));
  const inlay = new Mesh(
    shape === 'square'
      ? roundedBox(r * 1.8, 0.02, r * 1.8, 0.6)
      : shape === 'hex'
        ? new CylinderGeometry(r * 1.06, r * 1.06, 0.02, 6)
        : disc(r, 0.02, 96),
    mat,
  );
  if (shape === 'blob') inlay.scale.set(1.14, 1, 0.9);
  inlay.receiveShadow = true;
  g.add(inlay);
  const hue = new Color().setStyle(tone).getHSL({ h: 0, s: 0, l: 0 }).h * 360;
  if (hue < 70 || hue > 170) {
    g.add(rimDots(shape, radius));
    return g;
  }
  const inside = onTop(shape, radius, 0.3);
  const middle = onTop(shape, radius, radius * 0.24);
  const rng = createRng(`cloud-top:${o.seed}`);
  const meadow = createMeadow({
    inner: radius * 0.6,
    outer: radius * 1.3,
    y: 0,
    tier: o.tier,
    grass: [shift(tone, -0.06, 0.04), shift(tone, -0.1, 0.06), shift(tone, 0.02)],
    flowers: FLOWERS,
    avoid: o.avoid ?? [],
    inside: (x, z) => inside(x, z) && !middle(x, z),
    rand: () => rng.float(),
    still: o.still,
    counts: RIM_COUNTS,
  });
  g.add(meadow.tufts, meadow.flowers);
  return g;
}
