import { allocScratch, clampf, lerpf, paramF32, sampleBilinear } from "../common/ec_abi";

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

  const mode = Mathf.round(paramF32(params, 0)) as i32;
  const amount = clampf(paramF32(params, 1) / (100.0 as f32), 0.0, 1.0);
  const cx = clampf(paramF32(params, 2) / (100.0 as f32), 0.0, 1.0) * (width as f32);
  const cy = clampf(paramF32(params, 3) / (100.0 as f32), 0.0, 1.0) * (height as f32);
  const taps = Mathf.max(4.0, Mathf.min(24.0, Mathf.round(paramF32(params, 4)))) as i32;
  const mix = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.0);
  if (amount <= 0.002 || mix <= 0.0005) return 0;

  const count = width * height;
  const byteLen = (count as usize) << 4;
  const pxBase = pixels as usize;
  const scratch = allocScratch(byteLen + 16);
  memory.copy(scratch, pxBase, byteLen);
  const tmpPx = scratch + byteLen;

  const invTaps: f32 = (1.0 as f32) / (taps as f32);
  const scF: f32 = Mathf.max(0.35, scale as f32);
  const maxZoom: f32 = amount * (0.46 as f32) * scF;
  const maxSpin: f32 = amount * (0.34 as f32) * scF;

  for (let y = 0; y < height; y++) {
    const dy = (y as f32) + (0.5 as f32) - cy;
    for (let x = 0; x < width; x++) {
      const dx = (x as f32) + (0.5 as f32) - cx;
      let accR: f32 = 0.0;
      let accG: f32 = 0.0;
      let accB: f32 = 0.0;
      let accA: f32 = 0.0;

      for (let s = 0; s < taps; s++) {
        const t = ((s as f32) * invTaps) - (0.5 as f32);
        let sx: f32 = 0.0;
        let sy: f32 = 0.0;
        if (mode === 1) {
          const ang = t * maxSpin;
          const c = Mathf.cos(ang);
          const sn = Mathf.sin(ang);
          sx = cx + dx * c - dy * sn - (0.5 as f32);
          sy = cy + dx * sn + dy * c - (0.5 as f32);
        } else {
          const z = (1.0 as f32) - (s as f32) * invTaps * maxZoom;
          sx = cx + dx * z - (0.5 as f32);
          sy = cy + dy * z - (0.5 as f32);
        }
        sampleBilinear(scratch, width, height, sx, sy, tmpPx);
        accR += load<f32>(tmpPx);
        accG += load<f32>(tmpPx + 4);
        accB += load<f32>(tmpPx + 8);
        accA += load<f32>(tmpPx + 12);
      }

      const idx = y * width + x;
      const dst = pxBase + ((idx as usize) << 4);
      store<f32>(dst, lerpf(load<f32>(dst), accR * invTaps, mix));
      store<f32>(dst + 4, lerpf(load<f32>(dst + 4), accG * invTaps, mix));
      store<f32>(dst + 8, lerpf(load<f32>(dst + 8), accB * invTaps, mix));
      store<f32>(dst + 12, clampf(lerpf(load<f32>(dst + 12), accA * invTaps, mix), 0.0, 1.0));
    }
  }
  return 0;
}
