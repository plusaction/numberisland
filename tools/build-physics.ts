/**
 * `pnpm physics:build` — compile `native/toyphys` (Rust + Rapier, D94) to WebAssembly and store it, gzipped,
 * next to the code that loads it. The result is committed: the site's build machine has no Rust.
 * `toyphys.json` keeps a fingerprint of the sources; a unit test fails when the module is older than them.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const CRATE = 'native/toyphys';
const OUT = 'src/engine/physics/toyphys.wasm.gz';
const SOURCES = [
  'Cargo.toml',
  'Cargo.lock',
  'rust-toolchain.toml',
  'src/lib.rs',
  'src/water.rs',
  'src/jelly.rs',
];

export function physicsSourceHash(): string {
  const h = createHash('sha256');
  for (const f of SOURCES) h.update(readFileSync(`${CRATE}/${f}`));
  return h.digest('hex').slice(0, 16);
}

if (process.argv[1]?.endsWith('build-physics.ts')) {
  execFileSync('cargo', ['build', '--release', '--target', 'wasm32-unknown-unknown'], {
    cwd: CRATE,
    stdio: 'inherit',
    env: { ...process.env, RUSTFLAGS: '-C target-feature=+simd128' },
  });
  const wasm = readFileSync(`${CRATE}/target/wasm32-unknown-unknown/release/toyphys.wasm`);
  const gz = gzipSync(wasm, { level: 9 });
  writeFileSync(OUT, gz);
  writeFileSync(
    'src/engine/physics/toyphys.json',
    `${JSON.stringify({ source: physicsSourceHash(), wasm: wasm.length, gzip: gz.length }, null, 2)}\n`,
  );
  console.log(`${OUT}: ${(wasm.length / 1024).toFixed(0)} kB → ${(gz.length / 1024).toFixed(0)} kB gzip`);
}
