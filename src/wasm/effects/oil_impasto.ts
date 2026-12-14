import { allocScratch, clampf, lerpf, luma, paramF32 } from "../common/ec_abi";

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  _time: f64,
  scale: f64
): i32 {
  if (nparams < 4 || width <= 0 || height <= 0) return 1;

  const r = Mathf.max(1.0, Mathf.min(4.0, Mathf.round(paramF32(params, 0)))) as i32;
  const satBoost = paramF32(params, 1) / (100.0 as f32);
  const contrast = clampf(paramF32(params, 2) / (100.0 as f32), 0.0, 0.85);
  const mix = clampf(paramF32(params, 3) / (100.0 as f32), 0.0, 1.0);
  if (mix <= 0.0005) return 0;

  const _sc = scale;
  const count = width * height;
  const byteLen = (count as usize) << 4;
  const pxBase = pixels as usize;
  const scratch = allocScratch(byteLen);
  memory.copy(scratch, pxBase, byteLen);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let bestVar: f32 = 1e9;
      let bestR: f32 = 0.0;
      let bestG: f32 = 0.0;
      let bestB: f32 = 0.0;

      for (let q = 0; q < 4; q++) {
        const x0 = (q & 1) === 0 ? x - r : x;
        const x1 = (q & 1) === 0 ? x : x + r;
        const y0 = (q & 2) === 0 ? y - r : y;
        const y1 = (q & 2) === 0 ? y : y + r;

        let sr: f32 = 0.0, sg: f32 = 0.0, sb: f32 = 0.0;
        let sl: f32 = 0.0, sl2: f32 = 0.0;
        let n: f32 = 0.0;

        for (let yy = y0; yy <= y1; yy++) {
          const cy = yy < 0 ? 0 : yy >= height ? height - 1 : yy;
          for (let xx = x0; xx <= x1; xx++) {
            const cx = xx < 0 ? 0 : xx >= width ? width - 1 : xx;
            const p = scratch + (((cy * width + cx) as usize) << 4);
            const pr = load<f32>(p);
            const pg = load<f32>(p + 4);
            const pb = load<f32>(p + 8);
            const lum = luma(pr, pg, pb);
            sr += pr; sg += pg; sb += pb;
            sl += lum; sl2 += lum * lum;
            n += (1.0 as f32);
          }
        }
        const invN: f32 = (1.0 as f32) / Mathf.max(1.0 as f32, n);
        const meanL: f32 = sl * invN;
        const variance: f32 = sl2 * invN - meanL * meanL;
        if (variance < bestVar) {
          bestVar = variance;
          bestR = sr * invN;
          bestG = sg * invN;
          bestB = sb * invN;
        }
      }

      const bl = luma(bestR, bestG, bestB);
      let or = clampf(bl + (bestR - bl) * ((1.0 as f32) + satBoost), 0.0, 1.0);
      let og = clampf(bl + (bestG - bl) * ((1.0 as f32) + satBoost), 0.0, 1.0);
      let ob = clampf(bl + (bestB - bl) * ((1.0 as f32) + satBoost), 0.0, 1.0);

      if (contrast > 0.005) {
        const cf = (1.0 as f32) + contrast * (1.5 as f32);
        or = clampf((or - (0.5 as f32)) * cf + (0.5 as f32), 0.0, 1.0);
        og = clampf((og - (0.5 as f32)) * cf + (0.5 as f32), 0.0, 1.0);
        ob = clampf((ob - (0.5 as f32)) * cf + (0.5 as f32), 0.0, 1.0);
      }

      const dst = pxBase + (((y * width + x) as usize) << 4);
      store<f32>(dst, lerpf(load<f32>(dst), or, mix));
      store<f32>(dst + 4, lerpf(load<f32>(dst + 4), og, mix));
      store<f32>(dst + 8, lerpf(load<f32>(dst + 8), ob, mix));
    }
  }
  return 0;
}
