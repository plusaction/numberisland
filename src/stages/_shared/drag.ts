/**
 * V3.1 2.1 — one way to drag a toy for every stage. Press on it and it follows the pointer over a plane; let go
 * near where it belongs and it is played, anywhere else it goes home and nothing counts as wrong. A press
 * without a drag is a plain click, which plays it too: every stage stays playable by clicking alone.
 */
import { type Mesh, Plane, type Raycaster, Vector3 } from 'three/webgpu';
import type { PointerInfo } from '../../scenes/common/controller';
import { hitId } from './diorama';
import { setPreview } from './press-preview';

/** How far (NDC, half a screen = 1) the pointer must travel before a press is a drag: 20 px on an 800 px screen, so
 * a small hand that trembles while it clicks still clicks. */
export const DRAG_NDC = 0.05;

export type Drop = 'click' | 'drop' | 'miss';

/** What letting go means. Pure (unit-tested). */
export function dropKind(travel: number, distance: number, reach: number): Drop {
  if (travel < DRAG_NDC) return 'click';
  return distance <= reach ? 'drop' : 'miss';
}

export interface HandKit {
  /** The toy in the hand, and whether it has left its place (a press alone does not lift it). */
  readonly held: number | null;
  readonly moved: boolean;
  /** Where the hand is (in the plane, world space). */
  readonly at: Vector3;
  /** Feed every pointer event; returns what was let go, and whether it was only a click. */
  pointer(p: PointerInfo, active: boolean): { id: number; travel: number } | null;
  /** Forget the hand (a new puzzle, the phase moved on). */
  cancel(): void;
}

/** A hand that holds one toy and moves over a plane: the part every gesture shares (drag, pull, turn). */
export function handKit(opts: {
  proxies: readonly Mesh[];
  /** The plane the hand moves in: a point on it, facing the camera or up. */
  plane: () => { normal: Vector3; point: Vector3 };
  onGrab?: ((id: number) => void) | undefined;
}): HandKit {
  const plane = new Plane();
  const at = new Vector3();
  const from = { x: 0, y: 0 };
  let held: number | null = null;
  let travel = 0;
  let started = false;
  const follow = (ray: Raycaster) => {
    const { normal, point } = opts.plane();
    plane.setFromNormalAndCoplanarPoint(normal, point);
    ray.ray.intersectPlane(plane, at);
  };
  const cancel = () => {
    held = null;
    travel = 0;
    started = false;
  };
  return {
    get held() {
      return held;
    },
    get moved() {
      return held !== null && travel >= DRAG_NDC;
    },
    at,
    pointer(p, active) {
      if (!active) {
        cancel();
        return null;
      }
      if (p.type === 'down') {
        cancel();
        held = hitId(opts.proxies as Mesh[], p.raycaster);
        if (held === null) return null;
        follow(p.raycaster);
        opts.onGrab?.(held);
        return null;
      }
      if (held === null) return null;
      if (p.type === 'move') {
        // measured from the first move, not from the press: a press beside the toy is pulled onto it (magnet)
        if (!started) {
          started = true;
          from.x = p.x;
          from.y = p.y;
        }
        travel = Math.max(travel, Math.hypot(p.x - from.x, p.y - from.y));
        // the toy itself is in sight now: the big number of the press would stay behind where it was picked up
        if (travel >= DRAG_NDC) setPreview(null);
        follow(p.raycaster);
        return null;
      }
      const out = { id: held, travel };
      if (travel >= DRAG_NDC) follow(p.raycaster);
      cancel();
      return out;
    },
    cancel,
  };
}

export interface DragKit extends Omit<HandKit, 'pointer'> {
  /** The hand is close enough to drop it now. */
  readonly near: boolean;
  /** Feed every pointer event; returns the toy to play when it was clicked or dropped in place. */
  pointer(p: PointerInfo, active: boolean): { id: number; how: Drop } | null;
}

export function dragKit(opts: {
  proxies: readonly Mesh[];
  plane: () => { normal: Vector3; point: Vector3 };
  /** Where the toy belongs (world space), and how near counts as there. */
  goal: (id: number) => Vector3;
  reach: number;
  onGrab?: (id: number) => void;
}): DragKit {
  const hand = handKit(opts);
  return {
    get held() {
      return hand.held;
    },
    get moved() {
      return hand.moved;
    },
    at: hand.at,
    get near() {
      return hand.held !== null && hand.at.distanceTo(opts.goal(hand.held)) <= opts.reach;
    },
    pointer(p, active) {
      const up = hand.pointer(p, active);
      return up && { id: up.id, how: dropKind(up.travel, hand.at.distanceTo(opts.goal(up.id)), opts.reach) };
    },
    cancel: hand.cancel,
  };
}
