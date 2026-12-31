/**
 * Scene audit report (V2_PLAN 0.1): reads reports/scene-audit/*.json (written by audit.spec.ts) and writes
 * docs/V2_DEFECTS.md — one row per defect, plus a count per stage. Pure rules live in `defects()` so they
 * can be unit-tested.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Label extends Rect {
  text: string;
  glyphPx: number;
  occluded: boolean;
  occluder?: string;
}
export interface Snap {
  moment: string;
  labels?: Label[];
  targets?: { id: number; at: { x: number; y: number } | null }[];
  canvas?: { left: number; top: number; width: number; height: number };
  hud?: (Rect & { sel: string })[];
}
export interface Scene {
  stage: string;
  map: number;
  vp: string;
  viewport: { width: number; height: number };
  errors: string[];
  snaps: Snap[];
}
export interface Defect {
  stage: string;
  map: number;
  vp: string;
  moment: string;
  kind:
    | 'small'
    | 'overlap'
    | 'occluded'
    | 'offscreen'
    | 'target-off'
    | 'target-hud'
    | 'label-hud'
    | 'card-key'
    | 'error';
  detail: string;
}

/** Smallest digit height (CSS px) a child can read at arm’s length; on a computer screen 5% of its height (V3.1 1.5). */
export const MIN_GLYPH = { phone: 28, tablet: 24, desktop: 45, small: 24, laptop: 32 } as Record<
  string,
  number
>;
/** Two numbers overlapping by more than this share of the smaller one read as one blob. */
export const OVERLAP_SHARE = 0.25;
/**
 * A number may lose this much of its plate to the screen edge or a HUD box (its rim), no more: "73" cut in half
 * reads as "3". (Only its middle was checked before, so a half-hidden number passed: art review, V3 7.3.)
 */
export const HIDDEN_SHARE = 0.12;

const inside = (p: { x: number; y: number }, r: Rect, pad = 0) =>
  p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;

