import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { spawnSync } from "node:child_process";

const ROOT = path.resolve(import.meta.dirname, "..");
const TEX_DIR = path.join(ROOT, "assets", "textures", "editorial");
fs.mkdirSync(TEX_DIR, { recursive: true });

// CRC32 table for pure-Node PNG encoding
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const tBuf = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([tBuf, data])), 0);
  return Buffer.concat([len, tBuf, data, crc]);
}
function writePngRgba(outPath, w, h, rgba) {
  const stride = w * 4;
  const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    const rowOff = y * (stride + 1);
    raw[rowOff] = 0; // filter 0
    rgba.copy(raw, rowOff + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const idat = zlib.deflateSync(raw, { level: 6 });
  const out = Buffer.concat([sig, pngChunk("IHDR", ihdr), pngChunk("IDAT", idat), pngChunk("IEND", Buffer.alloc(0))]);
  fs.writeFileSync(outPath, out);
}
function writeJpgRgb(outPath, w, h, rgb) {
  const pyCode = [
    "import sys",
    "from PIL import Image",
    `w, h = ${w}, ${h}`,
    "data = sys.stdin.buffer.read()",
    "img = Image.frombytes('RGB', (w, h), data)",
    `img.save(${JSON.stringify(outPath)}, 'JPEG', quality=92, optimize=True)`
  ].join("; ");
  const res = spawnSync("python", ["-c", pyCode], { input: rgb, encoding: "utf8" });
  if (res.status !== 0) {
    throw new Error(`Failed saving JPEG ${outPath}: ${res.stderr || res.stdout}`);
  }
}

// Fast deterministic integer hash & 2D value fBm
function hash2i(ix, iy, seed) {
  let n = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2i(ix, iy, seed);
  const b = hash2i(ix + 1, iy, seed);
  const c = hash2i(ix, iy + 1, seed);
  const d = hash2i(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function fbm(x, y, seed, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += vnoise(x * freq, y * freq, seed + o * 97) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}
const clampByte = (v) => Math.max(0, Math.min(255, Math.round(v)));

const ITEMS = [];

// 1. tex_kraft_paper_wrinkled.jpg (1280x720)
{
  const w = 1280, h = 720;
  const rgb = Buffer.alloc(w * h * 3);
  const creases = [
    { nx: 0.65, ny: 0.76, off: 0.15, f: 3.1 },
    { nx: -0.78, ny: 0.62, off: -0.22, f: 4.4 },
    { nx: 0.25, ny: -0.96, off: 0.41, f: 2.6 },
    { nx: 0.91, ny: 0.41, off: -0.35, f: 5.2 }
  ];
  for (let y = 0; y < h; y++) {
    const ny = y / h - 0.5;
    for (let x = 0; x < w; x++) {
      const nx = x / w - 0.5;
      const base = fbm(x * 0.012, y * 0.012, 101, 4);
      const fiber = fbm(x * 0.16, y * 0.045, 202, 2);
      const fine = hash2i(x, y, 303);
      let fold = 0;
      for (const cr of creases) {
        const d = nx * cr.nx + ny * cr.ny + cr.off + (base - 0.5) * 0.18;
        const ridge = Math.abs(Math.sin(d * cr.f * Math.PI));
        fold += (ridge - 0.55) * 18;
      }
      const vign = 1 - (nx * nx + ny * ny) * 0.34;
      const tone = (base * 26 + fiber * 14 + (fine - 0.5) * 14 + fold) * vign;
      const p = (y * w + x) * 3;
      rgb[p] = clampByte((206 + tone * 0.85) * vign);
      rgb[p + 1] = clampByte((183 + tone * 0.80) * vign);
      rgb[p + 2] = clampByte((147 + tone * 0.72) * vign);
    }
  }
  const file = "tex_kraft_paper_wrinkled.jpg";
  writeJpgRgb(path.join(TEX_DIR, file), w, h, rgb);
  ITEMS.push({ id: "tex_kraft_paper_wrinkled", file, name: "Wrinkled Kraft Paper Backdrop", type: "image", license: "CC0", width: w, height: h });
}

// 2. tex_archival_newsprint.jpg (1280x720)
{
  const w = 1280, h = 720;
  const rgb = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) {
    const ny = y / h - 0.5;
    for (let x = 0; x < w; x++) {
      const nx = x / w - 0.5;
      const pulp = fbm(x * 0.02, y * 0.02, 404, 4);
      const tooth = vnoise(x * 0.35, y * 0.35, 505);
      const fleck = hash2i(x, y, 606) > 0.992 ? -24 : 0;
      const halftone = Math.sin(x * 0.9) * Math.sin(y * 0.9) * 2.2;
      const edgeBurn = 1 - Math.pow(Math.max(Math.abs(nx), Math.abs(ny)) * 1.42, 2.2) * 0.14;
      const luma = (232 + (pulp - 0.5) * 20 + (tooth - 0.5) * 12 + fleck + halftone) * edgeBurn;
      const p = (y * w + x) * 3;
      rgb[p] = clampByte(luma + 4);
      rgb[p + 1] = clampByte(luma);
      rgb[p + 2] = clampByte(luma - 12);
    }
  }
  const file = "tex_archival_newsprint.jpg";
  writeJpgRgb(path.join(TEX_DIR, file), w, h, rgb);
  ITEMS.push({ id: "tex_archival_newsprint", file, name: "Aged Archival Newsprint Sheet", type: "image", license: "CC0", width: w, height: h });
}

// 3. tex_torn_paper_edge_mask.png (1280x480 RGBA)
{
  const w = 1280, h = 480;
  const rgba = Buffer.alloc(w * h * 4);
  for (let x = 0; x < w; x++) {
    const topTear = 38 + fbm(x * 0.032, 0.5, 701, 4) * 34 + (vnoise(x * 0.22, 1.3, 702) - 0.5) * 9;
    const botTear = h - (38 + fbm(x * 0.035, 7.2, 703, 4) * 34 + (vnoise(x * 0.24, 3.7, 704) - 0.5) * 9);
    for (let y = 0; y < h; y++) {
      const distTop = y - topTear;
      const distBot = botTear - y;
      const d = Math.min(distTop, distBot);
      const fiber = fbm(x * 0.08, y * 0.08, 705, 3);
      let alpha = 0;
      let tint = 244;
      if (d > 5) {
        alpha = 255;
        tint = 242 + (fiber - 0.5) * 14;
      } else if (d > -3) {
        // Torn white pulp deckled fiber rim
        const t = Math.max(0, Math.min(1, (d + 3) / 8));
        alpha = Math.round(t * (205 + fiber * 50));
        tint = 248;
      }
      const p = (y * w + x) * 4;
      rgba[p] = clampByte(tint + 2);
      rgba[p + 1] = clampByte(tint);
      rgba[p + 2] = clampByte(tint - 8);
      rgba[p + 3] = clampByte(alpha);
    }
  }
  const file = "tex_torn_paper_edge_mask.png";
  writePngRgba(path.join(TEX_DIR, file), w, h, rgba);
  ITEMS.push({ id: "tex_torn_paper_edge_mask", file, name: "Organic Torn Paper Strip", type: "image", license: "CC0", width: w, height: h });
}

// 4. tex_masking_tape_strip.png (640x180 RGBA)
{
  const w = 640, h = 180;
  const rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    const serLeft = 22 + Math.abs(((y % 14) - 7)) * 1.4 + fbm(0.2, y * 0.09, 801, 2) * 10;
    const serRight = w - (22 + Math.abs((((y + 5) % 14) - 7)) * 1.4 + fbm(1.7, y * 0.09, 802, 2) * 10);
    for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 4;
      const inY = y >= 14 && y <= h - 14;
      const inX = x >= serLeft && x <= serRight;
      if (!inY || !inX) {
        rgba[p] = rgba[p + 1] = rgba[p + 2] = rgba[p + 3] = 0;
        continue;
      }
      const crepe = Math.sin(x * 0.17 + fbm(x * 0.03, y * 0.03, 803, 3) * 4) * 6;
      const grain = (vnoise(x * 0.25, y * 0.25, 804) - 0.5) * 14;
      const edgeFade = Math.min(1, (Math.min(y - 14, h - 14 - y) / 5), (Math.min(x - serLeft, serRight - x) / 4));
      rgba[p] = clampByte(233 + crepe + grain);
      rgba[p + 1] = clampByte(217 + crepe + grain * 0.9);
      rgba[p + 2] = clampByte(169 + crepe * 0.8 + grain * 0.8);
      rgba[p + 3] = clampByte(edgeFade * (206 + grain));
    }
  }
  const file = "tex_masking_tape_strip.png";
  writePngRgba(path.join(TEX_DIR, file), w, h, rgba);
  ITEMS.push({ id: "tex_masking_tape_strip", file, name: "Semi-Translucent Masking Tape", type: "image", license: "CC0", width: w, height: h });
}

