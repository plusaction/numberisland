/**
 * 💰 동전 시장 diorama (V2 7.4): a striped market stall with a cat shopkeeper, the goods with price tags,
 * and a wooden tray on the counter holding one stack per coin kind (1000 · 100 · 10 · 1) with the running
 * total in front. Below lie the coins: pick one up and drop it on the tray, or pick one off a stack and drop it
 * anywhere else to take it out (V3.1 2.5); a click does the same without the way in between.
 * When ten coins of a kind pile up the cat sweeps them away and drops one bigger coin (sparkle + "짤랑"),
 * and the other way round. Paying right: the cat wraps the goods and the till rings; wrong: the cat counts
 * the tray and slides it back. Every coin carries its number, never colour alone (P9).
 */
import { CylinderGeometry, Group, Mesh, Vector3 } from 'three/webgpu';
import { HitStop, Spring, squashScale } from '../../engine/fx/juice';
import { ball, roundedBox } from '../../engine/geo/shapes';
import { sittingCat } from '../../engine/life/critters';
import { NumberLabel } from '../../engine/numbers/number-label';
import { placeColor } from '../../engine/palette';
import { toyMaterial } from '../../engine/tsl/materials';
import type { RenderWorld } from '../../engine/world';
import { audio } from '../../infra/audio/audio';
import type { PointerInfo } from '../../scenes/common/controller';
import { cloudTop } from '../_shared/cloud-top';
import {
  boxPoints,
  disposeTree,
  fitCameraToPoints,
  hitBox,
  hitCylinder,
  mapDiorama,
  stageCamera,
} from '../_shared/diorama';
import { DRAG_NDC, handKit } from '../_shared/drag';
import { celebrate } from '../_shared/fx';
import { juiceKit } from '../_shared/juice-kit';
import type { StageCtx, StageScene } from '../_shared/module';
import { startStageMap } from '../_shared/stagemap';
import { COINS_LOOKS, COINS_MOODS, dressCoins } from './maps';
import {
  type CoinPuzzle,
  type CoinsAction,
  type CoinsState,
  coinKeys,
  OOPS_TICKS,
  PAID_TICKS,
  trayValue,
} from './rules';

/** Coin colours per kind (each also carries its number, so colour is never the only cue). */
/** Coins wear a light tint of their place colour (1 green · 10 blue · 100 purple · 1000 gold, V2 art review). */
const COIN_COLOR: Record<number, string> = { 1000: '#ffd84d', 100: '#c9a6ff', 10: '#9fc2ff', 1: '#9fe6b4' };
const COIN_R: Record<number, number> = { 1000: 0.4, 100: 0.37, 10: 0.34, 1: 0.3 };

/** `screenPos` id of the tray (where the tutorial hand drops the coin). */
export const TRAY = 900;
/** Where three and four stacks stand on the tray, and how far its number stands beside each: "1000" is wide. */
const SPOTS: Readonly<Record<number, readonly (readonly [number, number])[]>> = {
  3: [
    [-0.9, 0],
    [0.07, 0],
    [0.88, 0],
  ],
  4: [
    [-1.2, -0.22],
    [-0.12, -0.03],
    [0.75, 0.1],
    [1.4, 0.18],
  ],
};

interface KeyView {
  id: number;
  group: Group;
  label: NumberLabel;
  pulse: number;
}

interface StackView {
  coin: number;
  group: Group;
  discs: Mesh[];
  label: NumberLabel;
}

function goods(color: string): Group {
  const g = new Group();
  const box = new Mesh(roundedBox(0.7, 0.5, 0.5, 0.12), toyMaterial(color));
  box.position.y = 0.25;
  const bow = new Mesh(ball(0.12, 10), toyMaterial('#ffffff'));
  bow.position.y = 0.55;
  g.add(box, bow);
  return g;
}

