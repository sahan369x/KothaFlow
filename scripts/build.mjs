// Bundles main, preload and renderer with esbuild into dist/.
import { build, context } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const watch = process.argv.includes('--watch');
const prod = process.argv.includes('--prod');

fs.rmSync('dist', { recursive: true, force: true });

const common = {
  bundle: true,
  sourcemap: !prod,
  minify: prod,
  logLevel: 'info',
  target: 'es2022',
};

const configs = [
  {
    ...common,
    entryPoints: ['src/main/index.ts'],
    platform: 'node',
    format: 'cjs',
    outfile: 'dist/main/index.js',
    external: ['electron', 'uiohook-napi', 'electron-updater'],
  },
  {
    ...common,
    entryPoints: ['src/preload/preload.ts'],
    platform: 'node',
    format: 'cjs',
    outfile: 'dist/preload/preload.js',
    external: ['electron'],
  },
  {
    ...common,
    entryPoints: ['src/renderer/app.ts', 'src/renderer/pill.ts'],
    platform: 'browser',
    format: 'iife',
    outdir: 'dist/renderer',
  },
];

function copyStatic() {
  fs.mkdirSync('dist/renderer', { recursive: true });
  for (const f of fs.readdirSync('src/renderer')) {
    if (/\.(html|css)$/.test(f)) fs.copyFileSync(path.join('src/renderer', f), path.join('dist/renderer', f));
  }
}

copyStatic();
if (watch) {
  for (const c of configs) await (await context(c)).watch();
  fs.watch('src/renderer', (_e, f) => f && /\.(html|css)$/.test(f) && copyStatic());
  console.log('watching…');
} else {
  await Promise.all(configs.map((c) => build(c)));
}
