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
  const prog = clampf(paramF32(params, 1) / (100.0 as f32), 0.0, 1.0);
  const twistDeg = paramF32(params, 2);
  const taps = Mathf.max(3.0, Mathf.min(18.0, Mathf.round(paramF32(params, 3)))) as i32;
  const chroma = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 1.0);
  const mix = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.0);
  if (prog <= 0.002 || mix <= 0.0005) return 0;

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
  const invDim = (1.0 as f32) / Mathf.max(1.0, Mathf.min(wF, hF) * (0.5 as f32));
  const twistRad = (twistDeg * (3.1415927 as f32)) / (180.0 as f32) * prog;
  const invTaps: f32 = (1.0 as f32) / (taps as f32);
  const _sc = scale;

  for (let y = 0; y < height; y++) {
    const dy = (y as f32) + (0.5 as f32) - halfH;
    for (let x = 0; x < width; x++) {
      const dx = (x as f32) + (0.5 as f32) - halfW;
      const r = Mathf.sqrt(dx * dx + dy * dy) * invDim;

      let accR: f32 = 0.0, accG: f32 = 0.0, accB: f32 = 0.0, accA: f32 = 0.0;
      for (let s = 0; s < taps; s++) {
        const f = ((s as f32) * invTaps) * prog;
        let sx: f32 = dx;
        let sy: f32 = dy;

        if (mode === 1) {
          // Jelly elastic aspect squash + radial pinch
          const sqX = (1.0 as f32) + f * (0.38 as f32);
          const sqY = (1.0 as f32) - f * (0.28 as f32);
          const pinch = (1.0 as f32) - f * (0.24 as f32) * Mathf.exp(-r * (1.2 as f32));
          sx = dx * sqX * pinch;
          sy = dy * sqY * pinch;
        } else if (mode === 2) {
          // Spiral twist zoom
          const a = f * twistRad * ((1.2 as f32) - r * (0.35 as f32));
          const c = Mathf.cos(a);
          const sn = Mathf.sin(a);
          const zm = (1.0 as f32) - f * (0.28 as f32);
          sx = (dx * c - dy * sn) * zm;
          sy = (dx * sn + dy * c) * zm;
        } else if (mode === 3) {
          // Heartbeat pulse scale + slight radial snap
          const pulse = (1.0 as f32) - f * (0.32 as f32);
          sx = dx * pulse;
          sy = dy * pulse;
        } else {
          // Zoom through warp + mild barrel
          const z = (1.0 as f32) - f * ((0.38 as f32) + r * (0.12 as f32));
          sx = dx * z;
          sy = dy * z;
        }

        sampleBilinear(scratch, width, height, halfW + sx - (0.5 as f32), halfH + sy - (0.5 as f32), tmpPx);
        accR += load<f32>(tmpPx);
        accG += load<f32>(tmpPx + 4);
        accB += load<f32>(tmpPx + 8);
        accA += load<f32>(tmpPx + 12);
      }

      let outR = accR * invTaps;
      let outB = accB * invTaps;
      const outG = accG * invTaps;
      const outA = accA * invTaps;

      // Edge chroma fringing driven by progress & distance
      if (chroma > 0.01) {
        const shift = r * prog * chroma * (12.0 as f32);
        sampleBilinear(scratch, width, height, halfW + dx * ((1.0 as f32) - shift * (0.01 as f32)) - (0.5 as f32), halfH + dy * ((1.0 as f32) - shift * (0.01 as f32)) - (0.5 as f32), tmpPx);
        outR = lerpf(outR, load<f32>(tmpPx), chroma * (0.55 as f32));
      }

      const dst = pxBase + (((y * width + x) as usize) << 4);
      store<f32>(dst, lerpf(load<f32>(dst), outR, mix));
      store<f32>(dst + 4, lerpf(load<f32>(dst + 4), outG, mix));
      store<f32>(dst + 8, lerpf(load<f32>(dst + 8), outB, mix));
      store<f32>(dst + 12, clampf(lerpf(load<f32>(dst + 12), outA, mix), 0.0, 1.0));
    }
  }
  return 0;
}
