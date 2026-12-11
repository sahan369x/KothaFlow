// Electron main process: renders every `.post` element in an HTML file to its own PNG.
// Invoked by render.mjs as: electron electron-capture.cjs <scale> <outDir> <file.html> [...]
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');

app.commandLine.appendSwitch('hide-scrollbars');
app.commandLine.appendSwitch('force-color-profile', 'srgb');
app.dock?.hide?.();

const [scaleArg, outDir, ...files] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const scale = Number(scaleArg) || 2;
const log = (...a) => process.env.RENDER_DEBUG && console.error('·', ...a);

async function renderFile(file) {
  const win = new BrowserWindow({
    show: false,
    width: 1200,
    height: 1200,
    webPreferences: { backgroundThrottling: false, offscreen: true },
  });
  log('loading', file);
  await win.loadFile(file);
  log('loaded');
  const dbg = win.webContents.debugger;
  dbg.attach('1.3');
  await dbg.sendCommand('Emulation.setDeviceMetricsOverride', {
    width: 1400,
    height: 1400,
    deviceScaleFactor: scale,
    mobile: false,
  });
  log('metrics set');

  // Freeze animations at a pleasant frame, wait for fonts and images.
  const posts = await win.webContents.executeJavaScript(`(async () => {
    document.documentElement.classList.add('is-render');
    await document.fonts.ready;
    await Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
    await new Promise(r => setTimeout(r, 300));
    const els = [...document.querySelectorAll('.post')];
    const W = Math.max(...els.map(e => e.offsetWidth));
    return { W, items: els.map((e, i) => {
      const r = e.getBoundingClientRect();
      return { id: e.id || String(i + 1), x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height };
    }), H: document.documentElement.scrollHeight };
  })()`);

  await dbg.sendCommand('Emulation.setDeviceMetricsOverride', {
    width: Math.ceil(posts.W + 200),
    height: Math.ceil(posts.H),
    deviceScaleFactor: scale,
    mobile: false,
  });
  log('measured', JSON.stringify(posts));
  await new Promise((r) => setTimeout(r, 400));

  const base = path.basename(file, '.html');
  const multi = posts.items.length > 1;
  const written = [];
  for (const it of posts.items) {
    // re-measure after the viewport change
    const box = await win.webContents.executeJavaScript(`(() => {
      const e = document.querySelectorAll('.post')[${posts.items.indexOf(it)}];
      const r = e.getBoundingClientRect();
      return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height };
    })()`);
    log('capture', JSON.stringify(box));
    const { data } = await dbg.sendCommand('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: true,
      clip: { x: box.x, y: box.y, width: box.w, height: box.h, scale: 1 },
    });
    const name = multi ? `${base}-${it.id}.png` : `${base}.png`;
    const out = path.join(outDir, name);
    fs.writeFileSync(out, Buffer.from(data, 'base64'));
    written.push(`${out}  (${box.w}×${box.h} @${scale}x → ${box.w * scale}×${box.h * scale})`);
  }
  win.destroy();
  return written;
}

setTimeout(() => { console.error('✗ timed out'); app.exit(2); }, 40000);
app.whenReady().then(async () => {
  let code = 0;
  for (const f of files) {
    try {
      for (const line of await renderFile(path.resolve(f))) console.log('✓', line);
    } catch (e) {
      console.error('✗', f, e && e.message);
      code = 1;
    }
  }
  app.exit(code);
});