// 5. tex_35mm_film_gate_frame.png (1280x720 RGBA)
{
  const w = 1280, h = 720;
  const rgba = Buffer.alloc(w * h * 4);
  const padX = 116, padY = 44, rad = 18;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 4;
      // Rounded inner transparent gate window
      const ix = Math.max(0, Math.abs(x - w * 0.5) - (w * 0.5 - padX - rad));
      const iy = Math.max(0, Math.abs(y - h * 0.5) - (h * 0.5 - padY - rad));
      const gateDist = Math.hypot(ix, iy) - rad;
      if (gateDist < 0) {
        // Subtle warm halation glow bleeding ~6px inside frame corner
        const hal = Math.max(0, 1 + gateDist / 6);
        rgba[p] = 220;
        rgba[p + 1] = 85;
        rgba[p + 2] = 35;
        rgba[p + 3] = clampByte(hal * hal * 42);
        continue;
      }
      // Sprocket holes down left & right rails
      const inLeftRail = x >= 24 && x <= 74;
      const inRightRail = x >= w - 74 && x <= w - 24;
      const spY = (y % 90);
      if ((inLeftRail || inRightRail) && spY >= 24 && spY <= 66) {
        rgba[p] = rgba[p + 1] = rgba[p + 2] = rgba[p + 3] = 0;
        continue;
      }
      const rim = Math.max(0, 1 - gateDist / 3.5);
      const gr = (hash2i(x, y, 901) - 0.5) * 10;
      rgba[p] = clampByte(18 + rim * 28 + gr);
      rgba[p + 1] = clampByte(16 + rim * 12 + gr);
      rgba[p + 2] = clampByte(15 + gr);
      rgba[p + 3] = 248;
    }
  }
  const file = "tex_35mm_film_gate_frame.png";
  writePngRgba(path.join(TEX_DIR, file), w, h, rgba);
  ITEMS.push({ id: "tex_35mm_film_gate_frame", file, name: "35mm Sprocket Film Gate Frame", type: "image", license: "CC0", width: w, height: h });
}

