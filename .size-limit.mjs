import { readFileSync } from 'node:fs';

/**
 * Every script index.html loads or preloads — the real first download. (A fixed list of names used to miss the
 * shared chunks the bundler splits off: it reported under 410 kB while the browser fetched 421 kB, D98.)
 */
const html = readFileSync(new URL('./dist/index.html', import.meta.url), 'utf8');
const first = [...new Set(html.match(/assets\/[^"]+\.js/g))].map((f) => `dist/${f}`);

export default [
  {
    name: 'initial JS (gzip): every script index.html loads or preloads (D87, V3 6.2)',
    path: first,
    limit: '410 kB',
    gzip: true,
  },
  ...[
    {
      name: 'first paint: index.html with inline splash (no JS needed)',
      path: 'dist/index.html',
      limit: '2 kB',
      gzip: true,
    },
    {
      name: 'initial CSS (gzip)',
      path: 'dist/assets/index-*.css',
      limit: '25 kB',
      gzip: true,
    },
    {
      name: 'fonts: all woff2 incl. Fredoka (D52; +4 kB rainbow games D70; +6 kB v2.0 grown-up menu & island 3, D87)',
      path: 'dist/assets/*.woff2',
      limit: '230 kB',
      gzip: false,
    },
    {
      name: 'stage fishing (gzip)',
      path: 'dist/assets/fishing-*.js',
      limit: '18 kB',
      gzip: true,
    },
    {
      name: 'stage bomb (gzip)',
      path: 'dist/assets/bomb-*.js',
      limit: '18 kB',
      gzip: true,
    },
    {
      name: 'stage slime (gzip)',
      path: 'dist/assets/slime-*.js',
      limit: '16 kB',
      gzip: true,
    },
    {
      name: 'stage escape (gzip)',
      path: 'dist/assets/escape-*.js',
      limit: '18 kB',
      gzip: true,
    },
    {
      name: 'stage pizza (gzip)',
      path: 'dist/assets/pizza-*.js',
      limit: '22 kB',
      gzip: true,
    },
    {
      name: 'stage race (gzip)',
      path: 'dist/assets/race-*.js',
      limit: '22 kB',
      gzip: true,
    },
    {
      name: 'stage zombie (gzip)',
      path: 'dist/assets/zombie-*.js',
      limit: '22 kB',
      gzip: true,
    },
    {
      name: 'stage cardbattle (gzip)',
      path: 'dist/assets/cardbattle-*.js',
      limit: '22 kB',
      gzip: true,
    },
    {
      name: 'stage frog (gzip)',
      path: 'dist/assets/frog-*.js',
      limit: '16 kB',
      gzip: true,
    },
    {
      name: 'stage scale (gzip)',
      path: 'dist/assets/scale-*.js',
      limit: '16 kB',
      gzip: true,
    },
    {
      name: 'stage fruit (gzip)',
      path: 'dist/assets/fruit-*.js',
      limit: '16 kB',
      gzip: true,
    },
    {
      name: 'stage bubble (gzip)',
      path: 'dist/assets/bubble-*.js',
      limit: '16 kB',
      gzip: true,
    },
    {
      name: 'stage train (gzip)',
      path: 'dist/assets/train-*.js',
      limit: '16 kB',
      gzip: true,
    },
    {
      name: 'stage bee (gzip)',
      path: 'dist/assets/bee-*.js',
      limit: '16 kB',
      gzip: true,
    },
    {
      name: 'stage castle (gzip)',
      path: 'dist/assets/castle-*.js',
      limit: '16 kB',
      gzip: true,
    },
    {
      name: 'stage rocket (gzip)',
      path: 'dist/assets/rocket-*.js',
      limit: '16 kB',
      gzip: true,
    },
    {
      name: 'stage elevator (gzip)',
      path: 'dist/assets/elevator-*.js',
      limit: '16 kB',
      gzip: true,
    },
    {
      name: 'stage coins (gzip)',
      path: 'dist/assets/coins-*.js',
      limit: '16 kB',
      gzip: true,
    },
    {
      name: 'stage kangaroo (gzip)',
      path: 'dist/assets/kangaroo-*.js',
      limit: '16 kB',
      gzip: true,
    },
    {
      name: 'stage parcel (gzip)',
      path: 'dist/assets/parcel-*.js',
      limit: '16 kB',
      gzip: true,
    },
    {
      name: 'stage octopus (gzip)',
      path: 'dist/assets/octopus-*.js',
      limit: '16 kB',
      gzip: true,
    },
    {
      name: 'stage shells (gzip)',
      path: 'dist/assets/shells-*.js',
      limit: '16 kB',
      gzip: true,
    },
    {
      name: 'stage shoal (gzip)',
      path: 'dist/assets/shoal-*.js',
      limit: '16 kB',
      gzip: true,
    },
    {
      name: 'stage submarine (gzip)',
      path: 'dist/assets/submarine-*.js',
      limit: '16 kB',
      gzip: true,
    },
    {
      name: 'lazy: advanced post (GTAO+SSR+bloom, high/ultra only)',
      path: 'dist/assets/post-advanced-*.js',
      limit: '14 kB',
      gzip: true,
    },
    {
      name: 'lazy: decorative physics incl. the Rust module (Rapier → WebAssembly, D94; loaded after first paint, not on the low tier)',
      path: ['dist/assets/physics-*.js', 'dist/assets/toyphys-*.js'],
      limit: '500 kB',
      gzip: true,
    },
  ],
];
