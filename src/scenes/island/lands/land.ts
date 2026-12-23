/** What an island past the first one brings along (types only, so its parts can all name them). */
import type { Group, Object3D } from 'three/webgpu';
import type { DecorId } from '../../../domain/meta';
import type { StageId } from '../../../domain/stage/types';
import type { Mood } from '../../../engine/world';
import type { Obstacle } from '../wander';

/** Builders of an island's portal models, by game. */
export type PortalModels = Partial<Record<StageId, (g: Group) => void>>;

export interface Decor {
  group: Group;
  /** Optional idle motion. */
  update?(t: number): void;
}

export interface LandOptions {
  portalDegs: readonly number[];
  boatDeg: number;
  /** The low tier keeps fewer moving friends (V3 1.4 draw budget). */
  low: boolean;
  /** Reduced motion: everything stands still. */
  calm: boolean;
  emit(p: { x: number; y: number; z: number }, n: number): void;
}

export interface LandScene {
  /** Added to the island before its still parts are merged. */
  group: Group;
  obstacles: Obstacle[];
  /** Things that float about: they turn see-through in front of a portal or behind the HUD (D68). */
  inTheWay?: Object3D[];
  /** `yaw`: which way the camera looks at the island from (radians round the y axis). */
  update(dt: number, yaw: number): void;
  dispose?(): void;
}

export interface Land {
  models: PortalModels;
  build(o: LandOptions): LandScene;
  /** Its own decorations, if it has any. */
  decor?(id: DecorId, g: Group): Decor;
  /** On the sea bed (V3 5.1): no sea surface, no mirror; this light and mist instead of the sky's hour. */
  underwater?: Mood;
  /** Colours of the meadow's tufts (else the first island's green). */
  grass?: readonly string[];
  /** The tree's trunk (else wood). */
  trunk?: string;
  /** What waits outside to sail away in (else the sailing boat); its nose along +Z. */
  boat?(): Group;
  /** One pedestal colour per portal, in portal order (else the zone's colour). */
  pedestals?: readonly string[];
}
