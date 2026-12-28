/** Small helpers the things on the island are put together with. */
import { type Group, Mesh } from 'three/webgpu';
import { toyMaterial } from '../../../engine/tsl/materials';

type Geo = ConstructorParameters<typeof Mesh>[0];
export type Mat = ReturnType<typeof toyMaterial>;
export type V3 = readonly [number, number, number];

/** One look for everything (satin with a bright rim), so each thing is one draw however many colours it has. */
export const satin = (hex: string) => toyMaterial(hex, { finish: 'satin', rimStrength: 0.7 });
export const ONE_LOOK = satin('#ffffff').userData.toyLook as string;
/** The same look under the names of what it stands for: cloth, stone and sand; lamps, water and pearls. */
export const matte = satin;
export const glow = satin;

export function put(g: Group, geo: Geo, mat: Mat, at: V3, turn: V3 = [0, 0, 0], size: V3 | number = 1): Mesh {
  const m = new Mesh(geo, mat);
  m.position.set(...at);
  m.rotation.set(...turn);
  if (typeof size === 'number') m.scale.setScalar(size);
  else m.scale.set(...size);
  m.castShadow = true;
  g.add(m);
  return m;
}
export const HALF = Math.PI / 2;
export const RAINBOW = ['#ff7f9f', '#ffb14d', '#ffd84d', '#7ed98a', '#5fc3ef', '#b79bf2'] as const;
export const tint = (i: number) => RAINBOW[i % RAINBOW.length] as string;
