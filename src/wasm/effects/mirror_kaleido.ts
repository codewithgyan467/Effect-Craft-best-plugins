import { allocScratch, clampf, lerpf, paramF32, sampleBilinear } from "../common/ec_abi";

@inline
function foldMirror01(v: f32): f32 {
  const m: f32 = v - Mathf.floor(v * (0.5 as f32)) * (2.0 as f32);
  return m > (1.0 as f32) ? (2.0 as f32) - m : m;
}

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  time: f64,
  scale: f64
): i32 {
  if (nparams < 6 || width <= 0 || height <= 0) return 1;

  const mode = Mathf.round(paramF32(params, 0)) as i32;
  const segs = Mathf.max(2.0, Mathf.round(paramF32(params, 1)));
  const angDeg = paramF32(params, 2);
  const zoom = Mathf.max(0.4, paramF32(params, 3) / (100.0 as f32));
  const drift = paramF32(params, 4) * (0.45 as f32);
  const mix = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.0);
  if (mix <= 0.0005) return 0;

  const count = width * height;
  const byteLen = (count as usize) << 4;
  const pxBase = pixels as usize;
  const scratch = allocScratch(byteLen + 16);
  memory.copy(scratch, pxBase, byteLen);
  const tmpPx = scratch + byteLen;

  const wF = width as f32;
  const hF = height as f32;
  const halfW = wF * (0.5 as f32);
  const halfH = hF * (0.5 as f32);
  const pi: f32 = 3.1415927;
  const tau: f32 = 6.2831855;
  const spinRad: f32 = ((angDeg + (time as f32) * drift) * pi) / (180.0 as f32);
  const sector: f32 = tau / (segs * (2.0 as f32));
  const sectorSpan: f32 = sector * (2.0 as f32);
  const cosS = Mathf.cos(spinRad);
  const sinS = Mathf.sin(spinRad);
  const invZoom = (1.0 as f32) / zoom;
  const _sc = scale;

  for (let y = 0; y < height; y++) {
    const ny = (((y as f32) + (0.5 as f32)) - halfH) / hF;
    for (let x = 0; x < width; x++) {
      const nx = (((x as f32) + (0.5 as f32)) - halfW) / wF;
      let sx: f32 = 0.0;
      let sy: f32 = 0.0;

      if (mode === 1) {
        const u = ((x as f32) + (0.5 as f32)) / wF;
        const mu = u > (0.5 as f32) ? (1.0 as f32) - u : u;
        sx = (mu - (0.5 as f32)) * invZoom * wF + halfW;
        sy = (((y as f32) + (0.5 as f32)) - halfH) * invZoom + halfH;
      } else if (mode === 2) {
        const v = ((y as f32) + (0.5 as f32)) / hF;
        const mv = v > (0.5 as f32) ? (1.0 as f32) - v : v;
        sx = (((x as f32) + (0.5 as f32)) - halfW) * invZoom + halfW;
        sy = (mv - (0.5 as f32)) * invZoom * hF + halfH;
      } else if (mode === 0) {
        const ax = (nx * cosS - ny * sinS) * invZoom + (0.5 as f32);
        const ay = (nx * sinS + ny * cosS) * invZoom + (0.5 as f32);
        sx = foldMirror01(ax * (2.0 as f32)) * (wF - (1.0 as f32));
        sy = foldMirror01(ay * (2.0 as f32)) * (hF - (1.0 as f32));
      } else {
        const rx = nx;
        const ry = ny * (hF / Mathf.max(1.0, wF));
        const r = Mathf.sqrt(rx * rx + ry * ry) * invZoom;
        let a = Mathf.atan2(ry, rx) - spinRad;
        a = a - Mathf.floor(a / sectorSpan) * sectorSpan;
        if (a > sector) a = sectorSpan - a;
        const fx = r * Mathf.cos(a) * wF + halfW;
        const fy = r * Mathf.sin(a) * wF + halfH;
        sx = foldMirror01(fx / Mathf.max(1.0, wF)) * (wF - (1.0 as f32));
        sy = foldMirror01(fy / Mathf.max(1.0, hF)) * (hF - (1.0 as f32));
      }

      sampleBilinear(scratch, width, height, sx - (0.5 as f32), sy - (0.5 as f32), tmpPx);

      const idx = y * width + x;
      const dst = pxBase + ((idx as usize) << 4);
      store<f32>(dst, lerpf(load<f32>(dst), load<f32>(tmpPx), mix));
      store<f32>(dst + 4, lerpf(load<f32>(dst + 4), load<f32>(tmpPx + 4), mix));
      store<f32>(dst + 8, lerpf(load<f32>(dst + 8), load<f32>(tmpPx + 8), mix));
      store<f32>(dst + 12, clampf(lerpf(load<f32>(dst + 12), load<f32>(tmpPx + 12), mix), 0.0, 1.0));
    }
  }
  return 0;
}