export function createCoinsScene(world: RenderWorld, ctx: StageCtx): StageScene<CoinsState, CoinsAction> {
  const root = new Group();
  root.name = 'stage-coins';
  world.scene.add(root);
  const CAM_H = 8;
  const CAM_D = 11.5;
  stageCamera(world, CAM_D, CAM_H, 40, 0.8);
  const juice = juiceKit(ctx, world.camera);
  const env = startStageMap(world, root, ctx, COINS_MOODS, null, true);
  const look = COINS_LOOKS[env.map] as (typeof COINS_LOOKS)[number];
  root.add(mapDiorama(look.shape, look.ground, 7, undefined, 'cloud'));
  root.add(
    cloudTop(look.shape, look.ground, 7, {
      tier: world.tier,
      seed: `coins:${env.map}`,
      still: ctx.reducedMotion,
      life: env.life,
    }),
  );
  dressCoins(env.map, root, env.life);

  // ── the stall: counter, posts, a striped awning, the cat behind the counter
  const stall = new Group();
  stall.position.set(0, 0, -1.6);
  root.add(stall);
  const counter = new Mesh(roundedBox(5.2, 1.0, 1.4, 0.14), toyMaterial(look.counter));
  counter.position.y = 0.5;
  counter.castShadow = true;
  counter.receiveShadow = true;
  stall.add(counter);
  const top = new Mesh(roundedBox(5.4, 0.1, 1.6, 0.05), toyMaterial('#fffaf0', { finish: 'satin' }));
  top.position.y = 1.05;
  top.receiveShadow = true;
  stall.add(top);
  for (const x of [-2.55, 2.55]) {
    const post = new Mesh(roundedBox(0.16, 2.6, 0.16, 0.06), toyMaterial('#ffffff'));
    post.position.set(x, 2.3, -0.6);
    stall.add(post);
  }
  for (let i = 0; i < 7; i++) {
    const stripe = new Mesh(roundedBox(0.76, 0.1, 1.4, 0.04), toyMaterial(i % 2 ? '#ffffff' : look.stripe));
    stripe.position.set(-2.28 + i * 0.76, 3.55, -0.2);
    stripe.rotation.x = 0.3;
    stripe.castShadow = false; // its shade on the counter would hide the coins
    stall.add(stripe);
  }
  // the shopkeeper sits behind the tray, facing the child
  const KEEPER = 1.6;
  const keeper = sittingCat(KEEPER, '#ffc27a');
  keeper.position.set(0, 1.1, -0.62);
  stall.add(keeper);
  const keeperSpring = new Spring(0, 240, 11);
  // a wrong tray: a coin plops onto the cat's head and it tries to balance it (V3 7.3 — a miss is a joke)
  const hat = new Mesh(
    new CylinderGeometry(0.21, 0.21, 0.06, 24),
    toyMaterial('#ffcf3f', { rimStrength: 0.8 }),
  );
  hat.visible = false;
  keeper.add(hat);
  // goods on the counter, each with its price tag
  const leftGoods = goods('#ff8fbf');
  leftGoods.position.set(-1.95, 1.1, 0.1);
  const rightGoods = goods('#8ee6a8');
  rightGoods.position.set(1.95, 1.1, 0.1);
  // a purse: "the money I have" (change and what-is-missing puzzles), in place of the left goods
  const purse = new Group();
  {
    const bag = new Mesh(roundedBox(0.7, 0.5, 0.36, 0.16), toyMaterial('#ffb3d1'));
    bag.position.y = 0.25;
    const clasp = new Mesh(roundedBox(0.5, 0.08, 0.4, 0.04), toyMaterial('#ffd84d', { rimStrength: 0.4 }));
    clasp.position.y = 0.52;
    const coin = new Mesh(new CylinderGeometry(0.15, 0.15, 0.05, 18), toyMaterial('#ffd84d'));
    coin.rotation.x = Math.PI / 2;
    coin.position.set(0, 0.27, 0.19);
    purse.add(bag, clasp, coin);
  }
  purse.position.set(-1.95, 1.1, 0.1);
  stall.add(leftGoods, rightGoods, purse);
  const tagA = new NumberLabel(0, { size: 0.7, placeColors: true });
  tagA.position.set(-1.95, 2.0, 0.3);
  const tagB = new NumberLabel(0, { size: 0.7, placeColors: true });
  tagB.position.set(1.95, 2.0, 0.3);
  stall.add(tagA, tagB);

  // ── the tray with its coin stacks and the running total
  const tray = new Group();
  tray.position.set(0, 1.1, 0.25);
  stall.add(tray);
  const board = new Mesh(roundedBox(2.7, 0.1, 1.0, 0.05), toyMaterial('#e8b07a', { finish: 'matte' }));
  board.position.y = 0.05;
  tray.add(board);
  // the running total is the shop's sign on the awning; the counter's front names the stack above each number
  const total = new NumberLabel(0, { size: 0.72, placeColors: true });
  total.position.set(0, 3.42, 0.75);
  stall.add(total);
  let signFor: CoinPuzzle | null = null;
  let signFrom = 0;
  let stacks: StackView[] = [];
  let wide = 1; // the tray grows for the four coins of a four-digit number

  // ── the coin keys on the table in front
  const panel = new Group();
  panel.position.set(0, 0, 2.3);
  root.add(panel);
  const keyViews = new Map<number, KeyView>();
  const proxies: Mesh[] = [];

  // the coin in the hand
  const carried = new Group();
  const carriedDisc = new Mesh(new CylinderGeometry(0.42, 0.42, 0.14, 26), toyMaterial('#ffd84d'));
  carriedDisc.rotation.x = 0.5;
  carriedDisc.castShadow = true;
  const carriedLabel = new NumberLabel(10, { size: 0.5, tint: placeColor(10), placeColors: false });
  carriedLabel.centreOn(0, 0, 0, 0.45);
  carried.add(carriedDisc, carriedLabel);
  carried.visible = false;
  root.add(carried);
  const towards = new Vector3();
  const trayAt = new Vector3();
  const hand = handKit({
    proxies,
    // facing the camera, through the tray: the coin stays under the pointer wherever it goes
    plane: () => ({
      normal: world.camera.getWorldDirection(towards).negate(),
      point: tray.getWorldPosition(trayAt),
    }),
    onGrab: () => audio.play('ui.tap'),
  });
  /** The hand is over the tray. */
  const overTray = () => {
    tray.getWorldPosition(trayAt);
    return Math.abs(hand.at.x - trayAt.x) < 1.7 && Math.abs(hand.at.y - trayAt.y - 0.2) < 0.95;
  };

  const hitStop = new HitStop();
  let puzzleRef: CoinPuzzle | null = null;
  let tall: boolean | null = null;
  let cursorId: number | null = null;
  let glowId: number | null = null;
  let t = 0;
  const tmp = new Vector3();

  const build = (p: CoinPuzzle) => {
    for (const g of [...panel.children]) disposeTree(g);
    for (const s of stacks) disposeTree(s.group);
    keyViews.clear();
    stacks = [];
    proxies.length = 0;
    const n = p.coins.length;
    wide = n > 3 ? 1.22 : 1;
    for (const o of [rightGoods, tagB]) o.position.x = n > 3 ? 2.15 : 1.95;
    for (const o of [leftGoods, purse, tagA]) o.position.x = n > 3 ? -2.15 : -1.95;
    // stacks on the tray, biggest coin on the left (like the digits of the number)
    stacks = p.coins.map((coin, i) => {
      const g = new Group();
      const [at, tagAt] = SPOTS[n]?.[i] ?? [(i - (n - 1) / 2) * 1.05, 0];
      g.position.set(at, 0.1, 0);
      tray.add(g);
      const discs: Mesh[] = [];
      for (let k = 0; k < 9; k++) {
        const d = new Mesh(
          new CylinderGeometry(COIN_R[coin] ?? 0.25, COIN_R[coin] ?? 0.25, 0.09, 24),
          toyMaterial(COIN_COLOR[coin] ?? '#ffd84d', { rimStrength: 0.3 }),
        );
        d.position.y = 0.05 + k * 0.1;
        d.castShadow = true;
        d.visible = false;
        g.add(d);
        discs.push(d);
      }
      const label = new NumberLabel(coin, {
        size: n > 2 ? 0.46 : 0.58,
        tint: placeColor(coin),
        placeColors: false,
      });
      label.position.set(tagAt, -0.68, 0.56); // on the counter's front: the coins stay in sight, to be picked up
      g.add(label);
      return { coin, group: g, discs, label };
    });
    // the coins to put in lie in front; the same kind is taken out at its stack on the tray
    coinKeys(p).forEach((k, i) => {
      const stack = k.dir < 0 ? stacks[p.coins.indexOf(k.coin)] : undefined;
      if (stack) {
        // the stack and its number below
        const spot = hitBox(
          n > 2 ? ([0.95, 0.9, 0.7, 0.62][p.coins.indexOf(k.coin)] ?? 0.62) : 1,
          1.9,
          0.5,
          k.id,
        );
        spot.position.set(0, -0.1, 0.35);
        stack.group.add(spot);
        proxies.push(spot);
        keyViews.set(k.id, { id: k.id, group: stack.group, label: stack.label, pulse: 0 });
        return;
      }
      const g = new Group();
      g.userData.press = true;
      const coin = new Mesh(
        new CylinderGeometry(0.42, 0.42, 0.16, 26),
        toyMaterial(COIN_COLOR[k.coin] ?? '#ffd84d', { rimStrength: 0.35 }),
      );
      coin.position.y = 0.1;
      coin.castShadow = true;
      const rim = new Mesh(new CylinderGeometry(0.34, 0.34, 0.17, 26), toyMaterial('#fff4c2'));
      rim.position.y = 0.11;
      g.add(coin, rim);
      const label = new NumberLabel(`+${k.coin}`, {
        size: k.coin >= 100 ? 0.34 : 0.42,
        tint: placeColor(k.coin),
        placeColors: false,
      });
      label.centreOn(0, 0.16, 0, 0.35);
      g.add(label);
      const proxy = hitCylinder(0.5, 0.34, k.id); // low: a tall one hid the key behind it (+10 gave −10)
      proxy.position.y = 0.17;
      g.add(proxy);
      proxies.push(proxy);
      const col = i % n;
      g.position.set((col - (n - 1) / 2) * 1.15, 0.05, 0.35);
      panel.add(g);
      keyViews.set(k.id, { id: k.id, group: g, label, pulse: 0 });
    });
    // price tags: what the sweets cost, what was handed over, or what there is and what is needed
    const result = p.op === '+' ? p.a + p.target : p.a - p.target;
    // total: two goods, the first already paid on the tray · change / missing: my purse, then the goods
    leftGoods.visible = p.kind === 'total';
    purse.visible = p.kind !== 'total';
    if (p.kind === 'missing') {
      tagA.set(p.a);
      tagB.set(result);
    } else {
      tagA.set(p.a);
      tagB.set(p.b);
    }
    tall = null;
  };

  const fitView = () => {
    const now = world.camera.aspect < 0.8;
    if (now === tall) return;
    tall = now;
    if (now) {
      // the stall (posts to awning) and the key rows fill the narrow screen between the HUD bars (D65)
      root.scale.setScalar(1);
      panel.position.z = 2.3;
      panel.scale.setScalar(1);
      fitCameraToPoints(
        world,
        [
          ...boxPoints({ x: -2.7, y: 0, z: -2.3 }, { x: 2.7, y: 3.7, z: -0.8 }),
          ...boxPoints({ x: -2, y: 0, z: 1.6 }, { x: 2, y: 0.8, z: 3.2 }),
        ],
        38,
        { top: 0.2, bottom: 0.14, side: 0.03 },
      );
    } else {
      root.scale.setScalar(1);
      panel.position.z = 1.35; // big coins close to the counter
      panel.scale.setScalar(1.65);
      // the whole stall below the question bar: awning, the cat's face, goods and keys (V3 4.4)
      fitCameraToPoints(
        world,
        [
          ...boxPoints({ x: -2.7, y: 0, z: -2.3 }, { x: 2.7, y: 3.6, z: -1.2 }),
          ...boxPoints({ x: -2.2, y: 0, z: 0.2 }, { x: 2.2, y: 0.5, z: 2.75 }),
        ],
        30,
        { top: 0.265, bottom: 0.15, side: 0.03 },
      );
    }
  };

  return {
    sync(state, prev, dt) {
      env.update(dt);
      const vdt = hitStop.filter(juice.step(state, prev, dt));
      t += vdt;
      const p = state.puzzle;
      if (p !== puzzleRef) {
        puzzleRef = p;
        hand.cancel(); // solved by key while the mouse still held it: letting go now must not count
        if (p) build(p);
      }
      if (!p) return;
      fitView();
      // coins in / out, and the shopkeeper's swaps (ten small ⇄ one big)
      if (prev && prev.puzzle === p && prev.tray !== state.tray) {
        const up = trayValue(p, state.tray) > trayValue(p, prev.tray);
        audio.play('coin', { pitch: up ? 1.1 : 0.85 });
        if (state.swaps > prev.swaps) {
          audio.play('merge', { delay: 0.12 });
          keeperSpring.impulse(6);
          tray.getWorldPosition(tmp).setY(tmp.y + 0.8);
          world.particles.emit('sparkle', tmp, 24);
        }
        for (const [id, k] of keyViews) {
          const key = coinKeys(p).find((c) => c.id === id);
          const i = key ? p.coins.indexOf(key.coin) : -1;
          if (key && i >= 0 && (state.tray[i] ?? 0) !== (prev.tray[i] ?? 0) && key.dir > 0 === up)
            k.pulse = 1;
        }
      }
      stacks.forEach((s, i) => {
        const n = state.tray[i] ?? 0;
        s.discs.forEach((d, k) => {
          d.visible = k < n;
        });
      });
      // the sign wakes with the first coin: until then it only said the price tag's (and the sum's) number again (v3.2)
      if (signFor !== p) {
        signFor = p;
        signFrom = trayValue(p, state.tray);
        total.visible = false;
      }
      const inTray = trayValue(p, state.tray);
      if (inTray !== signFrom || state.phase !== 'play') total.visible = true;
      total.set(inTray);
      const held = hand.moved ? coinKeys(p).find((k) => k.id === hand.held) : undefined;
      carried.visible = held !== undefined;
      if (held) {
        carriedDisc.material = toyMaterial(COIN_COLOR[held.coin] ?? '#ffd84d', { rimStrength: 0.35 });
        carriedLabel.setTint(placeColor(held.coin));
        carriedLabel.set(held.coin);
        root.worldToLocal(carried.position.copy(hand.at));
        // a little towards the child, clear of the counter
        carried.position.addScaledVector(world.camera.getWorldDirection(towards), -0.9);
        const ready = overTray() === held.dir > 0;
        carried.scale.setScalar(ready && !ctx.reducedMotion ? 1.15 + Math.sin(t * 10) * 0.04 : 1);
      }
      const lift = held && held.dir > 0 && overTray() ? 1.05 : 1;
      board.scale.set(lift * wide, lift, lift);

      if (prev && prev.phase === 'play' && state.phase !== 'play') {
        tray.getWorldPosition(tmp).setY(tmp.y + 1);
        if (state.phase === 'paid') {
          audio.play('pizza.ding');
          audio.play('tada', { delay: 0.3 });
          celebrate(world, tmp, state.core.streak, !!state.core.asked?.question.tags.includes('SIX_SEVEN'));
          keeperSpring.impulse(8);
        } else {
          audio.play('wrong.boing');
          hitStop.trigger(50);
          keeperSpring.impulse(4);
        }
      }
      // the goods hop when paid; the tray slides back on a wrong pay
      let slide = 0;
      if (state.phase === 'paid') {
        const e = (PAID_TICKS - state.phaseLeft) / 60;
        const hop = ctx.reducedMotion ? 0 : Math.abs(Math.sin(e * 6)) * 0.3 * Math.max(0, 1 - e / 2);
        leftGoods.position.y = 1.1 + hop;
        rightGoods.position.y = 1.1 + hop;
      } else {
        leftGoods.position.y = 1.1;
        rightGoods.position.y = 1.1;
      }
      if (state.phase === 'oops') {
        const e = (OOPS_TICKS - state.phaseLeft) / 60;
        // side to side, like a shaken head: sliding forward it laid its 10 and 1 over the total (V3.1 1.2)
        slide = ctx.reducedMotion ? 0 : Math.sin(e * 14) * 0.12 * Math.max(0, 1 - e / (OOPS_TICKS / 60));
      }
      tray.position.x = slide;
      const ks = squashScale(keeperSpring.update(vdt) * 0.1);
      keeper.scale.set(KEEPER * ks.x, KEEPER * ks.y, KEEPER * ks.z);
      if (!ctx.reducedMotion) keeper.rotation.y = Math.sin(t * 0.8) * 0.15;
      hat.visible = state.phase === 'oops';
      keeper.rotation.z = 0;
      if (hat.visible) {
        const e = (OOPS_TICKS - state.phaseLeft) / 60;
        const sway = ctx.reducedMotion ? 0 : Math.sin(e * 7) * 0.2;
        keeper.rotation.z = sway;
        hat.position.set(-sway * 0.5, 0.9 + (ctx.reducedMotion ? 0 : Math.max(0, 0.18 - e) * 6), 0.06);
        hat.rotation.set(0.08, 0, -sway * 1.2);
      }

      for (const [id, k] of keyViews) {
        k.pulse = Math.max(0, k.pulse - dt * 4);
        const glow = glowId === id ? 1 + Math.abs(Math.sin(t * 4)) * 0.12 : 1;
        k.group.scale.setScalar((cursorId === id ? 1.1 : 1) * glow * (1 - k.pulse * 0.12));
        if (glow > 1 && Math.floor(t * 6) % 4 === 0) {
          k.group.getWorldPosition(tmp);
          world.particles.emit('sparkle', tmp.setY(tmp.y + 0.6), 2);
        }
      }
    },
    pointer(ptr: PointerInfo, state, emit) {
      const up = hand.pointer(ptr, state.phase === 'play');
      const key = up && state.puzzle ? coinKeys(state.puzzle).find((k) => k.id === up.id) : undefined;
      // a click, a coin dropped on the tray, or one from the tray dropped beside it; else it just goes back
      if (key && (up as { travel: number }).travel >= DRAG_NDC && overTray() !== key.dir > 0) return;
      if (key) emit({ t: 'coin', id: key.id });
    },
    screenPos(_s, id) {
      const k = keyViews.get(id);
      if (id === TRAY) tray.getWorldPosition(tmp);
      else if (k) k.label.getWorldPosition(tmp);
      else return null;
      const v = tmp.project(world.camera);
      return { x: v.x, y: v.y };
    },
    setCursor(id) {
      cursorId = id;
    },
    setGlow(id) {
      glowId = id;
    },
    dispose() {
      env.dispose();
      disposeTree(root);
    },
  };
}
