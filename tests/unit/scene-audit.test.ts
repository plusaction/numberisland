import { describe, expect, it } from 'vitest';
import { defects, type Scene } from '../../tools/scene-audit/report';

const scene = (over: Partial<Scene['snaps'][number]>, vp = 'laptop'): Scene => ({
  stage: 's',
  map: 0,
  vp,
  viewport: { width: 1366, height: 640 },
  errors: [],
  snaps: [{ moment: 'start', canvas: { left: 0, top: 0, width: 1366, height: 640 }, hud: [], ...over }],
});
const label = (text: string, x: number, y: number, glyphPx = 40, occluded = false) => ({
  text,
  x,
  y,
  w: 60,
  h: 50,
  glyphPx,
  occluded,
});

describe('[V2 0.1] scene audit rules', () => {
  it('a clean scene has no defects', () => {
    expect(defects(scene({ labels: [label('7', 10, 10), label('8', 200, 10)] }))).toEqual([]);
  });
  it('small, hidden and overlapping numbers are reported', () => {
    const kinds = defects(
      scene({ labels: [label('7', 10, 10, 20), label('8', 20, 15), label('9', 300, 300, 40, true)] }),
    ).map((d) => d.kind);
    expect(kinds).toEqual(expect.arrayContaining(['small', 'overlap', 'occluded']));
  });
  it('a target under the HUD or off the screen is reported', () => {
    const d = defects(
      scene({
        hud: [{ sel: 'goal', x: 0, y: 0, w: 1366, h: 100 }],
        targets: [
          { id: 1, at: { x: 0, y: 0.95 } },
          { id: 2, at: { x: 1.2, y: 0 } },
          { id: 3, at: { x: 0, y: 0 } },
        ],
      }),
    ).map((x) => x.kind);
    expect(d).toEqual(['target-hud', 'target-off']);
  });
  it('a number cut in half by the screen edge or a HUD box is reported, a hidden rim is not (V3 7.3)', () => {
    const hud = [{ sel: 'goal', x: 100, y: 0, w: 200, h: 100 }];
    const kinds = (l: ReturnType<typeof label>) => defects(scene({ hud, labels: [l] })).map((d) => d.kind);
    expect(kinds(label('73', -20, 300))).toEqual(['offscreen']);
    expect(kinds(label('73', -5, 300))).toEqual([]);
    expect(kinds(label('20', 150, 80))).toEqual(['label-hud']);
    expect(kinds(label('20', 150, 96))).toEqual([]);
  });
});
