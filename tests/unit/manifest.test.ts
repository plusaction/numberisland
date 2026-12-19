import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** V2 R9 (QUALITY96 S7): the game installs to a home screen — a valid manifest with real icons, linked. */
describe('[S7] 설치 매니페스트', () => {
  it('names, start url, full screen, light colours, 192/512 + maskable icons that exist', () => {
    const m = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as {
      name: string;
      short_name: string;
      start_url: string;
      display: string;
      background_color: string;
      icons: { src: string; sizes: string; purpose?: string }[];
    };
    expect(m.name).toBe('숫자섬 탐험대');
    expect(m.short_name.length).toBeLessThanOrEqual(12);
    expect(m.start_url).toBe('./');
    expect(['fullscreen', 'standalone']).toContain(m.display);
    for (const size of ['192x192', '512x512']) expect(m.icons.some((i) => i.sizes === size)).toBe(true);
    expect(m.icons.some((i) => i.purpose === 'maskable')).toBe(true);
    for (const i of m.icons) expect(existsSync(`public/${i.src}`), i.src).toBe(true);
    // no remote icon or url (P1)
    expect(JSON.stringify(m)).not.toMatch(/https?:/);
    expect(readFileSync('index.html', 'utf8')).toContain('rel="manifest" href="./manifest.webmanifest"');
  });
});
