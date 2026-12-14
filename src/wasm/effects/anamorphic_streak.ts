import {
  allocScratch,
  clampf,
  expBlurRGB,
  luma,
  paramF32,
  smoothstep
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
  if (nparams < 8 || width <= 0 || height <= 0) return 1;

  const threshold = clampf(paramF32(params, 0) / 100.0, 0.0, 1.0);
  const lengthPx = Mathf.max(1.0, paramF32(params, 1) * (scale as f32));
  const intensity = Mathf.max(0.0, paramF32(params, 2) / 100.0);
  const vSoft = Mathf.max(0.0, paramF32(params, 3) * (scale as f32));
  const tintR = paramF32(params, 4);
  const tintG = paramF32(params, 5);
  const tintB = paramF32(params, 6);

  if (intensity <= 0.0001) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const scratch = allocScratch((count as usize) * 12);

  for (let i = 0; i < count; i++) {
    const src = pxBase + ((i as usize) << 4);
    const dst = scratch + (i as usize) * 12;
    const a = load<f32>(src + 12);
    if (a <= 1e-5) {
      store<f32>(dst, 0.0);
      store<f32>(dst + 4, 0.0);
      store<f32>(dst + 8, 0.0);
      continue;
    }
    const r = load<f32>(src) / a;
    const g = load<f32>(src + 4) / a;
    const b = load<f32>(src + 8) / a;
    const y = luma(r, g, b);
    const w = smoothstep(threshold - 0.08, threshold + 0.12, y) * a;
    const spec = w * (0.35 + 1.15 * Mathf.max(0.0, y - threshold * 0.8));
    store<f32>(dst, y * tintR * spec);
    store<f32>(dst + 4, y * tintG * spec);
    store<f32>(dst + 8, y * tintB * spec);
  }

  expBlurRGB(scratch, width, height, lengthPx, vSoft);

  for (let i = 0; i < count; i++) {
    const src = pxBase + ((i as usize) << 4);
    const fl = scratch + (i as usize) * 12;

    const or = load<f32>(src);
    const og = load<f32>(src + 4);
    const ob = load<f32>(src + 8);
    const oa = load<f32>(src + 12);

    const fr = load<f32>(fl) * intensity;
    const fg = load<f32>(fl + 4) * intensity;
    const fb = load<f32>(fl + 8) * intensity;

    const outA = clampf(oa + luma(fr, fg, fb) * (1.0 - oa), 0.0, 1.0);
    store<f32>(src, Mathf.max(0.0, or + fr));
    store<f32>(src + 4, Mathf.max(0.0, og + fg));
    store<f32>(src + 8, Mathf.max(0.0, ob + fb));
    store<f32>(src + 12, outA);
  }
  return 0;
}
