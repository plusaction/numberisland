/** Portal models of the coral village's four games (loaded with the island). */
import { CylinderGeometry, type Group, TorusGeometry } from 'three/webgpu';
import { markStatic } from '../../../engine/geo/merge';
import { ball, disc, roundedBox } from '../../../engine/geo/shapes';
import { octopus, reefFish, scallop, submarine } from '../../../engine/life/sea';
import { PALETTE } from '../../../engine/palette';
import { GOLD, part } from '../portal-parts';
import type { PortalModels } from './land';

/** A ready-made toy, standing still on the pedestal: it merges with the rest. */
function stand(g: Group, toy: Group, at: [number, number, number], yaw = 0) {
  toy.position.set(...at);
  toy.rotation.y = yaw;
  g.add(markStatic(toy));
}

/** 🐙 문어 계산대: an octopus behind a counter with three baskets and a till. */
function octopusShop(g: Group) {
  part(g, roundedBox(1.0, 0.08, 0.72, 0.03), '#e9edf5', { at: [0, 0.04, 0] });
  stand(g, octopus(0.95), [0, 0.18, -0.12]);
  part(g, roundedBox(0.96, 0.28, 0.24, 0.05), '#8fd8e8', { at: [0, 0.22, 0.28] });
  part(g, roundedBox(1.0, 0.05, 0.3, 0.02), PALETTE.white, { at: [0, 0.38, 0.28] });
  for (const [x, c] of [
    [-0.32, '#ffd166'],
    [0, '#ff9fb8'],
    [0.32, '#8ee6a8'],
  ] as const) {
    part(g, new CylinderGeometry(0.115, 0.085, 0.12, 16), c, { at: [x, 0.46, 0.28] });
    part(g, new TorusGeometry(0.1, 0.016, 8, 18), PALETTE.white, { at: [x, 0.52, 0.28], rot: [0, 0, 0] });
  }
}

/** 🐚 조개 가족: a wide-open scallop with three pearls in it. */
function shellFamily(g: Group) {
  part(g, disc(0.62, 0.08, 32), '#fff0d0', { at: [0, 0.04, 0] });
  const low = scallop();
  low.scale.setScalar(0.78);
  stand(g, low, [0, 0.16, -0.36]);
  const top = scallop('#ffd3e2', '#ffa9c4');
  top.scale.setScalar(0.78);
  top.position.set(0, 0.2, -0.38);
  top.rotation.x = -1.25;
  g.add(markStatic(top));
  for (const [x, z, r] of [
    [-0.2, 0.0, 0.12],
    [0.2, 0.0, 0.12],
    [0, 0.2, 0.15],
  ] as const)
    part(g, ball(r, 18), '#ffffff', { at: [x, 0.24 + r * 0.6, z] });
}

/** 🐠 물고기 떼 길: a school swimming through a ring of coral. */
function shoalRing(g: Group) {
  part(g, disc(0.6, 0.08, 32), '#d9f3ff', { at: [0, 0.04, 0] });
  part(g, new TorusGeometry(0.46, 0.09, 12, 36), '#ff8fa3', { at: [0, 0.62, -0.12] });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    part(g, ball(0.055, 10), i % 2 ? '#ffd166' : PALETTE.white, {
      at: [Math.cos(a) * 0.46, 0.62 + Math.sin(a) * 0.46, -0.03],
    });
  }
  for (const [x, y, z, s, c] of [
    [0, 0.62, 0.22, 1, '#ff9d4d'],
    [-0.22, 0.46, 0.02, 0.75, '#ffd23f'],
    [0.23, 0.78, 0.0, 0.75, '#ff7fa8'],
  ] as const)
    stand(g, reefFish(s, c, c === '#ffd23f' ? '#5fb8ff' : '#fff6e6'), [x, y, z], 0.6);
}

/** 🤿 잠수함 깊이: a submarine beside a depth pole with bright marks. */
function submarinePortal(g: Group) {
  part(g, disc(0.66, 0.08, 32), '#bfe9f7', { at: [0, 0.04, 0] });
  stand(g, submarine(0.62), [0.06, 0.58, 0.02], 1.05);
  part(g, new CylinderGeometry(0.07, 0.07, 1.2, 16), PALETTE.white, { at: [-0.5, 0.66, -0.2] });
  for (let i = 0; i < 4; i++)
    part(g, new CylinderGeometry(0.078, 0.078, 0.13, 16), i % 2 ? '#4fc3ff' : '#ff7f6b', {
      at: [-0.5, 0.26 + i * 0.29, -0.2],
    });
  part(g, ball(0.1, 14), GOLD, { at: [-0.5, 1.32, -0.2] });
}

export const CORAL_MODELS: PortalModels = {
  octopus: octopusShop,
  shells: shellFamily,
  shoal: shoalRing,
  submarine: submarinePortal,
};
