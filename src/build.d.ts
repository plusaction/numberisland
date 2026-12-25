/** Build id injected by vite.config.ts (commit · date), shown in the settings sheet. */
declare const __APP_BUILD__: string;
/** Player-facing version "major.minor" from package.json (D77), e.g. "1.0". */
declare const __APP_VERSION__: string;

/** The gzipped Rust physics module as a data URL (D94). */
declare module '*.wasm.gz?inline' {
  const url: string;
  export default url;
}
