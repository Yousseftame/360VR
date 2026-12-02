// Generates favicons / app icons / social card from the white Quip logos in public/.
// White logo on the brand navy (#232F72), rounded square. Run: node tools/make-icons.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';

function readPng(file) {
  const b = fs.readFileSync(file);
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20), ct = b[25];
  const bpp = ct === 6 ? 4 : ct === 2 ? 3 : 0;
  if (!bpp) throw new Error(file + ': unsupported PNG colour type ' + ct);
  let p = 8; const idat = [];
  while (p < b.length) { const len = b.readUInt32BE(p); const t = b.toString('ascii', p + 4, p + 8); if (t === 'IDAT') idat.push(b.subarray(p + 8, p + 8 + len)); p += 12 + len; }
  const raw = zlib.inflateSync(Buffer.concat(idat)); const st = w * bpp; const o = Buffer.alloc(w * h * bpp);
  for (let y = 0; y < h; y++) { const f = raw[y * (st + 1)]; for (let x = 0; x < st; x++) { const r = raw[y * (st + 1) + 1 + x], a = x >= bpp ? o[y * st + x - bpp] : 0, u = y ? o[(y - 1) * st + x] : 0, c = x >= bpp && y ? o[(y - 1) * st + x - bpp] : 0; let v;
    if (f === 0) v = r; else if (f === 1) v = r + a; else if (f === 2) v = r + u; else if (f === 3) v = r + ((a + u) >> 1); else { const pp = a + u - c, pa = Math.abs(pp - a), pb = Math.abs(pp - u), pc = Math.abs(pp - c); v = r + (pa <= pb && pa <= pc ? a : pb <= pc ? u : c); }
    o[y * st + x] = v & 255; } }
  const rgba = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) { rgba[i*4] = o[i*bpp]; rgba[i*4+1] = o[i*bpp+1]; rgba[i*4+2] = o[i*bpp+2]; rgba[i*4+3] = bpp === 4 ? o[i*bpp+3] : 255; }
  return { w, h, data: rgba };
}
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const x of buf) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t, body) => { const l = Buffer.alloc(4); l.writeUInt32BE(body.length); const tt = Buffer.from(t); const c = Buffer.alloc(4); c.writeUInt32BE(crc(Buffer.concat([tt, body]))); return Buffer.concat([l, tt, body, c]); };
function encodePng({ w, h, data }) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) data.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
// crop to the visible (non-transparent) bounds
function trim(img) {
  let x0 = img.w, y0 = img.h, x1 = -1, y1 = -1;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) if (img.data[(y * img.w + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, d = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) img.data.copy(d, y * w * 4, ((y + y0) * img.w + x0) * 4, ((y + y0) * img.w + x1 + 1) * 4);
  return { w, h, data: d };
}
// area-averaged sample (premultiplied) -> clean downscaling
function sample(img, fx0, fy0, fx1, fy1) {
  let r = 0, g = 0, b = 0, a = 0, n = 0;
  const xs = Math.max(0, Math.floor(fx0)), xe = Math.min(img.w - 1, Math.ceil(fx1) - 1);
  const ys = Math.max(0, Math.floor(fy0)), ye = Math.min(img.h - 1, Math.ceil(fy1) - 1);
  for (let y = ys; y <= ye; y++) for (let x = xs; x <= xe; x++) { const i = (y * img.w + x) * 4, al = img.data[i + 3] / 255; r += img.data[i] * al; g += img.data[i + 1] * al; b += img.data[i + 2] * al; a += al; n++; }
  if (!n) return [0, 0, 0, 0];
  return a ? [r / a, g / a, b / a, a / n] : [0, 0, 0, 0];
}
const NAVY = [35, 47, 114];
function icon(logo, size, { pad = 0.2, radius = 0.22, bg = true, tint = null } = {}) {
  const out = { w: size, h: size, data: Buffer.alloc(size * size * 4) };
  const box = size * (1 - pad * 2), s = Math.min(box / logo.w, box / logo.h);
  // optical centring: centre the white house mark itself (the faint blue swoosh
  // under it widens the bounding box and would push the house off-centre)
  let hx0 = logo.w, hx1 = -1;
  for (let y = 0; y < logo.h; y++) for (let x = 0; x < logo.w; x++) { const i = (y * logo.w + x) * 4; if (logo.data[i + 3] > 200 && logo.data[i] > 220 && logo.data[i + 1] > 220 && logo.data[i + 2] > 220) { hx0 = Math.min(hx0, x); hx1 = Math.max(hx1, x); } }
  const lw = logo.w * s, lh = logo.h * s, rr = size * radius;
  const ox = size / 2 - ((hx0 + hx1 + 1) / 2) * s;
  const oy = (size - lh) / 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let cov = 1; // rounded-square coverage (anti-aliased)
    if (bg) { const dx = Math.max(rr - (x + 0.5), 0, (x + 0.5) - (size - rr)), dy = Math.max(rr - (y + 0.5), 0, (y + 0.5) - (size - rr)); const d = Math.hypot(dx, dy) - rr; cov = Math.min(1, Math.max(0, 0.5 - d)); }
    let [r, g, b, a] = bg ? [...NAVY, cov] : [0, 0, 0, 0];
    const lx = (x - ox) / s, ly = (y - oy) / s;
    if (lx > -1 && ly > -1 && lx < logo.w && ly < logo.h) {
      let [sr, sg, sb, sa] = sample(logo, lx, ly, lx + 1 / s, ly + 1 / s);
      // recolour the white lettering (keep the blue swoosh) for light browser themes
      if (tint && sr > 200 && sg > 200 && sb > 200) [sr, sg, sb] = tint;
      const fa = sa * (bg ? cov : 1), na = fa + a * (1 - fa);
      if (na > 0) { r = (sr * fa + r * a * (1 - fa)) / na; g = (sg * fa + g * a * (1 - fa)) / na; b = (sb * fa + b * a * (1 - fa)) / na; }
      a = na;
    }
    const i = (y * size + x) * 4; out.data[i] = r; out.data[i + 1] = g; out.data[i + 2] = b; out.data[i + 3] = Math.round(a * 255);
  }
  return out;
}
function socialCard(logo, w, h) {
  const out = { w, h, data: Buffer.alloc(w * h * 4) };
  const box = w * 0.62, s = Math.min(box / logo.w, (h * 0.5) / logo.h), lw = logo.w * s, lh = logo.h * s, ox = (w - lw) / 2, oy = (h - lh) / 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let [r, g, b] = NAVY; const lx = (x - ox) / s, ly = (y - oy) / s;
    if (lx > -1 && ly > -1 && lx < logo.w && ly < logo.h) { const [sr, sg, sb, sa] = sample(logo, lx, ly, lx + 1 / s, ly + 1 / s); r = sr * sa + r * (1 - sa); g = sg * sa + g * (1 - sa); b = sb * sa + b * (1 - sa); }
    const i = (y * w + x) * 4; out.data[i] = r; out.data[i + 1] = g; out.data[i + 2] = b; out.data[i + 3] = 255;
  }
  return out;
}
function ico(pngs) { // ICO container holding PNG images
  const head = Buffer.alloc(6); head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let off = 6 + 16 * pngs.length; const dir = [], bodies = [];
  for (const { size, buf } of pngs) { const e = Buffer.alloc(16); e[0] = size >= 256 ? 0 : size; e[1] = size >= 256 ? 0 : size; e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6); e.writeUInt32LE(buf.length, 8); e.writeUInt32LE(off, 12); off += buf.length; dir.push(e); bodies.push(buf); }
  return Buffer.concat([head, ...dir, ...bodies]);
}

