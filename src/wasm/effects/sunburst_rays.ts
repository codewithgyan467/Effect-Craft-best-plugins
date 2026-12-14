import { allocScratch, clampf, lerpf, luma, paramF32, sampleBilinear, smoothstep } from "../common/ec_abi";

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  _time: f64,
  scale: f64
): i32 {
  if (nparams < 10 || width <= 0 || height <= 0) return 1;

  const thresh = clampf(paramF32(params, 0) / (100.0 as f32), 0.02, 0.96);
  const rayLen = clampf(paramF32(params, 1) / (100.0 as f32), 0.02, 1.0) * (0.48 as f32);
  const boost = Mathf.max(0.0, paramF32(params, 2) / (100.0 as f32));
  const rr = paramF32(params, 3);
  const rg = paramF32(params, 4);
  const rb = paramF32(params, 5);
  const ox = clampf(paramF32(params, 7) / (100.0 as f32), 0.0, 1.0) * (width as f32);
  const oy = clampf(paramF32(params, 8) / (100.0 as f32), 0.0, 1.0) * (height as f32);
  const mix = clampf(paramF32(params, 9) / (100.0 as f32), 0.0, 1.0);
  if (mix <= 0.0005 || boost <= 0.001) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const scratch = allocScratch((count as usize) * 16 + 16);
  const maskBuf = scratch;
  const tmpPx = scratch + ((count as usize) << 4);

  for (let i = 0; i < count; i++) {
    const s = pxBase + ((i as usize) << 4);
    const d = maskBuf + ((i as usize) << 4);
    const r = load<f32>(s);
    const g = load<f32>(s + 4);
    const b = load<f32>(s + 8);
    const a = load<f32>(s + 12);
    const lum = luma(r, g, b);
    const w = smoothstep(thresh, Mathf.min(1.0, thresh + (0.28 as f32)), lum);
    store<f32>(d, r * w);
    store<f32>(d + 4, g * w);
    store<f32>(d + 8, b * w);
    store<f32>(d + 12, a);
  }

  const taps: i32 = 16;
  const invTaps: f32 = (1.0 as f32) / (taps as f32);
  const scF: f32 = Mathf.max(0.35, scale as f32);
  const _sc = scF;

  for (let y = 0; y < height; y++) {
    const fy = (y as f32) + (0.5 as f32);
    const toY = oy - fy;
    for (let x = 0; x < width; x++) {
      const fx = (x as f32) + (0.5 as f32);
      const toX = ox - fx;

      let accR: f32 = 0.0;
      let accG: f32 = 0.0;
      let accB: f32 = 0.0;
      let weight: f32 = 1.0;

      for (let s = 0; s < taps; s++) {
        const u = (s as f32) * invTaps * rayLen;
        sampleBilinear(maskBuf, width, height, fx + toX * u - (0.5 as f32), fy + toY * u - (0.5 as f32), tmpPx);
        accR += load<f32>(tmpPx) * weight;
        accG += load<f32>(tmpPx + 4) * weight;
        accB += load<f32>(tmpPx + 8) * weight;
        weight *= (0.93 as f32);
      }

      const norm = invTaps * boost * (1.25 as f32);
      const rayR = accR * norm * rr;
      const rayG = accG * norm * rg;
      const rayB = accB * norm * rb;

      const dst = pxBase + (((y * width + x) as usize) << 4);
      const or = load<f32>(dst);
      const og = load<f32>(dst + 4);
      const ob = load<f32>(dst + 8);
      const oa = load<f32>(dst + 12);

      store<f32>(dst, Mathf.max(0.0, lerpf(or, or + rayR, mix)));
      store<f32>(dst + 4, Mathf.max(0.0, lerpf(og, og + rayG, mix)));
      store<f32>(dst + 8, Mathf.max(0.0, lerpf(ob, ob + rayB, mix)));
      store<f32>(dst + 12, oa);
    }
  }
  return 0;
}