// 6. tex_dust_scratches_overlay.png (1280x720 RGBA highlights on transparent)
{
  const w = 1280, h = 720;
  const rgba = Buffer.alloc(w * h * 4);
  // Subtle micro emulsion grain
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    const x = i % w, y = Math.floor(i / w);
    const n = hash2i(x, y, 1001);
    if (n > 0.985) {
      const a = Math.round(((n - 0.985) / 0.015) * 95);
      rgba[p] = 246;
      rgba[p + 1] = 242;
      rgba[p + 2] = 232;
      rgba[p + 3] = a;
    }
  }
  // Organic vertical & angled hairline scratches
  for (let s = 0; s < 22; s++) {
    const sx = Math.floor(hash2i(s, 11, 1002) * w);
    const y0 = Math.floor(hash2i(s, 22, 1003) * (h * 0.7));
    const len = 45 + Math.floor(hash2i(s, 33, 1004) * 260);
    const drift = (hash2i(s, 44, 1005) - 0.5) * 0.08;
    for (let dy = 0; dy < len; dy++) {
      const y = y0 + dy;
      const x = Math.round(sx + dy * drift + Math.sin(dy * 0.06 + s) * 1.6);
      if (x < 0 || x >= w || y < 0 || y >= h) continue;
      const env = Math.sin((dy / len) * Math.PI);
      const p = (y * w + x) * 4;
      rgba[p] = 250;
      rgba[p + 1] = 245;
      rgba[p + 2] = 235;
      rgba[p + 3] = Math.max(rgba[p + 3], clampByte(140 * env));
    }
  }
  // Tiny curved dust lint
  for (let d = 0; d < 45; d++) {
    const cx = hash2i(d, 55, 1006) * w;
    const cy = hash2i(d, 66, 1007) * h;
    const r = 1.2 + hash2i(d, 77, 1008) * 3.2;
    for (let oy = -4; oy <= 4; oy++) {
      for (let ox = -4; ox <= 4; ox++) {
        const px = Math.round(cx + ox), py = Math.round(cy + oy);
        if (px < 0 || px >= w || py < 0 || py >= h) continue;
        const dist = Math.hypot(ox, oy);
        if (dist <= r) {
          const p = (py * w + px) * 4;
          rgba[p] = 252;
          rgba[p + 1] = 248;
          rgba[p + 2] = 240;
          rgba[p + 3] = Math.max(rgba[p + 3], clampByte((1 - dist / r) * 185));
        }
      }
    }
  }
  const file = "tex_dust_scratches_overlay.png";
  writePngRgba(path.join(TEX_DIR, file), w, h, rgba);
  ITEMS.push({ id: "tex_dust_scratches_overlay", file, name: "Analog Dust & Scratches Overlay", type: "image", license: "CC0", width: w, height: h });
}

