#!/usr/bin/env node
// Render post HTML files to PNG with the Electron already in node_modules.
//
//   node marketing/social/render.mjs posts/2026-12-11-free.html          (2x, default)
//   node marketing/social/render.mjs posts/a.html posts/b.html --scale 1
//   node marketing/social/render.mjs posts/*.html
//
// Every `.post` element in a file becomes one PNG in marketing/social/out/.
// One post  → out/<file>.png
// Several   → out/<file>-<id or index>.png   (carousels: give slides id="1", id="2", …)
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, '../../package.json'));
const electron = require('electron'); // path to the Electron binary

const args = process.argv.slice(2);
let scale = 2;
let outDir = path.join(here, 'out');
const files = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--scale') scale = Number(args[++i]);
  else if (args[i] === '--out') outDir = path.resolve(args[++i]);
  else files.push(args[i]);
}
if (!files.length) {
  console.error('usage: node marketing/social/render.mjs <post.html> [...] [--scale 1|2] [--out dir]');
  process.exit(1);
}
const resolved = files.map((f) => {
  for (const c of [path.resolve(f), path.join(here, f)]) if (fs.existsSync(c)) return c;
  console.error('not found:', f);
  process.exit(1);
});
fs.mkdirSync(outDir, { recursive: true });

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
// One Electron process per file: slower to start, but nothing leaks between files.
let failed = 0;
for (const file of resolved) {
  const r = spawnSync(
    electron,
    [path.join(here, 'lib/electron-capture.cjs'), String(scale), outDir, file],
    { stdio: ['ignore', 'inherit', 'pipe'], env, encoding: 'utf8' },
  );
  // show our own messages, hide Chromium's GPU/log noise
  for (const line of (r.stderr || '').split('\n')) if (/^[✗·]/.test(line)) console.error(line);
  if (r.status !== 0) failed++;
}
process.exit(failed ? 1 : 0);
