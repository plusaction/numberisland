/**
 * F2 캐릭터 구별성: renders every monster-dex guest as a black-and-white front silhouette and compares every
 * pair (pixels in one but not the other ÷ pixels in either). Prints the closest pairs and writes
 * docs/SILHOUETTE.md. Run: `pnpm silhouette:diff`.
 */
import { writeFileSync } from 'node:fs';
import { DEX } from '../src/domain/dex/dex';
import { silhouette, silhouetteDiff } from '../src/domain/dex/shapes';

const N = 64;
const sil = DEX.map((e) => silhouette(e.look, N));
const pairs: { a: string; b: string; d: number }[] = [];
for (let i = 0; i < DEX.length; i++)
  for (let j = i + 1; j < DEX.length; j++)
    pairs.push({
      a: (DEX[i] as (typeof DEX)[number]).id,
      b: (DEX[j] as (typeof DEX)[number]).id,
      d: silhouetteDiff(sil[i] as Uint8Array, sil[j] as Uint8Array),
    });
pairs.sort((x, y) => x.d - y.d);
const mean = pairs.reduce((s, p) => s + p.d, 0) / pairs.length;
const lines = [
  '# 괴물 도감 실루엣 비교 (F2)',
  '',
  `자동 생성: \`pnpm silhouette:diff\` — 손님 ${DEX.length}명, 쌍 ${pairs.length}개, ${N}×${N} 흑백 정면 실루엣.`,
  '차이 = 한쪽에만 칠해진 칸 ÷ 어느 쪽이든 칠해진 칸 (0 = 똑같음). 단위 테스트 `[F2]`가 48×48에서 최소 0.12 이상을 확인한다.',
  '',
  `- 가장 닮은 쌍의 차이: **${(pairs[0]?.d ?? 0).toFixed(3)}**`,
  `- 평균 차이: ${mean.toFixed(3)}`,
  '',
  '| 순위 | 손님 A | 손님 B | 차이 |',
  '|---|---|---|---|',
  ...pairs.slice(0, 10).map((p, i) => `| ${i + 1} | ${p.a} | ${p.b} | ${p.d.toFixed(3)} |`),
  '',
];
writeFileSync('docs/SILHOUETTE.md', lines.join('\n'));
console.log(
  `closest ${pairs[0]?.a} ~ ${pairs[0]?.b}: ${(pairs[0]?.d ?? 0).toFixed(3)}, mean ${mean.toFixed(3)}`,
);