const mark = trim(readPng('public/logo-quip.png'));
const word = trim(readPng('public/quip-branding-07.png'));
fs.mkdirSync('public/icons', { recursive: true });
const write = (f, img) => { fs.writeFileSync(f, encodePng(img)); console.log(f, img.w + 'x' + img.h); };
write('public/icons/apple-touch-icon.png', icon(mark, 180, { pad: 0.2, radius: 0 })); // iOS rounds it itself
write('public/icons/icon-192.png', icon(mark, 192, { pad: 0.2, radius: 0.22 }));
write('public/icons/icon-512.png', icon(mark, 512, { pad: 0.2, radius: 0.22 }));
write('public/icons/icon-maskable-512.png', icon(mark, 512, { pad: 0.28, radius: 0 }));
write('public/icons/og-image.png', socialCard(word, 1200, 630));
// Transparent tab icons: white mark for dark browser themes, navy mark for light ones
const NAVY_MARK = [35, 47, 114];
const t = (size, tint) => encodePng(icon(mark, size, { bg: false, pad: 0.04, tint }));
fs.writeFileSync('public/favicon.ico', ico([{ size: 16, buf: t(16, NAVY_MARK) }, { size: 32, buf: t(32, NAVY_MARK) }, { size: 48, buf: t(48, NAVY_MARK) }]));
fs.writeFileSync('public/icons/favicon-32-dark.png', t(32, null));
fs.writeFileSync('public/icons/favicon-32-light.png', t(32, NAVY_MARK));
const light = t(96, NAVY_MARK).toString('base64');
const dark = t(96, null).toString('base64');
fs.writeFileSync('public/favicon.svg', [
  '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 96 96">',
  '<style>.d{display:none}@media (prefers-color-scheme:dark){.l{display:none}.d{display:inline}}</style>',
  '<image class="l" width="96" height="96" href="data:image/png;base64,' + light + '"/>',
  '<image class="d" width="96" height="96" href="data:image/png;base64,' + dark + '"/>',
  '</svg>',
].join(''));
console.log('transparent favicon.ico + favicon.svg written');
