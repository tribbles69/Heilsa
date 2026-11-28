#!/usr/bin/env node
/* Draws Heilsa's app icons: a teal heart on Ironlog's dark background.
   icon-192.png and icon-512.png have rounded corners; icon-maskable-512.png
   fills the square and keeps the heart inside the 80% safe zone Android crops to.
   No image library: plain RGBA, 4× supersampled, written as PNG with zlib.
   Usage: node "r&d/tools/make-icons.cjs" */
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const ROOT = path.resolve(__dirname, '..', '..');
const BG = [0x0d, 0x0f, 0x14], FG = [0x2e, 0xc4, 0xa6], RIM = [0x17, 0x1c, 0x26];

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, px) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4); }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
/* The classic heart curve: (x² + y² − 1)³ − x²y³ ≤ 0, for x in ±1.2, y in −1..1.3. */
const inHeart = (x, y) => { const a = x * x + y * y - 1; return a * a * a - x * x * y * y * y <= 0; };
function draw(size, { maskable }) {
  const px = Buffer.alloc(size * size * 4), SS = 4;
  const r = maskable ? 0 : size * 0.22;          // corner radius
  const scale = maskable ? 0.25 : 0.30;          // heart half-width as a share of the icon
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let cov = 0, heart = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const fx = x + (sx + 0.5) / SS, fy = y + (sy + 0.5) / SS;
      const dx = Math.max(r - fx, 0, fx - (size - r)), dy = Math.max(r - fy, 0, fy - (size - r));
      if (r && dx * dx + dy * dy > r * r) continue;   // outside the rounded square
      cov++;
      const hx = (fx - size / 2) / (size * scale), hy = -(fy - size * 0.53) / (size * scale);
      if (inHeart(hx * 1.15, hy * 1.15)) heart++;
    }
    const a = cov / (SS * SS), h = cov ? heart / cov : 0, i = (y * size + x) * 4;
    const edge = !maskable && a > 0 && a < 1;
    for (let c = 0; c < 3; c++) px[i + c] = Math.round((edge ? RIM[c] : BG[c]) * (1 - h) + FG[c] * h);
    px[i + 3] = Math.round(a * 255);
  }
  return png(size, px);
}
fs.writeFileSync(path.join(ROOT, 'icon-192.png'), draw(192, { maskable: false }));
fs.writeFileSync(path.join(ROOT, 'icon-512.png'), draw(512, { maskable: false }));
fs.writeFileSync(path.join(ROOT, 'icon-maskable-512.png'), draw(512, { maskable: true }));
console.log('icon-192.png, icon-512.png, icon-maskable-512.png written');
