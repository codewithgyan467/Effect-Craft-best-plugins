import {
  allocScratch,
  clampf,
  paramF32,
  sampleBilinear
} from "../common/ec_abi";

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  _time: f64,
  scale: f64
): i32 {
  if (nparams < 7 || width <= 0 || height <= 0) return 1;

  const progress = clampf(paramF32(params, 0) / 100.0, 0.0, 1.0);
  const mode = Mathf.round(paramF32(params, 1)) as i32;
  const blurStrength = Mathf.max(0.0, paramF32(params, 2) / 100.0);
  const flashBoost = Mathf.max(0.0, paramF32(params, 3) / 100.0);
  const rgbSplit = Mathf.max(0.0, paramF32(params, 4)) * (scale as f32) * progress;
  const cx = paramF32(params, 5);
  const cy = paramF32(params, 6);

  if (progress <= 0.0005) return 0;

  const pxBase = pixels as usize;
  const frameBytes = ((width as usize) * (height as usize)) << 4;
  const scratch = allocScratch(frameBytes + 16);
  memory.copy(scratch, pxBase, frameBytes);
  const tmp = scratch + frameBytes;

  const fw = width as f32;
  const fh = height as f32;
  const samples = 18;
  const invSamples: f32 = (1.0 as f32) / (samples as f32);
  const zoomAmount: f32 = progress * blurStrength * (0.42 as f32);
  const whipPx: f32 = progress * blurStrength * (mode <= 3 ? fw : fh) * (0.22 as f32);

  for (let y = 0; y < height; y++) {
    const fy = y as f32;
    const dy = fy - cy;
    for (let x = 0; x < width; x++) {
      const fx = x as f32;
      const dx = fx - cx;

      let accR: f32 = 0.0;
      let accG: f32 = 0.0;
      let accB: f32 = 0.0;
      let accA: f32 = 0.0;

      for (let s = 0; s < samples; s++) {
        const frac: f32 = (s as f32) * invSamples;
        let sx: f32 = fx;
        let sy: f32 = fy;

        if (mode == 0) {
          // Zoom In
          const sc: f32 = (1.0 as f32) - frac * zoomAmount;
          sx = cx + dx * sc;
          sy = cy + dy * sc;
        } else if (mode == 1) {
          // Zoom Out
          const sc: f32 = (1.0 as f32) + frac * zoomAmount * (1.15 as f32);
          sx = cx + dx * sc;
          sy = cy + dy * sc;
        } else if (mode == 2) {
          sx = fx + (frac - (0.5 as f32)) * whipPx;
        } else if (mode == 3) {
          sx = fx - (frac - (0.5 as f32)) * whipPx;
        } else if (mode == 4) {
          sy = fy + (frac - (0.5 as f32)) * whipPx;
        } else {
          sy = fy - (frac - (0.5 as f32)) * whipPx;
        }

        if (rgbSplit > 0.01 && s == 0) {
          const rx: f32 = mode >= 2 ? (mode == 2 || mode == 3 ? rgbSplit : 0.0) : (dx / Mathf.max(1.0, fw)) * rgbSplit * (2.0 as f32);
          const ry: f32 = mode >= 2 ? (mode == 4 || mode == 5 ? rgbSplit : 0.0) : (dy / Mathf.max(1.0, fh)) * rgbSplit * (2.0 as f32);
          sampleBilinear(scratch, width, height, sx + rx, sy + ry, tmp);
          const rr = load<f32>(tmp);
          sampleBilinear(scratch, width, height, sx - rx, sy - ry, tmp);
          const bb = load<f32>(tmp + 8);
          sampleBilinear(scratch, width, height, sx, sy, tmp);
          accR += rr;
          accG += load<f32>(tmp + 4);
          accB += bb;
          accA += load<f32>(tmp + 12);
        } else {
          sampleBilinear(scratch, width, height, sx, sy, tmp);
          accR += load<f32>(tmp);
          accG += load<f32>(tmp + 4);
          accB += load<f32>(tmp + 8);
          accA += load<f32>(tmp + 12);
        }
      }

      const outA: f32 = clampf(accA * invSamples, 0.0, 1.0);
      const flash: f32 = progress * flashBoost * (0.45 as f32) * outA;
      const dst = pxBase + (((y * width + x) as usize) << 4);
      store<f32>(dst, Mathf.max(0.0, accR * invSamples + flash));
      store<f32>(dst + 4, Mathf.max(0.0, accG * invSamples + flash));
      store<f32>(dst + 8, Mathf.max(0.0, accB * invSamples + flash));
      store<f32>(dst + 12, outA);
    }
  }
  return 0;
}
