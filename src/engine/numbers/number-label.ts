/**
 * Big readable 3D numbers (SPEC §7.3): billboard sprites from the digit atlas.
 * With `placeColors`, every digit is tinted by its place (일=초록, 십=파랑, 백=보라, 천=금색) and a shape
 * mark (● ▬ ★ ◆) sits under it, so colour is never the only cue.
 */

import { texture, uniform, uv, vec2 } from 'three/tsl';
import {
  CanvasTexture,
  Color,
  Group,
  LinearFilter,
  Sprite,
  SpriteNodeMaterial,
  SRGBColorSpace,
} from 'three/webgpu';
import { PALETTE, PLACE_COLORS, SIGN_COLORS } from '../palette';
import { buildAtlasCanvas, CELL_H, CELL_W, GLYPHS, type Glyph } from './atlas';

let atlas: CanvasTexture | null = null;
const materials = new Map<string, SpriteNodeMaterial>();

/**
 * Tiers with contact shadows/bloom render an extra MRT channel `labelMask` (1 where a label is drawn) so the
 * final composite shows labels with their original colours. Only valid while such a pipeline is active.
 */
let labelMRT: unknown = null;
export function setLabelMask(node: unknown) {
  labelMRT = node;
  for (const m of materials.values()) {
    (m as { mrtNode: unknown }).mrtNode = node;
    m.needsUpdate = true;
  }
}

/** Re-upload the atlas after a renderer was recreated (device/context loss). */
export async function refreshDigitAtlas(): Promise<void> {
  if (!atlas) return;
  const canvas = await buildAtlasCanvas();
  atlas.image = canvas as HTMLCanvasElement;
  atlas.needsUpdate = true;
}

export async function initDigitAtlas(): Promise<CanvasTexture> {
  if (atlas) return atlas;
  const canvas = await buildAtlasCanvas();
  atlas = new CanvasTexture(canvas as HTMLCanvasElement);
  atlas.colorSpace = SRGBColorSpace;
  atlas.minFilter = LinearFilter;
  atlas.generateMipmaps = false;
  return atlas;
}

function glyphMaterial(g: Glyph, tint: string): SpriteNodeMaterial {
  const key = `${g}|${tint}`;
  const cached = materials.get(key);
  if (cached) return cached;
  if (!atlas) throw new Error('digit atlas not initialised');
  const idx = GLYPHS.indexOf(g);
  const n = GLYPHS.length;
  // Numbers keep their exact palette colours: no tone mapping on glyphs (readability first).
  const m = new SpriteNodeMaterial({ transparent: true, depthWrite: false, toneMapped: false });
  // which cell of the atlas and which tint are uniforms, so every glyph in every colour shares one shader
  // (as constants they made a separate shader per glyph × colour — dozens to compile on the first frame)
  const t = texture(
    atlas,
    uv()
      .mul(vec2(1 / n, 1))
      .add(vec2(uniform(idx / n), 0)),
  );
  m.colorNode = t.rgb.mul(uniform(new Color(tint)));
  m.opacityNode = t.a;
  m.sizeAttenuation = true;
  // the see-through corners of a glyph's square must not reach the label mask either: they left a faint square
  // round every number plate (D93)
  m.alphaTest = 0.04;
  m.userData.shared = true; // cached per glyph+tint: scene teardown must not dispose it
  (m as { mrtNode: unknown }).mrtNode = labelMRT;
  materials.set(key, m);
  return m;
}

export interface NumberLabelOptions {
  /** Height of a digit in world units. */
  size?: number;
  tint?: string;
  placeColors?: boolean;
  /** Draw this char position as □ (missing term). */
  hideIndex?: number;
  /** Cream plate behind the number (default on): readable on any background. */
  badge?: boolean;
}

/** How wide a badge with this many characters is, for digits of this height. Pure (rows of long numbers). */
export const badgeWidth = (chars: number, size: number): number =>
  chars * size * (CELL_W / CELL_H) * 0.78 * 0.86 + size * 0.55;

