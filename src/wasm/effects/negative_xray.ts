import { clampf, lerpf, luma, paramF32 } from "../common/ec_abi";

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  _time: f64,
  _scale: f64
): i32 {
  if (nparams < 8 || width <= 0 || height <= 0) return 1;

  const mode = Mathf.round(paramF32(params, 0)) as i32;
  const amount = clampf(paramF32(params, 1) / 100.0, 0.0, 1.0);
  const contrast = clampf(paramF32(params, 2) / 100.0, -0.5, 1.0);
  const thresh = clampf(paramF32(params, 3) / 100.0, 0.05, 0.95);
  const tr = paramF32(params, 4);
  const tg = paramF32(params, 5);
  const tb = paramF32(params, 6);

  if (amount <= 0.0005) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const cFactor: f32 = (1.0 as f32) + contrast * (1.4 as f32);

  for (let i = 0; i < count; i++) {
    const ptr = pxBase + ((i as usize) << 4);
    const a = load<f32>(ptr + 12);
    if (a <= 1e-5) continue;

    const or = clampf(load<f32>(ptr) / a, 0.0, 1.0);
    const og = clampf(load<f32>(ptr + 4) / a, 0.0, 1.0);
    const ob = clampf(load<f32>(ptr + 8) / a, 0.0, 1.0);

    let r: f32 = or;
    let g: f32 = og;
    let b: f32 = ob;

    if (mode == 0) {
      // Pure Negative
      r = (1.0 as f32) - or;
      g = (1.0 as f32) - og;
      b = (1.0 as f32) - ob;
    } else if (mode == 1) {
      // Cyber Invert (keep blue/green channel phase shift)
      r = (1.0 as f32) - or;
      g = (1.0 as f32) - og * (0.85 as f32);
      b = ob * (0.35 as f32) + ((1.0 as f32) - or) * (0.65 as f32);
    } else if (mode == 2) {
      // Sabattier Solarize
      r = or > thresh ? (1.0 as f32) - or : or;
      g = og > thresh ? (1.0 as f32) - og : og;
      b = ob > thresh ? (1.0 as f32) - ob : ob;
      const boost: f32 = (1.0 as f32) / Mathf.max(0.25, thresh);
      r = clampf(r * boost * (0.75 as f32), 0.0, 1.0);
      g = clampf(g * boost * (0.75 as f32), 0.0, 1.0);
      b = clampf(b * boost * (0.75 as f32), 0.0, 1.0);
    } else if (mode == 3) {
      // Thermal X-Ray
      const invY: f32 = (1.0 as f32) - clampf(luma(or, og, ob), 0.0, 1.0);
      r = clampf(invY * (1.35 as f32) - (0.35 as f32), 0.0, 1.0);
      g = clampf(Mathf.sin(invY * (3.1415927 as f32)) * (0.95 as f32), 0.0, 1.0);
      b = clampf(((1.0 as f32) - invY) * (0.9 as f32) + invY * (0.3 as f32), 0.0, 1.0);
    } else {
      // Duo Negative with Tint
      const invY: f32 = (1.0 as f32) - clampf(luma(or, og, ob), 0.0, 1.0);
      r = lerpf(0.05, tr, invY);
      g = lerpf(0.05, tg, invY);
      b = lerpf(0.08, tb, invY);
    }

    r = clampf((r - (0.5 as f32)) * cFactor + (0.5 as f32), 0.0, 1.0);
    g = clampf((g - (0.5 as f32)) * cFactor + (0.5 as f32), 0.0, 1.0);
    b = clampf((b - (0.5 as f32)) * cFactor + (0.5 as f32), 0.0, 1.0);

    store<f32>(ptr, lerpf(or, r, amount) * a);
    store<f32>(ptr + 4, lerpf(og, g, amount) * a);
    store<f32>(ptr + 8, lerpf(ob, b, amount) * a);
  }
  return 0;
}
