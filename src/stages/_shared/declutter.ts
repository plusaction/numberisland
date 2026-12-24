/**
 * Number badges that drift over each other (fish swimming past, balloons crossing) become unreadable
 * (D69 graphics audit). Each frame this measures the badges on screen; when two overlap, the higher one
 * floats up just enough to clear the lower one, and eases back down once they part.
 * Decoration only (P5): the badge's tap target is its owner, not the badge.
 */
import { type Camera, type Object3D, Vector3 } from 'three/webgpu';

export interface Tag {
  /** The badge object to move. */
  o: Object3D;
  /** Where it would sit (world). */
  base: Vector3;
  /** World height of the badge (its size × scale). */
  size: number;
  /** Current extra lift (world units, eased). */
  lift: number;
  /** Badge parented to a moving object: place it yourself from the lift (default: world `base` + lift). */
  place?: (lift: number) => void;
}

interface Proj {
  tag: Tag;
  /** Characters on the badge ("12" = 2): a longer number is a wider badge. */
  chars: number;
  /** How much the badge is grown on screen (keepReadable). */
  boost: number;
  x: number;
  y: number;
  h: number;
  want: number;
}

const a = new Vector3();
const b = new Vector3();

/**
 * How far (in badge heights) the back badge must rise to clear the front one (pure). `dx`, `dy` = back
 * centre − front centre on screen, `h` = badge height in the same units. 0 when they do not overlap.
 */
export function clearLift(dx: number, dy: number, h: number, widthRatio = 1.4): number {
  if (Math.abs(dx) >= h * widthRatio * 0.95) return 0;
  if (dy <= -h) return 0;
  // the badge plate is ~1.3× the digit height: clear most of it, not just the digits (scene audit overlaps)
  const need = h * 1.2 - dy;
  return need > 0 ? need / h : 0;
}

export function declutter(tags: readonly Tag[], camera: Camera, aspect: number, dt: number) {
  const ps: Proj[] = [];
  for (const tag of tags) {
    if (!tag.o.visible) {
      tag.lift = 0;
      continue;
    }
    // a NumberLabel may be grown on screen to stay readable (V2 3.1): measure the size it is drawn at
    const label = tag.o as Object3D & { fit?: Object3D; value?: string };
    const boost = label.fit?.scale.x ?? 1;
    a.copy(tag.base).project(camera);
    b.copy(tag.base)
      .setY(tag.base.y + tag.size * boost)
      .project(camera);
    ps.push({
      tag,
      chars: Math.max(1, String(label.value ?? '').length),
      boost,
      x: a.x * aspect,
      y: a.y,
      h: Math.abs(b.y - a.y),
      want: 0,
    });
  }
  // lowest on screen first (on the ground that is also the nearest): it stays, the one above it moves further up.
  // By distance alone, a hooked fish leaping over a far one pressed its badge onto the other's (V3 7.3)
  ps.sort((p, q) => p.y - q.y);
  for (let j = 1; j < ps.length; j++) {
    const back = ps[j] as Proj;
    for (let i = 0; i < j; i++) {
      const front = ps[i] as Proj;
      const h = Math.max(front.h, back.h);
      const frontY = front.y + front.want * front.h;
      const backY = back.y + back.want * back.h;
      // badge width ≈ 0.6 h per digit + the plate's rim; two badges clear when apart by half of each
      const width = Math.max(front.chars, back.chars) * 0.6 + 0.5;
      const up = clearLift(back.x - front.x, backY - frontY, h, width);
      // `up` counts in the taller badge's heights, `want` in the badge's own: a small one behind a big one
      // rose too little (V3 7.1)
      if (up > 0) back.want += (up * h) / Math.max(1e-6, back.h);
    }
  }
  // up at once (a hooked fish darts, V3 7.1), down gently
  const rise = 1 - Math.exp(-dt * 45);
  const sink = 1 - Math.exp(-dt * 12);
  for (const p of ps) {
    const want = Math.min(2, p.want) * p.tag.size * p.boost;
    p.tag.lift += (want - p.tag.lift) * (want > p.tag.lift ? rise : sink);
    if (p.tag.place) p.tag.place(p.tag.lift);
    else p.tag.o.position.set(p.tag.base.x, p.tag.base.y + p.tag.lift, p.tag.base.z);
  }
}
