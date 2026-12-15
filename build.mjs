// Bundles the browser code in src/ into small, minified files in public/dist/.
// Runs automatically before `npm start`, so the host always serves a fresh build.
import * as esbuild from 'esbuild';
import { rmSync } from 'node:fs';

const options = {
  entryPoints: { site: 'src/site/main.js', build: 'src/build/main.js', admin: 'src/admin/main.js' },
  outdir: 'public/dist',
  bundle: true,
  splitting: true, // the homepage and the Planet Builder share one copy of the 3D engine
  chunkNames: 'chunks/[name]-[hash]',
  minify: true,
  format: 'esm',
  // Old enough for Safari 15 / Chrome 90 (newer syntax is rewritten; a few newer built-ins are added in polyfills.js).
  target: ['es2020', 'safari15', 'chrome90', 'firefox90', 'edge90'],
  legalComments: 'none',
  define: { __BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ')) }, // shown by ?debug
  logLevel: 'info',
};

rmSync('public/dist', { recursive: true, force: true }); // no stale chunks from older builds

if (process.argv.includes('--watch')) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
} else {
  await esbuild.build(options);
}
