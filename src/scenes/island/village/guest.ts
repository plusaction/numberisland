/**
 * A monster-dex guest standing on the island (v4.0): the same shape data the dex card is drawn from
 * (`domain/dex/shapes.ts`), given depth — so a friend met on the island is plainly the one on its card.
 */
import { ConeGeometry, CylinderGeometry, Group, Mesh, Vector3 } from 'three/webgpu';
import { dexColors } from '../../../domain/dex/colors';
import type { DexEntry } from '../../../domain/dex/dex';
import { lookShapes, type Shape } from '../../../domain/dex/shapes';
import { Spring } from '../../../engine/fx/juice';
import { bakeParts } from '../../../engine/geo/merge';
import { ball, capsule, roundedBox } from '../../../engine/geo/shapes';
import { PALETTE } from '../../../engine/palette';
import { toyMaterial } from '../../../engine/tsl/materials';

/** The dex frame is about 3 high: this makes a guest a little smaller than the child's own friend. */
const SCALE = 0.56;

export interface Guest {
  group: Group;
  /** Height of the top of its head (world units). */
  tall: number;
  /** One happy jump. */
  hop(): void;
  /** Turns to face this point (world, on the ground). */
  face(x: number, z: number): void;
  /** `lively`: 0 stands, 1 asks for something, 2 dances. */
  update(dt: number, t: number, lively: 0 | 1 | 2, calm: boolean): void;
}

type Ellipse = Extract<Shape, { kind: 'ellipse' }>;
/** How deep a rounded part is. */
const depthOf = (s: Ellipse) =>
  s.part === 'body' && s.rx > 0.4
    ? Math.min(s.rx, Math.max(s.ry, s.rx * 0.66)) * 0.92
    : Math.min(s.rx, s.ry) * 0.9;

export function createGuest(entry: DexEntry): Guest {
  const { body, accent } = dexColors(entry);
  const paint = {
    body: toyMaterial(body),
    accent: toyMaterial(accent),
    eye: toyMaterial(PALETTE.white),
    pupil: toyMaterial(PALETTE.ink),
    cheek: toyMaterial('#ff9fb8'),
    mouth: toyMaterial('#c9506e'),
  } as const;
  const shapes = lookShapes(entry.look);
  const bulks = shapes.filter((s): s is Ellipse => s.kind === 'ellipse' && s.part === 'body' && s.rx > 0.4);
  const boxy = entry.look.body === 'box';
  /** How far the body's front bulges at (x, y): the face lies on it. */
  const front = (x: number, y: number) =>
    Math.max(
      boxy ? 0.56 : 0.1,
      ...bulks.map((b) => {
        const k = 1 - ((x - b.cx) / b.rx) ** 2 - ((y - b.cy) / b.ry) ** 2;
        return k > 0 ? depthOf(b) * Math.sqrt(k) : 0;
      }),
    );
  const model = new Group();
  let top = 0;
  for (const s of shapes) {
    let m: Mesh;
    if (s.kind === 'ellipse') {
      m = new Mesh(ball(1, s.rx > 0.4 ? 32 : 16), paint[s.part]);
      m.scale.set(s.rx, s.ry, depthOf(s));
      m.position.set(s.cx, s.cy, 0);
      m.rotation.z = s.rot ?? 0;
      const onFace = s.part !== 'body' && s.part !== 'accent';
      if (onFace) {
        m.scale.z = s.rx * 0.45;
        m.position.z = front(s.cx, s.cy) + (s.part === 'pupil' ? s.rx * 0.55 : 0);
      } else if (s.rx < 0.4) m.position.z = s.cy < 0.12 ? 0.18 : s.part === 'accent' ? -0.12 : 0;
      top = Math.max(top, s.cy + Math.max(s.rx * Math.abs(Math.sin(s.rot ?? 0)), s.ry));
    } else {
      const ys = s.pts.map((p) => p[1]);
      top = Math.max(top, ...ys);
      if (s.pts.length > 4) {
        // the box body
        m = new Mesh(roundedBox(1.4, 1.26, 1.12, 0.22), paint[s.part]);
        m.position.y = 0.67;
      } else {
        const [a, b, c] = s.pts as readonly [
          readonly [number, number],
          readonly [number, number],
          readonly [number, number],
        ];
        const d = s.pts[3] ?? c;
        const foot = new Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0);
        const tip = new Vector3((c[0] + d[0]) / 2, (c[1] + d[1]) / 2, 0);
        const wide = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2;
        const long = foot.distanceTo(tip);
        // four corners: a drop's peak (wide) or an antenna's stalk (thin); three: a horn, an ear, a fin
        const geo =
          s.pts.length === 3
            ? new ConeGeometry(wide, long, 14)
            : wide > 0.2
              ? new CylinderGeometry(0.07, wide, long, 24)
              : capsule(Math.max(0.035, wide), long);
        m = new Mesh(geo, paint[s.part]);
        m.position.copy(foot).add(tip).multiplyScalar(0.5);
        m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), tip.sub(foot).normalize());
        if (s.pts.length === 3 && Math.abs(foot.x) > 0.4) m.scale.z = 0.4; // a fin is flat
      }
    }
    m.castShadow = s.part === 'body';
    model.add(m);
  }
  bakeParts(model);
  model.scale.setScalar(SCALE);
  const group = new Group();
  group.name = `guest-${entry.id}`;
  group.add(model);
  const squash = new Spring(0, 170, 9);
  let jump = 1;
  let want = 0;
  let wait = 0.6 + entry.index * 0.13;
  const phase = entry.index * 1.7;
  const hop = () => {
    jump = 0;
    squash.impulse(3);
  };
  return {
    group,
    tall: top * SCALE,
    hop,
    face(x, z) {
      want = Math.atan2(x - group.position.x, z - group.position.z);
    },
    update(dt, t, lively, calm) {
      const turn = Math.atan2(Math.sin(want - group.rotation.y), Math.cos(want - group.rotation.y));
      group.rotation.y += turn * (1 - Math.exp(-dt * 6));
      const s = squash.update(dt);
      if (calm) return;
      if (jump < 1) {
        jump = Math.min(1, jump + dt * 2.2);
        if (jump === 1) squash.impulse(-2.4);
      } else if (lively) {
        wait -= dt;
        if (wait <= 0) {
          hop();
          wait = lively === 2 ? 0.25 : 2.6;
        }
      }
      const breathe = Math.sin(t * 2.2 + phase) * 0.02;
      model.position.y = Math.sin(jump * Math.PI) * (lively === 2 ? 0.45 : 0.32);
      model.scale.set(
        SCALE * (1 - s * 0.1 - breathe),
        SCALE * (1 + s * 0.16 + breathe),
        SCALE * (1 - s * 0.1 - breathe),
      );
      model.rotation.z = lively === 2 ? Math.sin(t * 5 + phase) * 0.16 : 0;
    },
  };
}