function overlapArea(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

export function defects(s: Scene): Defect[] {
  const out: Defect[] = [];
  const base = { stage: s.stage, map: s.map, vp: s.vp };
  for (const e of s.errors) out.push({ ...base, moment: '-', kind: 'error', detail: e.slice(0, 120) });
  const { width: vw, height: vh } = s.viewport;
  const min = MIN_GLYPH[s.vp] ?? 24;
  for (const snap of s.snaps) {
    const at = { ...base, moment: snap.moment };
    const labels = snap.labels ?? [];
    const hud = snap.hud ?? [];
    labels.forEach((l, i) => {
      const area = Math.max(1, l.w * l.h);
      const cut = 1 - overlapArea(l, { x: 0, y: 0, w: vw, h: vh }) / area;
      if (cut > HIDDEN_SHARE)
        out.push({ ...at, kind: 'offscreen', detail: `"${l.text}" ${(cut * 100).toFixed(0)}%` });
      if (cut > 0.95) return;
      // a sign or a star alone (★ + =) is decoration next to the numbers: size rules are for digits and ?
      if (/[0-9?]/.test(l.text) && l.glyphPx < min)
        out.push({ ...at, kind: 'small', detail: `"${l.text}" ${l.glyphPx.toFixed(0)}px < ${min}px` });
      if (l.occluded)
        out.push({ ...at, kind: 'occluded', detail: `"${l.text}" behind ${l.occluder ?? '?'}` });
      for (const r of hud) {
        const share = overlapArea(l, r) / area;
        if (share > HIDDEN_SHARE)
          out.push({
            ...at,
            kind: 'label-hud',
            detail: `"${l.text}" under ${r.sel} ${(share * 100).toFixed(0)}%`,
          });
      }
      for (let j = i + 1; j < labels.length; j++) {
        const m = labels[j] as Label;
        const share = overlapArea(l, m) / Math.max(1, Math.min(l.w * l.h, m.w * m.h));
        if (share > OVERLAP_SHARE)
          out.push({
            ...at,
            kind: 'overlap',
            detail: `"${l.text}" × "${m.text}" ${(share * 100).toFixed(0)}%`,
          });
      }
    });
    // the big key and the help / miss card share the bottom of the screen: neither may lie on the other (V3.1 1.3)
    const key = hud.find((r) => r.sel === 'primary');
    for (const r of hud) {
      if (!key || (r.sel !== 'auto-help' && r.sel !== 'feedback')) continue;
      const w = Math.min(r.x + r.w, key.x + key.w) - Math.max(r.x, key.x);
      const h = Math.min(r.y + r.h, key.y + key.h) - Math.max(r.y, key.y);
      if (w > 2 && h > 2)
        out.push({ ...at, kind: 'card-key', detail: `${r.sel} × primary ${w.toFixed(0)}×${h.toFixed(0)}px` });
    }
    const cv = snap.canvas;
    for (const t of snap.targets ?? []) {
      if (!t.at) {
        // a thing the child should be able to tap is not on the screen at all (the odd fish, 1000, comes and goes)
        if (t.id < 1000) out.push({ ...at, kind: 'target-off', detail: `target ${t.id} not drawn` });
        continue;
      }
      if (!cv) continue;
      const p = { x: cv.left + ((t.at.x + 1) / 2) * cv.width, y: cv.top + ((1 - t.at.y) / 2) * cv.height };
      if (p.x < 8 || p.y < 8 || p.x > vw - 8 || p.y > vh - 8) {
        out.push({ ...at, kind: 'target-off', detail: `target ${t.id}` });
        continue;
      }
      const h = hud.find((r) => inside(p, r));
      if (h) out.push({ ...at, kind: 'target-hud', detail: `target ${t.id} under ${h.sel}` });
    }
  }
  return out;
}

function main() {
  // AUDIT_OUT: a side run (e.g. a second build) reports next to its JSON instead of docs/V2_DEFECTS.md
  const dir = process.env.AUDIT_OUT ?? 'reports/scene-audit';
  const scenes = readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')) as Scene);
  const all = scenes.flatMap(defects);
  const byStage = new Map<string, Map<string, number>>();
  for (const d of all) {
    const m = byStage.get(d.stage) ?? new Map<string, number>();
    m.set(d.kind, (m.get(d.kind) ?? 0) + 1);
    byStage.set(d.stage, m);
  }
  const kinds: Defect['kind'][] = [
    'small',
    'overlap',
    'occluded',
    'offscreen',
    'target-off',
    'target-hud',
    'label-hud',
    'card-key',
    'error',
  ];
  const lines = [
    '# v2 장면 검사 결함표 (자동 생성 — `pnpm audit:scenes` → `pnpm audit:report`)',
    '',
    `장면 ${scenes.length}개 · 결함 **${all.length}개** · 기준: 숫자 글자 높이 폰 ≥ ${MIN_GLYPH.phone}px/그 밖 ≥ ${MIN_GLYPH.desktop}px, 숫자끼리 겹침 ≤ ${OVERLAP_SHARE * 100}%, 가림·화면 밖·HUD 밑 없음, 오류 없음.`,
    '',
    `| 놀이 | ${kinds.join(' | ')} | 합 |`,
    `|---|${kinds.map(() => '---').join('|')}|---|`,
    ...[...byStage.entries()]
      .sort()
      .map(
        ([s, m]) =>
          `| ${s} | ${kinds.map((k) => m.get(k) ?? 0).join(' | ')} | ${[...m.values()].reduce((a, b) => a + b, 0)} |`,
      ),
    '',
    '## 결함 목록',
    '',
    '| 놀이 | 맵 | 화면 | 때 | 종류 | 내용 |',
    '|---|---|---|---|---|---|',
    ...all.map(
      (d) =>
        `| ${d.stage} | ${d.map + 1} | ${d.vp} | ${d.moment} | ${d.kind} | ${d.detail.replace(/\|/g, '/')} |`,
    ),
    '',
  ];
  writeFileSync(process.env.AUDIT_OUT ? `${dir}/DEFECTS.md` : 'docs/V2_DEFECTS.md', lines.join('\n'));
  console.log(`scenes ${scenes.length}, defects ${all.length}`);
}

if (process.argv[1]?.endsWith('report.ts')) main();
