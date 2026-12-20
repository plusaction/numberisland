/** A scene controller owns a root group inside the shared RenderWorld for one screen. */
import type { Raycaster } from 'three/webgpu';
import type { Player } from '../../infra/input/actions';
import type { ActionSnapshot } from '../../infra/input/input';

export interface PointerInfo {
  type: 'down' | 'move' | 'up';
  raycaster: Raycaster;
  /** Normalised device coords. */
  x: number;
  y: number;
  /** Whose finger: always P1 alone; with `splitTouch` the left half of the screen is P1, the right P2. */
  player: Player;
}

export interface SceneController {
  update(dt: number, input: ActionSnapshot): void;
  /** Hold this scene's clock until its picture is on screen (stages: timers, rivals, fuel). */
  waitsForPicture?: boolean;
  pointer?(p: PointerInfo): void;
  /** Two players at once (V3 2.1): one finger per half of the screen instead of one finger in all. */
  splitTouch?: boolean;
  dispose(): void;
}
