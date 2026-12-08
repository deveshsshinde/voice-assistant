/**
 * Produces a Vercel Build Output API (v3) bundle in .vercel/output:
 *   static/              the Vite build (dist/)
 *   functions/api.func/  the whole API bundled into one ES module by esbuild
 *   config.json          routing and security headers
 * Run after `vite build` (npm run build:vercel does both).
 */
import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = `${root}.vercel/output`;
const fn = `${out}/functions/api.func`;

if (!existsSync(`${root}dist/index.html`)) throw new Error('Run `vite build` first: dist/index.html is missing.');

rmSync(out, { recursive: true, force: true });
mkdirSync(fn, { recursive: true });
cpSync(`${root}dist`, `${out}/static`, { recursive: true });

await build({
  entryPoints: [`${root}server/entry.ts`],
  outfile: `${fn}/index.mjs`,
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  minify: false,
  sourcemap: false,
  legalComments: 'inline',
  // Some bundled CommonJS dependencies call require(); give the ES module one.
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  logLevel: 'warning',
});

writeFileSync(`${fn}/package.json`, JSON.stringify({ type: 'module' }));
writeFileSync(
  `${fn}/.vc-config.json`,
  JSON.stringify({ runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false, maxDuration: 15 }, null, 2),
);

const security = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'geolocation=(self), camera=(), microphone=()',
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
};

const config = {
  version: 3,
  routes: [
    { src: '/(.*)', headers: security, continue: true },
    { src: '/assets/(.*)', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true },
    { src: '/(sw\\.js|index\\.html)?', headers: { 'Cache-Control': 'public, max-age=0, must-revalidate' }, continue: true },
    { handle: 'filesystem' },
    // Every API path goes to the one function, which reads the sub-path back from __p.
    { src: '^/api/?$', dest: '/api' },
    { src: '^/api/(.*)$', dest: '/api?__p=$1' },
  ],
};
writeFileSync(`${out}/config.json`, JSON.stringify(config, null, 2));
console.log('Build Output written to .vercel/output');
