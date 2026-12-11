// Bundles the browser code in src/ into small, minified files in public/dist/.
// Runs automatically before `npm start`, so the host always serves a fresh build.
import * as esbuild from 'esbuild';

const options = {
  entryPoints: { site: 'src/site/main.js', admin: 'src/admin/main.js' },
  outdir: 'public/dist',
  bundle: true,
  minify: true,
  format: 'esm',
  target: ['es2020'],
  legalComments: 'none',
  logLevel: 'info',
};

if (process.argv.includes('--watch')) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
} else {
  await esbuild.build(options);
}
