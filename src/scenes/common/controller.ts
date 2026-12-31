/** A scene controller owns a root group inside the shared RenderWorld for one screen. */
import type { Raycaster } from 'three/webgpu';
import type { ActionSnapshot } from '../../infra/input/input';

export interface PointerInfo {
  type: 'down' | 'move' | 'up';
  raycaster: Raycaster;
  /** Normalised device coords. */
  x: number;
  y: number;
}

export interface SceneController {
  /** `shown`: the real time the picture moves on with this step (a game's rules always take `dt`, D155). */
  update(dt: number, input: ActionSnapshot, shown?: number): void;
  /** A picture between two steps of the rules: move what is seen, judge nothing. */
  between?(shown: number): void;
  /** Hold this scene's clock until its picture is on screen (stages: timers, rivals, fuel). */
  waitsForPicture?: boolean;
  /** Judges nothing, so it moves with the pictures (their real time) instead of in 60 Hz steps (D148). */
  free?: boolean;
  /** Parts still being fetched that belong in the first picture: their shaders are made with the rest. */
  arriving?: Promise<unknown> | null;
  /** Nothing moves that the child is watching closely: a good moment to change the picture quality. */
  calm?(): boolean;
  pointer?(p: PointerInfo): void;
  dispose(): void;
}
