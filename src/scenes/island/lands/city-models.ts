/** Portal models of the cloud city's four games (loaded with the island). */
import { ConeGeometry, CylinderGeometry, type Group } from 'three/webgpu';
import { ball, roundedBox } from '../../../engine/geo/shapes';
import { kangaroo } from '../../../engine/life/kangaroo';
import { PALETTE } from '../../../engine/palette';
import { GOLD, part } from '../portal-parts';
import type { PortalModels } from './land';

/** 🏢 숫자 엘리베이터: a little toy tower with lift doors, a floor display and ▲▼ buttons. */
function elevator(g: Group) {
  part(g, roundedBox(0.9, 0.08, 0.7, 0.03), '#e9edf5', { at: [0, 0.04, 0] });
  part(g, roundedBox(0.66, 1.15, 0.5, 0.06), '#7fd3f0', { at: [0, 0.65, -0.05] });
  // floors (stripes) and windows up the tower
  for (let i = 0; i < 3; i++)
    part(g, roundedBox(0.7, 0.04, 0.54, 0.015), PALETTE.white, { at: [0, 0.42 + i * 0.32, -0.05] });
  // lift doors with a gap, a frame and the floor display above them
  part(g, roundedBox(0.44, 0.56, 0.04, 0.02), '#ffd84d', { at: [0, 0.4, 0.21] });
  part(g, roundedBox(0.19, 0.5, 0.03, 0.015), '#e9edf5', { at: [-0.1, 0.38, 0.235] });
  part(g, roundedBox(0.19, 0.5, 0.03, 0.015), '#e9edf5', { at: [0.1, 0.38, 0.235] });
  part(g, roundedBox(0.3, 0.12, 0.03, 0.02), '#ff8fa3', { at: [0, 0.78, 0.22] });
  // ▲▼ buttons beside the doors
  part(g, new ConeGeometry(0.05, 0.08, 3), '#8ee6a8', { at: [0.29, 0.5, 0.22], rot: [Math.PI / 2, 0, 0] });
  part(g, new ConeGeometry(0.05, 0.08, 3), '#ff8fa3', { at: [0.29, 0.36, 0.22], rot: [-Math.PI / 2, 0, 0] });
  // roof with a little flag
  part(g, new ConeGeometry(0.46, 0.3, 4), '#9f8cff', { at: [0, 1.38, -0.05], rot: [0, Math.PI / 4, 0] });
  part(g, roundedBox(0.03, 0.3, 0.03, 0.01), PALETTE.white, { at: [0, 1.65, -0.05] });
  part(g, roundedBox(0.18, 0.1, 0.02, 0.01), '#ffd84d', { at: [0.1, 1.74, -0.05] });
}

/** 💰 동전 시장: a striped market stall with a coin tray and a stack of big gold coins. */
function coins(g: Group) {
  part(g, roundedBox(0.95, 0.08, 0.7, 0.03), '#e9edf5', { at: [0, 0.04, 0] });
  // counter
  part(g, roundedBox(0.86, 0.42, 0.42, 0.06), '#ffb38a', { at: [0, 0.29, 0.02] });
  part(g, roundedBox(0.9, 0.05, 0.46, 0.02), PALETTE.white, { at: [0, 0.52, 0.02] });
  // posts and a striped awning
  for (const x of [-0.4, 0.4])
    part(g, roundedBox(0.05, 0.75, 0.05, 0.02), PALETTE.white, { at: [x, 0.88, -0.15] });
  for (let i = 0; i < 5; i++)
    part(g, roundedBox(0.19, 0.05, 0.5, 0.02), i % 2 ? PALETTE.white : '#ff8fa3', {
      at: [-0.38 + i * 0.19, 1.3, 0.0],
      rot: [0.35, 0, 0],
    });
  // coins: a stack and one standing up
  for (let i = 0; i < 4; i++)
    part(g, new CylinderGeometry(0.11, 0.11, 0.035, 20), GOLD, { at: [-0.2, 0.57 + i * 0.04, 0.05] });
  part(g, new CylinderGeometry(0.15, 0.15, 0.04, 24), '#ffd84d', {
    at: [0.15, 0.7, 0.05],
    rot: [Math.PI / 2, 0, 0],
  });
  part(g, new CylinderGeometry(0.08, 0.08, 0.045, 18), '#e9edf5', {
    at: [0.15, 0.7, 0.06],
    rot: [Math.PI / 2, 0, 0],
  });
}

/** 🦘 캥거루 뛰어 세기: a number-line path of stepping stones with hop arcs and the kangaroo mid-path. */
function kangarooPortal(g: Group) {
  part(g, roundedBox(1.0, 0.08, 0.6, 0.03), '#bfe6a8', { at: [0, 0.04, 0] });
  // the number line: a white strip with stones and tick posts
  part(g, roundedBox(1.0, 0.03, 0.12, 0.01), PALETTE.white, { at: [0, 0.095, 0.12] });
  for (let i = 0; i < 4; i++) {
    part(g, new CylinderGeometry(0.08, 0.09, 0.05, 16), i === 3 ? '#ffd84d' : '#e9edf5', {
      at: [-0.39 + i * 0.26, 0.12, 0.12],
    });
    // hop arcs: three dots each
    if (i < 3)
      for (let k = 1; k < 4; k++)
        part(g, ball(0.022, 6), '#ff8fbf', {
          at: [-0.39 + i * 0.26 + k * 0.065, 0.16 + Math.sin((k / 4) * Math.PI) * 0.16, 0.12],
        });
  }
  const roo = kangaroo(0.62);
  roo.position.set(0.13, 0.14, -0.08);
  g.add(roo);
}

/** 📦 택배 배달: a toy delivery van with a parcel box on the back and two parcels waiting beside it. */
function parcelPortal(g: Group) {
  part(g, roundedBox(1.0, 0.08, 0.66, 0.03), '#e9edf5', { at: [0, 0.04, 0] });
  // the van: cargo box, cab, windscreen, wheels
  part(g, roundedBox(0.52, 0.42, 0.4, 0.06), PALETTE.white, { at: [-0.12, 0.38, -0.05] });
  part(g, roundedBox(0.26, 0.3, 0.38, 0.06), '#7fc8ff', { at: [0.27, 0.32, -0.05] });
  part(g, roundedBox(0.04, 0.14, 0.3, 0.02), '#dff6ff', { at: [0.4, 0.38, -0.05] });
  part(g, roundedBox(0.2, 0.2, 0.02, 0.02), '#ffb36b', { at: [-0.12, 0.4, 0.15] });
  for (const x of [-0.24, 0.24])
    for (const z of [-0.24, 0.14])
      part(g, new CylinderGeometry(0.08, 0.08, 0.06, 14), '#c9d2e3', {
        at: [x, 0.16, z],
        rot: [Math.PI / 2, 0, 0],
      });
  // parcels with a ribbon
  for (const [x, z, s, c] of [
    [0.3, 0.24, 0.16, '#ffd27a'],
    [0.08, 0.26, 0.12, '#ff9fb8'],
  ] as const) {
    part(g, roundedBox(s, s, s, 0.02), c, { at: [x, 0.08 + s / 2, z] });
    part(g, roundedBox(s + 0.01, 0.025, s * 0.3, 0.008), PALETTE.white, { at: [x, 0.08 + s / 2, z] });
  }
}

export const CITY_MODELS: PortalModels = { elevator, coins, kangaroo: kangarooPortal, parcel: parcelPortal };
