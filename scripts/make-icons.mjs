// Genera los íconos PNG de la app sin dependencias externas.
// Uso: node scripts/make-icons.mjs
import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
mkdirSync(OUT, { recursive: true });

const TOP = [0x3a, 0x9a, 0x6e];
const BOTTOM = [0x23, 0x66, 0x48];

// Distancia con signo a un rectángulo redondeado (coordenadas normalizadas 0..1).
function sdRoundBox(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  return outside + Math.min(Math.max(qx, qy), 0) - r;
}
const sdCircle = (px, py, cx, cy, r) => Math.hypot(px - cx, py - cy) - r;

// Distancia a un segmento (para el tilde).
function sdSegment(px, py, ax, ay, bx, by, r) {
  const pax = px - ax, pay = py - ay, bax = bx - ax, bay = by - ay;
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay) / (bax * bax + bay * bay)));
  return Math.hypot(pax - bax * h, pay - bay * h) - r;
}

function draw(size, { rounded }) {
  const px = Buffer.alloc(size * size * 4);
  const cov = (d) => Math.max(0, Math.min(1, 0.5 - d * size));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size, v = (y + 0.5) / size;
      const bgA = rounded ? cov(sdRoundBox(u, v, 0.5, 0.5, 0.5, 0.5, 0.22)) : 1;
      let r = TOP[0] + (BOTTOM[0] - TOP[0]) * v;
      let g = TOP[1] + (BOTTOM[1] - TOP[1]) * v;
      let b = TOP[2] + (BOTTOM[2] - TOP[2]) * v;

      // Glifo: lista de 3 renglones, el primero con tilde (todo dentro de la zona segura 0.2–0.8).
      let fg = 0;
      const rows = [0.36, 0.5, 0.64];
      rows.forEach((ry, i) => {
        fg = Math.max(fg, cov(sdRoundBox(u, v, 0.565, ry, 0.135, 0.028, 0.028)) * (i === 0 ? 0.55 : 1));
        if (i === 0) {
          const d = Math.min(
            sdSegment(u, v, 0.285, ry, 0.315, ry + 0.03, 0.02),
            sdSegment(u, v, 0.315, ry + 0.03, 0.37, ry - 0.035, 0.02),
          );
          fg = Math.max(fg, cov(d));
        } else {
          fg = Math.max(fg, cov(sdCircle(u, v, 0.325, ry, 0.032)));
        }
      });
      r += (255 - r) * fg; g += (255 - g) * fg; b += (255 - b) * fg;

      const o = (y * size + x) * 4;
      px[o] = Math.round(r); px[o + 1] = Math.round(g); px[o + 2] = Math.round(b);
      px[o + 3] = Math.round(bgA * 255);
    }
  }
  return encodePng(size, size, px);
}

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td) >>> 0);
  return Buffer.concat([len, td, crc]);
}

function encodePng(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const targets = [
  ['icon-192.png', 192, true],
  ['icon-512.png', 512, true],
  ['maskable-512.png', 512, false],
  ['apple-touch-icon.png', 180, false],
  ['favicon-32.png', 32, true],
];
for (const [name, size, rounded] of targets) {
  writeFileSync(path.join(OUT, name), draw(size, { rounded }));
  console.log('✓', name);
}
