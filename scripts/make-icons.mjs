// Generates the app and tray icons as PNGs with no dependencies (tiny rasterizer + PNG encoder).
//   build/icon.png          1024×1024 app icon: black waveform logo on a white canvas
//   assets/icon.png         512×512 window icon
//   assets/tray.png         32×32 coloured tray icon (Windows)
//   assets/trayTemplate.png 16×16 + @2x monochrome menu-bar icon (macOS)
import fs from 'node:fs';
import zlib from 'node:zlib';

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// signed distance to a rounded rectangle centred at (cx,cy) with half-size (hw,hh), radius r
function sdRoundRect(x, y, cx, cy, hw, hh, r) {
  const qx = Math.abs(x - cx) - (hw - r);
  const qy = Math.abs(y - cy) - (hh - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

// The logo outline traced from build/logo-source.png (see scripts/trace-logo.mjs).
const logoSrc = fs.readFileSync('src/shared/logo.ts', 'utf8');
const HALF = JSON.parse(logoSrc.match(/LOGO_HALF_HEIGHTS: number\[\] = (\[[^\]]*\])/)[1]);
const ASPECT = Number(logoSrc.match(/LOGO_ASPECT = ([\d.]+)/)[1]);

/** Is (u,v) inside the logo? u,v in 0..1 over the logo's bounding box. */
function inLogo(u, v) {
  if (u < 0 || u > 1 || v < 0 || v > 1) return false;
  const f = u * (HALF.length - 1);
  const i = Math.min(HALF.length - 2, Math.floor(f));
  const h = HALF[i] + (HALF[i + 1] - HALF[i]) * (f - i);
  return Math.abs(v - 0.5) * 2 <= h;
}

/**
 * Render a square icon.
 *   card:    draw a white rounded "canvas" behind the logo
 *   inset:   margin around the card (fraction of size), for the macOS icon grid
 *   logoW:   logo width as a fraction of the size
 *   color:   logo colour [r,g,b]
 */
function render(size, { card = false, inset = 0, logoW = 0.6, color = [0, 0, 0] }) {
  const SS = 4;
  const out = Buffer.alloc(size * size * 4);
  const lw = logoW;
  const lh = logoW / ASPECT;
  const lx = 0.5 - lw / 2;
  const ly = 0.5 - lh / 2;
  const half = 0.5 - inset;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const x = (px + (sx + 0.5) / SS) / size;
          const y = (py + (sy + 0.5) / SS) / size;
          let cr = 0, cg = 0, cb = 0, ca = 0;
          if (card) {
            const d = sdRoundRect(x, y, 0.5, 0.5, half, half, half * 0.45);
            if (d <= 0) {
              // white canvas with a hairline grey edge so it reads on white backgrounds
              const edge = d > -0.006 ? 228 : 255;
              cr = cg = cb = edge;
              ca = 255;
            } else if (inset > 0 && d < inset * 0.6) {
              // soft drop shadow below the card
              const sd = sdRoundRect(x, y - inset * 0.12, 0.5, 0.5, half, half, half * 0.45);
              if (sd < inset * 0.6) {
                ca = Math.max(0, 1 - Math.max(0, sd) / (inset * 0.6)) ** 3 * 34;
              }
            }
          }
          if (inLogo((x - lx) / lw, (y - ly) / lh)) {
            [cr, cg, cb] = color;
            ca = 255;
          }
          r += cr * ca; g += cg * ca; b += cb * ca; a += ca;
        }
      }
      const i = (py * size + px) * 4;
      out[i + 3] = Math.round(a / (SS * SS));
      if (a > 0) {
        out[i] = Math.round(r / a);
        out[i + 1] = Math.round(g / a);
        out[i + 2] = Math.round(b / a);
      }
    }
  }
  return png(size, out);
}

fs.mkdirSync('build', { recursive: true });
fs.mkdirSync('assets', { recursive: true });

// App icon: black logo on a white rounded canvas (macOS icon grid leaves ~8% margin).
const appIcon = { card: true, inset: 0.08, logoW: 0.6 };
fs.writeFileSync('build/icon.png', render(1024, appIcon));
fs.writeFileSync('assets/icon.png', render(512, appIcon));
// Windows tray: same white canvas so it reads on light and dark taskbars.
fs.writeFileSync('assets/tray.png', render(32, { card: true, inset: 0.02, logoW: 0.78 }));
// macOS menu bar: black-only template image (macOS recolours it for light/dark).
fs.writeFileSync('assets/trayTemplate.png', render(18, { logoW: 1 }));
fs.writeFileSync('assets/trayTemplate@2x.png', render(36, { logoW: 1 }));
console.log('icons written to build/ and assets/');