export class NumberLabel extends Group {
  /**
   * The glyph sprites live in this inner group: scenes animate the label's own scale freely, while
   * `keepReadable` sets only this group's scale so a number never shrinks below a readable size (V2 3.1).
   */
  readonly fit = new Group();
  /** At least how far (own units) the plate stands out towards the camera; see `centreOn`. */
  out = 0;
  private text = '';
  private opts: Required<Omit<NumberLabelOptions, 'hideIndex'>> & { hideIndex?: number };

  constructor(value: number | string, opts: NumberLabelOptions = {}) {
    super();
    const badge = opts.badge ?? true;
    this.opts = {
      size: opts.size ?? 0.6,
      // on a cream badge plain digits are ink-coloured; without a badge they stay white
      tint: opts.tint ?? (badge ? PALETTE.ink : PALETTE.white),
      // digits are never drawn in dark ink: without an explicit tint they take the bright place-value colours
      placeColors: opts.placeColors ?? opts.tint === undefined,
      badge,
    };
    if (opts.hideIndex !== undefined) this.opts.hideIndex = opts.hideIndex;
    this.name = 'number-label';
    this.add(this.fit);
    this.set(value);
  }

  /**
   * Put the number exactly in the middle of a thing (a card, a key, a price board), as seen on screen: the label
   * sits at the thing's own middle and `keepReadable` moves the plate only along the line of sight, `out` units
   * towards the camera, so it clears the surface without drifting off-centre.
   */
  centreOn(x: number, y: number, z: number, out: number): this {
    this.position.set(x, y, z);
    this.out = out;
    return this;
  }

  /** Change the colour of plain (non place-coloured) glyphs. */
  setTint(tint: string) {
    if (tint === this.opts.tint) return;
    this.opts.tint = tint;
    const text = this.text;
    this.text = '';
    this.set(text);
  }

  get value(): string {
    return this.text;
  }

  /** Digit height in the label's own units (before any scale). */
  get size(): number {
    return this.opts.size;
  }

  set(value: number | string) {
    // the maths minus (U+2212) and an en dash use the atlas minus, never "?"
    const text = String(value).replace(/[−–]/g, '-');
    if (text === this.text) return;
    this.text = text;
    for (const c of [...this.fit.children]) this.fit.remove(c);
    const { size, tint, placeColors } = this.opts;
    const w = size * (CELL_W / CELL_H) * 0.78;
    const chars = text.split('') as Glyph[];
    // tighter spacing so "15" reads as one number, not "1 5" — but without a badge behind them the outlined
    // digits need a little more room, or "78" runs together into one blob (D69)
    const step = w * (this.opts.badge ? 0.86 : 0.97);
    const total = chars.length * step;
    // place value counts within each run of digits ("12+7": the 1 is a ten, the 7 a one)
    const placeOf = chars.map((_, i) => {
      if (!/\d/.test(chars[i] as string)) return -1;
      let k = i;
      while (k + 1 < chars.length && /\d/.test(chars[k + 1] as string)) k++;
      return k - i;
    });
    if (this.opts.badge) {
      const b = new Sprite(glyphMaterial('BADGE', PALETTE.white));
      // numbers only (D19): place value is shown by digit colour; no marks under the digits
      b.scale.set(total + size * 0.55, size * 1.3, 1);
      b.position.set(0, 0, 0);
      b.renderOrder = 1;
      this.fit.add(b);
    }
    chars.forEach((ch, i) => {
      const placeIdx = placeOf[i] ?? -1;
      const g: Glyph = this.opts.hideIndex === i ? '□' : GLYPHS.includes(ch) ? ch : '?';
      const sign = SIGN_COLORS[ch];
      const tintColor =
        sign ?? (placeColors && placeIdx >= 0 ? (PLACE_COLORS[Math.min(placeIdx, 3)] as string) : tint);
      const s = new Sprite(glyphMaterial(g, tintColor));
      s.scale.set(size * (CELL_W / CELL_H), size, 1);
      s.position.set(-total / 2 + step * (i + 0.5), 0, 0);
      s.renderOrder = 2;
      s.center.set(0.5, 0.5);
      this.fit.add(s);
    });
  }
}
