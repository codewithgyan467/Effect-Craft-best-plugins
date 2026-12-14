import { clampCoord, clampf, lerpf, paramF32 } from "../common/ec_abi";

@inline
function bayer4x4(x: i32, y: i32): f32 {
  const bx = x & 3;
  const by = y & 3;
  const idx = (by << 2) | bx;
  if (idx == 0) return 0.0 / 16.0;
  if (idx == 1) return 8.0 / 16.0;
  if (idx == 2) return 2.0 / 16.0;
  if (idx == 3) return 10.0 / 16.0;
  if (idx == 4) return 12.0 / 16.0;
  if (idx == 5) return 4.0 / 16.0;
  if (idx == 6) return 14.0 / 16.0;
  if (idx == 7) return 6.0 / 16.0;
  if (idx == 8) return 3.0 / 16.0;
  if (idx == 9) return 11.0 / 16.0;
  if (idx == 10) return 1.0 / 16.0;
  if (idx == 11) return 9.0 / 16.0;
  if (idx == 12) return 15.0 / 16.0;
  if (idx == 13) return 7.0 / 16.0;
  if (idx == 14) return 13.0 / 16.0;
  return 5.0 / 16.0;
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
  if (nparams < 5 || width <= 0 || height <= 0) return 1;

  const ditherAmt = clampf(paramF32(params, 0) / 100.0, 0.0, 1.0);
  const levels = Mathf.max(2.0, Mathf.round(paramF32(params, 1)));
  const gridAmt = clampf(paramF32(params, 2) / 100.0, 0.0, 1.0);
  const pxSize = Mathf.max(1.0, Mathf.round(paramF32(params, 3) * (scale as f32))) as i32;
  const mix = clampf(paramF32(params, 4) / 100.0, 0.0, 1.0);

  if (mix <= 0.0005) return 0;

  const pxBase = pixels as usize;
  const stepInv: f32 = (1.0 as f32) / (levels - (1.0 as f32));

  for (let y = 0; y < height; y++) {
    const sy = clampCoord((y / pxSize) * pxSize, height);
    const py = y % pxSize;
    for (let x = 0; x < width; x++) {
      const sx = clampCoord((x / pxSize) * pxSize, width);
      const px = x % pxSize;

      const dst = pxBase + (((y * width + x) as usize) << 4);
      const src = pxBase + (((sy * width + sx) as usize) << 4);

      const oa = load<f32>(dst + 12);
      if (oa <= 1e-5) continue;

      const or = load<f32>(dst) / oa;
      const og = load<f32>(dst + 4) / oa;
      const ob = load<f32>(dst + 8) / oa;

      const sa = Mathf.max(1e-5, load<f32>(src + 12));
      const sr = clampf(load<f32>(src) / sa, 0.0, 1.0);
      const sg = clampf(load<f32>(src + 4) / sa, 0.0, 1.0);
      const sb = clampf(load<f32>(src + 8) / sa, 0.0, 1.0);

      const b = (bayer4x4(x / pxSize, y / pxSize) - (0.5 as f32)) * ditherAmt * stepInv;
      let r = Mathf.round(clampf(sr + b, 0.0, 1.0) * (levels - (1.0 as f32))) * stepInv;
      let g = Mathf.round(clampf(sg + b, 0.0, 1.0) * (levels - (1.0 as f32))) * stepInv;
      let bl = Mathf.round(clampf(sb + b, 0.0, 1.0) * (levels - (1.0 as f32))) * stepInv;

      if (gridAmt > 0.01 && pxSize >= 2 && (px == 0 || py == 0)) {
        const dim: f32 = (1.0 as f32) - gridAmt * (0.38 as f32);
        r *= dim;
        g *= dim;
        bl *= dim;
      }

      store<f32>(dst, Mathf.max(0.0, lerpf(or, r, mix)) * oa);
      store<f32>(dst + 4, Mathf.max(0.0, lerpf(og, g, mix)) * oa);
      store<f32>(dst + 8, Mathf.max(0.0, lerpf(ob, bl, mix)) * oa);
    }
  }
  return 0;
}
