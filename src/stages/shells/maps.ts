/**
 * The shell family's five places (V3 5.2). The shell, the sentence tray and the pearls stay where play needs them.
 *  ① 조개 바위 — flat stones with little clams   ② 하얀 모래밭 — a sandcastle and a bucket
 *  ③ 해초 정원 — sea flowers                     ④ 달빛 동굴 — glowing crystals
 *  ⑤ 진주 궁전 — golden arches with pearls
 */
import { ConeGeometry, CylinderGeometry, Group, Mesh, OctahedronGeometry, TorusGeometry } from 'three/webgpu';
import { bakeParts, markStatic, mergeStatic } from '../../engine/geo/merge';
import { ball, capsule, roundedBox } from '../../engine/geo/shapes';
import { type Life, sway } from '../../engine/life/life';
import { scallop } from '../../engine/life/sea';
import { toyMaterial } from '../../engine/tsl/materials';
import type { ReefLook } from '../_shared/reef';

export interface ShellsLook extends ReefLook {
  shell: string;
  rib: string;
  tray: string;
}

export const SHELLS_LOOKS: readonly ShellsLook[] = [
  {
    shape: 'blob',
    ground: '#f7e2b0',
    corals: ['#ff8fa3', '#ffb35c', '#8fd8c8'],
    fish: ['#ffd23f', '#ff9d4d'],
    shell: '#ffc4d6',
    rib: '#ff9fbb',
    tray: '#8fd8e8',
  },
  {
    shape: 'round',
    ground: '#fbeed2',
    corals: ['#ffb35c', '#7fd0ff', '#ff8fa3'],
    fish: ['#ff9d4d', '#ff7fa8'],
    shell: '#ffd9a0',
    rib: '#ffb765',
    tray: '#ff9fb0',
  },
  {
    shape: 'flower',
    ground: '#cdeccb',
    corals: ['#ff8fc4', '#ffd34d', '#b18cff'],
    fish: ['#ff7fa8', '#ffd23f'],
    shell: '#d9c4ff',
    rib: '#b99bff',
    tray: '#ffd97a',
  },
  {
    shape: 'hex',
    ground: '#c9c6f2',
    corals: ['#b18cff', '#8fd0ff', '#ff9fd0'],
    fish: ['#ffd23f', '#ff9d4d'],
    shell: '#bfe3ff',
    rib: '#8fc4f5',
    tray: '#c9a6ff',
  },
  {
    shape: 'square',
    ground: '#ffd9e2',
    corals: ['#ffd34d', '#ff8fa3', '#7fd8ff'],
    fish: ['#ff9d4d', '#ffd23f'],
    shell: '#fff0d0',
    rib: '#ffd56b',
    tray: '#ff9fc5',
  },
];

const satin = (hex: string) => toyMaterial(hex, { finish: 'satin' });

