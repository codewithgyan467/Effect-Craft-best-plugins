import { allocScratch, clampf, expBlurRGB, lerpf, luma, paramF32, smoothstep } from "../common/ec_abi";

@inline
function hash2i(ix: i32, iy: i32, seed: i32): f32 {
  let n: i32 = ix * 374761393 + iy * 668265263 + seed * 1442695041;
  n = (n ^ (n >>> 13)) * 1274126177;
  return (((n ^ (n >>> 16)) >>> 0) as f32) / (4294967295.0 as f32);
}

@inline
function distSeg(px: f32, py: f32, ax: f32, ay: f32, bx: f32, by: f32): f32 {
  const vx = bx - ax;
  const vy = by - ay;
  const l2 = vx * vx + vy * vy;
  if (l2 < 1e-6) return Mathf.hypot(px - ax, py - ay);
  const t = clampf(((px - ax) * vx + (py - ay) * vy) / l2, 0.0, 1.0);
  return Mathf.hypot(px - (ax + vx * t), py - (ay + vy * t));
}

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  _time: f64,
  scale: f64
): i32 {
  if (nparams < 6 || width <= 0 || height <= 0) return 1;

  const preset = Mathf.round(paramF32(params, 0)) as i32;
  const thresh = clampf(paramF32(params, 1) / (100.0 as f32), 0.0, 1.0);
  const sens = clampf(paramF32(params, 2) / (100.0 as f32), 0.0, 3.0);
  const pScale = clampf(paramF32(params, 3) / (100.0 as f32), 0.2, 2.5);
  const warmth = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 1.0);
  const mix = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.0);

  if (sens <= 0.001 || mix <= 0.001) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const blurBuf = allocScratch((count as usize) * 12);

  // Extract blurred highlight bloom mask so lens grit ONLY catches bright scene lights
  for (let i = 0; i < count; i++) {
    const src = pxBase + ((i as usize) << 4);
    const dst = blurBuf + (i as usize) * 12;
    const a = load<f32>(src + 12);
    if (a <= 1e-4) {
      store<f32>(dst, 0.0); store<f32>(dst + 4, 0.0); store<f32>(dst + 8, 0.0);
      continue;
    }
    const r = load<f32>(src) / a;
    const g = load<f32>(src + 4) / a;
    const b = load<f32>(src + 8) / a;
    const y = luma(r, g, b);
    const m = smoothstep(thresh - 0.14, thresh + 0.20, y) * a;
    store<f32>(dst, r * m);
    store<f32>(dst + 4, g * m);
    store<f32>(dst + 8, b * m);
  }

  const rad = Mathf.max(4.0, (24.0 as f32) * (scale as f32));
  expBlurRGB(blurBuf, width, height, rad, rad);

  const wF = width as f32;
  const hF = height as f32;
  const minD = Mathf.max(1.0, Mathf.min(wF, hF));
  const aspect = wF / minD;
  const hAspect = hF / minD;
  const cellFreq = (preset === 1 ? (7.5 as f32) : (10.5 as f32)) / pScale;

  const tintR = lerpf(0.95, 1.08, warmth);
  const tintG = lerpf(0.98, 0.94, warmth);
  const tintB = lerpf(1.05, 0.78, warmth);

  for (let y = 0; y < height; y++) {
    const gy = ((((y as f32) + (0.5 as f32)) / hF) * hAspect) * cellFreq;
    const iy = Mathf.floor(gy) as i32;
    for (let x = 0; x < width; x++) {
      const gx = ((((x as f32) + (0.5 as f32)) / wF) * aspect) * cellFreq;
      const ix = Mathf.floor(gx) as i32;

      const idx = y * width + x;
      const gl = blurBuf + (idx as usize) * 12;
      const gr = load<f32>(gl);
      const gg = load<f32>(gl + 4);
      const gb = load<f32>(gl + 8);
      if (gr + gg + gb < 0.015) continue;

      let lensMask: f32 = 0.0;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const cxIdx = ix + ox;
          const cyIdx = iy + oy;
          const rnd = hash2i(cxIdx, cyIdx, 919 + preset * 37);
          if (rnd < (0.45 as f32)) continue;
          const px = (cxIdx as f32) + (0.18 as f32) + hash2i(cxIdx, cyIdx, 71) * (0.64 as f32);
          const py = (cyIdx as f32) + (0.18 as f32) + hash2i(cxIdx, cyIdx, 83) * (0.64 as f32);

          if (preset === 2) {
            // Vintage lens scratches (tiny micro hairlines)
            const ang = hash2i(cxIdx, cyIdx, 97) * (3.14159 as f32);
            const hl = (0.16 as f32) + hash2i(cxIdx, cyIdx, 103) * (0.28 as f32);
            const d = distSeg(gx, gy, px - Mathf.cos(ang) * hl, py - Mathf.sin(ang) * hl, px + Mathf.cos(ang) * hl, py + Mathf.sin(ang) * hl);
            lensMask = Mathf.max(lensMask, ((1.0 as f32) - smoothstep(0.01, 0.065, d)) * (0.82 as f32));
          } else if (preset === 1) {
            // Bokeh rain droplets with subtle bright rim
            const rDrop = (0.14 as f32) + hash2i(cxIdx, cyIdx, 131) * (0.19 as f32);
            const d = Mathf.hypot(gx - px, gy - py);
            if (d < rDrop) {
              const norm = d / rDrop;
              const rim: f32 = smoothstep(0.45, 0.92, norm) * ((1.0 as f32) - smoothstep(0.92, 1.0, norm));
              lensMask = Mathf.max(lensMask, ((0.35 as f32) + rim * (1.1 as f32)) * (0.85 as f32));
            }
          } else {
            // Organic dust specks & micro bokeh smudges
            const rDust = (0.08 as f32) + hash2i(cxIdx, cyIdx, 151) * (0.18 as f32);
            const d = Mathf.hypot(gx - px, gy - py);
            if (d < rDust) {
              const disc: f32 = (1.0 as f32) - smoothstep(rDust * (0.45 as f32), rDust, d);
              lensMask = Mathf.max(lensMask, disc * ((0.55 as f32) + (0.45 as f32) * rnd));
            }
          }
        }
      }

      if (lensMask <= 0.002) continue;
      const dst = pxBase + ((idx as usize) << 4);
      const oR = load<f32>(dst);
      const oG = load<f32>(dst + 4);
      const oB = load<f32>(dst + 8);
      const flare = lensMask * sens * mix;

      store<f32>(dst, Mathf.max(0.0, oR + gr * tintR * flare));
      store<f32>(dst + 4, Mathf.max(0.0, oG + gg * tintG * flare));
      store<f32>(dst + 8, Mathf.max(0.0, oB + gb * tintB * flare));
    }
  }
  return 0;
}
