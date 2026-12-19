#!/usr/bin/env node
/**
 * V2 0.4 — 탭 반응 표. e2e 로그(`pnpm test:e2e > e2e.log`)에서
 *   [latency:<놀이>] p25 … median … max …      (stages.spec: 입력 → 판정 반영)
 *   [press:<놀이>:<렌더러>] n … median … max … (taps.spec: pointerdown → 눌림 스케일이 보이는 프레임)
 *   [finger:<놀이>:<렌더러>] shown a/b         (taps.spec: 누르는 동안 손가락 위 숫자, V2 2.4)
 * 을 모아 docs/V2_LATENCY.md 를 쓴다.  사용: node tools/latency-doc.mjs <로그 파일…>
 * 숫자는 GPU 없는 CI(SwiftShader) 기준이라 실제 기기 값은 `pnpm bench`(HUMAN)로 확인한다.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('사용: node tools/latency-doc.mjs <e2e 로그…>');
  process.exit(1);
}
const text = files.map((f) => readFileSync(f, 'utf8')).join('\n');

/** @type {Map<string, {judge: number[], press: Record<string, string>, finger: Record<string, string>}>} */
const rows = new Map();
const row = (id) => {
  let r = rows.get(id);
  if (!r) {
    r = { judge: [], press: {}, finger: {} };
    rows.set(id, r);
  }
  return r;
};
for (const m of text.matchAll(/\[latency:(\w+)\] p25 \d+ ms, median (\d+) ms/g))
  row(m[1]).judge.push(Number(m[2]));
for (const m of text.matchAll(/\[press:(\w+):(\w+)\] n (\d+) median (\S+) ms max (\S+) ms/g))
  row(m[1]).press[m[2]] = `${m[4]} / ${m[5]}`;
for (const m of text.matchAll(/\[finger:(\w+):(\w+)\] shown (\d+)\/(\d+)/g))
  row(m[1]).finger[m[2]] = `${m[3]}/${m[4]}`;

const ids = [...rows.keys()].sort();
const cell = (o, k) => o[k] ?? '-';
const lines = [
  '# V2 탭 반응 표 (V2_PLAN 0.4)',
  '',
  '> 자동 생성: `node tools/latency-doc.mjs <e2e 로그>` — 손으로 고치지 말 것.',
  '> 측정 환경: GPU 없는 CI(SwiftShader, 한 프레임 100~250ms). 여기 ms는 **코드 경로**의 지연이고,',
  '> 실제 기기의 화면 반응은 `pnpm bench`(사람 할 일, `docs/HUMAN_INPUT.md`)로 잰다.',
  '',
  '| 놀이 | 판정 반영 중앙값(ms) | 눌림 반응 webgpu 중앙/최대(ms) | 눌림 반응 webgl 중앙/최대(ms) | 손가락 숫자 webgpu | 손가락 숫자 webgl |',
  '|---|---|---|---|---|---|',
  ...ids.map((id) => {
    const r = rows.get(id);
    const j = r.judge.length ? Math.max(...r.judge) : '-';
    return `| ${id} | ${j} | ${cell(r.press, 'webgpu')} | ${cell(r.press, 'webgl')} | ${cell(r.finger, 'webgpu')} | ${cell(r.finger, 'webgl')} |`;
  }),
  '',
  '- 판정 반영: 두 렌더러 중 큰 값. 목표 ≤ 50ms(V2 2.2).',
  '- 눌림 반응: pointerdown 시각 → 눌린 장난감이 찌그러진 첫 프레임까지(같은 프레임이면 수 ms).',
  '- 손가락 숫자: 누른 장난감에 숫자가 있을 때 손가락 위에 크게 뜬 횟수 / 누른 횟수(숫자 없는 대상은 안 뜨는 게 맞음).',
  '- 🏁 레이스는 답을 화면 단추(HTML)로 고르는 놀이라 3D 탭 검사(taps.spec) 대상이 아님 — 판정 반영만.',
  '',
];
writeFileSync('docs/V2_LATENCY.md', lines.join('\n'));
console.info(`docs/V2_LATENCY.md: ${ids.length}개 놀이`);