/** Things beside the shell, left and right; nothing in front of the pearls. */
export function dressShells(map: number, root: Group, life: Life) {
  const still = new Group();
  root.add(still);
  const add = (o: Group | Mesh, x: number, y: number, z: number) => {
    o.position.set(x, y, z);
    o.traverse((c) => {
      c.castShadow = true;
    });
    still.add(o);
    return o;
  };
  [-1, 1].forEach((s, n) => {
    if (map === 0) {
      const stone = new Mesh(ball(0.75, 18), satin('#a9c2cc'));
      stone.scale.set(1.2, 0.45, 0.9);
      add(stone, s * 4.4, 0.1, -1.7);
      const clam = scallop(n ? '#ffe0a8' : '#cfe8ff', n ? '#ffc26b' : '#9fcbf5');
      clam.scale.setScalar(0.75);
      clam.rotation.set(-1.8, s * 0.4, 0);
      // stands beside the batch, so pressing it makes it hop
      const toy = bakeParts(new Group().add(clam));
      toy.position.set(s * 4.4, 0.42, -1.65);
      root.add(toy);
    } else if (map === 1) {
      const g = new Group();
      if (n) {
        const pail = new Mesh(new CylinderGeometry(0.5, 0.38, 0.75, 22), satin('#6fc4ff'));
        pail.position.y = 0.38;
        const lip = new Mesh(new TorusGeometry(0.5, 0.06, 8, 26), satin('#ffffff'));
        lip.rotation.x = Math.PI / 2;
        lip.position.y = 0.75;
        const handle = new Mesh(new TorusGeometry(0.46, 0.04, 8, 24, Math.PI), satin('#ffd34d'));
        handle.position.y = 0.75;
        g.add(pail, lip, handle);
      } else
        for (const [x, h, r] of [
          [-0.55, 0.8, 0.32],
          [0, 1.15, 0.4],
          [0.55, 0.8, 0.32],
        ] as const) {
          const tower = new Mesh(
            new CylinderGeometry(r * 0.86, r, h, 18),
            toyMaterial('#f2cf94', { finish: 'matte' }),
          );
          tower.position.set(x, h / 2, 0);
          const roof = new Mesh(new ConeGeometry(r * 0.95, 0.42, 18), satin('#ff8fa3'));
          roof.position.set(x, h + 0.2, 0);
          g.add(tower, roof);
        }
      add(g, s * 4.4, 0, -1.7);
    } else if (map === 2) {
      for (let k = 0; k < 3; k++) {
        const f = new Group();
        const stem = new Mesh(capsule(0.06, 0.6), satin('#4fbf8a'));
        stem.position.y = 0.36;
        f.add(stem);
        for (let j = 0; j < 7; j++) {
          const a = (j / 7) * Math.PI * 2;
          const petal = new Mesh(capsule(0.07, 0.22), satin(['#ff9fc5', '#ffd166', '#c7a6ff'][k] as string));
          petal.position.set(Math.cos(a) * 0.2, 0.84, Math.sin(a) * 0.2);
          petal.rotation.set(Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7);
          f.add(petal);
        }
        const heart = new Mesh(ball(0.14, 12), satin('#fff4c2'));
        heart.position.y = 0.8;
        f.add(heart);
        f.traverse((c) => {
          c.castShadow = true;
        });
        f.position.set(s * (3.9 + k * 0.55), 0, -2 + (k % 2) * 0.6);
        root.add(bakeParts(f));
        sway(life, [f], 0.08, 0.9 + k * 0.1);
      }
    } else if (map === 3) {
      const tints = ['#a9e0ff', '#d3b8ff', '#ffc4ea'];
      for (let k = 0; k < 3; k++) {
        const h = 0.9 - k * 0.2;
        const gem = new Mesh(
          new OctahedronGeometry(0.34, 0),
          toyMaterial(tints[k] as string, { rimStrength: 0.9 }),
        );
        gem.scale.set(0.8, h * 2, 0.8);
        gem.rotation.z = -s * (k - 1) * 0.3;
        add(gem, s * (4.2 + (k - 1) * 0.5), h * 0.55, -1.8 + (k % 2) * 0.4);
      }
    } else {
      const g = new Group();
      for (const x of [-0.6, 0.6]) {
        const post = new Mesh(roundedBox(0.24, 1.7, 0.24, 0.08), satin('#ffffff'));
        post.position.set(x, 0.85, 0);
        g.add(post);
      }
      const arch = new Mesh(new TorusGeometry(0.6, 0.12, 10, 26, Math.PI), satin('#ffd34d'));
      arch.position.y = 1.7;
      const pearl = new Mesh(ball(0.26, 18), toyMaterial('#fff0f6', { rimStrength: 0.6 }));
      pearl.position.y = 2.45;
      g.add(arch, pearl);
      add(g, s * 4.5, 0, -1.8);
    }
  });
  mergeStatic(markStatic(still), { colors: true });
}
