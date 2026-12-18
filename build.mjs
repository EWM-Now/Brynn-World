// Bundles the browser code in src/ into small, minified files in public/dist/.
// Runs automatically before `npm start`, so the host always serves a fresh build.
import * as esbuild from 'esbuild';
import { createHash } from 'node:crypto';
import { rmSync, writeFileSync } from 'node:fs';

const BUILD_TIME = new Date().toISOString().slice(0, 16).replace('T', ' ');

const options = {
  entryPoints: { site: 'src/site/main.js', build: 'src/build/main.js', admin: 'src/admin/main.js', account: 'src/account/main.js', create: 'src/create/main.js', studio: 'src/studio/main.js', mission: 'src/mission/main.js', universe: 'src/universe/main.js' },
  outdir: 'public/dist',
  bundle: true,
  splitting: true, // the homepage and the Planet Builder share one copy of the 3D engine
  chunkNames: 'chunks/[name]-[hash]',
  minify: true,
  format: 'esm',
  // Old enough for Safari 15 / Chrome 90 (newer syntax is rewritten; a few newer built-ins are added in polyfills.js).
  target: ['es2020', 'safari15', 'chrome90', 'firefox90', 'edge90'],
  legalComments: 'none',
  define: { __BUILD__: JSON.stringify(BUILD_TIME) }, // shown by ?debug
  logLevel: 'info',
};

rmSync('public/dist', { recursive: true, force: true }); // no stale chunks from older builds

if (process.argv.includes('--watch')) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
} else {
  const result = await esbuild.build({ ...options, metafile: true });
  // A fingerprint of this build. The server adds it to script/style links (site.js?v=...), so
  // browsers always fetch new files after an update instead of reusing old ones.
  const id = createHash('sha256').update(JSON.stringify(Object.keys(result.metafile.outputs)) + BUILD_TIME).digest('hex').slice(0, 10);
  writeFileSync('public/dist/build.json', JSON.stringify({ id, time: BUILD_TIME }));
}