// 7. tex_editorial_grid_dot.png (1280x720 RGBA minimalist Swiss dot matrix + crosshairs)
{
  const w = 1280, h = 720;
  const rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const mx = x % 24;
      const my = y % 24;
      const cx = x % 120;
      const cy = y % 120;
      let a = 0;
      if ((mx === 0 || mx === 1) && (my === 0 || my === 1)) {
        a = (mx === 0 && my === 0) ? 140 : 48;
      }
      if ((cx === 0 && Math.abs(cy - (cy > 60 ? 120 : 0)) <= 4) || (cy === 0 && Math.abs(cx - (cx > 60 ? 120 : 0)) <= 4)) {
        a = Math.max(a, 155);
      }
      if (a > 0) {
        const p = (y * w + x) * 4;
        rgba[p] = 148;
        rgba[p + 1] = 163;
        rgba[p + 2] = 184;
        rgba[p + 3] = a;
      }
    }
  }
  const file = "tex_editorial_grid_dot.png";
  writePngRgba(path.join(TEX_DIR, file), w, h, rgba);
  ITEMS.push({ id: "tex_editorial_grid_dot", file, name: "Minimalist Swiss Dot Blueprint Grid", type: "image", license: "CC0", width: w, height: h });
}

// 8. tex_glass_frosted_noise.png (1024x1024 RGBA fine specular acrylic frosting)
{
  const w = 1024, h = 1024;
  const rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    const ny = y / h;
    const sheen = Math.max(0, 1 - ny * 2.2) * 28;
    for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 4;
      const n = hash2i(x, y, 1201);
      const spec = n > 0.5 ? (n - 0.5) * 62 : 0;
      rgba[p] = 240;
      rgba[p + 1] = 248;
      rgba[p + 2] = 255;
      rgba[p + 3] = clampByte(spec + sheen);
    }
  }
  const file = "tex_glass_frosted_noise.png";
  writePngRgba(path.join(TEX_DIR, file), w, h, rgba);
  ITEMS.push({ id: "tex_glass_frosted_noise", file, name: "Micro-Frosted Glass Acrylic Grain", type: "image", license: "CC0", width: w, height: h });
}

fs.writeFileSync(path.join(TEX_DIR, "manifest.json"), JSON.stringify(ITEMS, null, 2) + "\n", "utf8");
console.log(`Generated ${ITEMS.length} CC0 editorial textures in assets/textures/editorial/`);
