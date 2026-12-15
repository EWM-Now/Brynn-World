// Bundles the browser code in src/ into small, minified files in public/dist/.
// Runs automatically before `npm start`, so the host always serves a fresh build.
import * as esbuild from 'esbuild';

const options = {
  entryPoints: { site: 'src/site/main.js', build: 'src/build/main.js', admin: 'src/admin/main.js' },
  outdir: 'public/dist',
  bundle: true,
  splitting: true, // the homepage and the Planet Builder share one copy of the 3D engine
  chunkNames: 'chunks/[name]-[hash]',
  minify: true,
  format: 'esm',
  target: ['es2022'],
  legalComments: 'none',
  logLevel: 'info',
};

if (process.argv.includes('--watch')) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
} else {
  await esbuild.build(options);
}
