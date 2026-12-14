import { clampf, fractf, lerpf, luma, paramF32, smoothstep } from "../common/ec_abi";

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  _time: f64,
  scale: f64
): i32 {
  if (nparams < 12 || width <= 0 || height <= 0) return 1;

  const dotSize = Mathf.max(2.0, paramF32(params, 0) * (scale as f32));
  const rad = (paramF32(params, 1) * 3.1415927) / 180.0;
  const contrast = clampf(paramF32(params, 2) / 100.0, -0.5, 1.0);
  const sr = paramF32(params, 3);
  const sg = paramF32(params, 4);
  const sb = paramF32(params, 5);
  const hr = paramF32(params, 7);
  const hg = paramF32(params, 8);
  const hb = paramF32(params, 9);
  const origMix = clampf(paramF32(params, 11) / 100.0, 0.0, 1.0);

  const cosA = Mathf.cos(rad);
  const sinA = Mathf.sin(rad);
  const invDot: f32 = 1.0 / dotSize;
  const cFactor: f32 = 1.0 + contrast * 1.5;
  const aaWidth: f32 = 1.35 * invDot;
  const pxBase = pixels as usize;

  for (let y = 0; y < height; y++) {
    const fy = y as f32;
    for (let x = 0; x < width; x++) {
      const fx = x as f32;
      const ptr = pxBase + (((y * width + x) as usize) << 4);
      const a = load<f32>(ptr + 12);
      if (a <= 1e-5) continue;

      const or = load<f32>(ptr) / a;
      const og = load<f32>(ptr + 4) / a;
      const ob = load<f32>(ptr + 8) / a;

      const yRaw = clampf((luma(or, og, ob) - 0.5) * cFactor + 0.5, 0.0, 1.0);

      // Rotated grid coordinates in dot-cell units
      const gx = (fx * cosA - fy * sinA) * invDot;
      const gy = (fx * sinA + fy * cosA) * invDot;
      const cx = fractf(gx) - 0.5;
      const cy = fractf(gy) - 0.5;
      const dist = Mathf.sqrt(cx * cx + cy * cy);

      // Bright areas have smaller ink dots (paper shows through); dark areas have larger ink dots
      const inkRadius = Mathf.sqrt(Mathf.max(0.0, 1.0 - yRaw)) * 0.72;
      const paperFactor = smoothstep(inkRadius - aaWidth, inkRadius + aaWidth, dist);

      const duoR = lerpf(sr, hr, paperFactor);
      const duoG = lerpf(sg, hg, paperFactor);
      const duoB = lerpf(sb, hb, paperFactor);

      const tintOrigR = or * lerpf(0.35, 1.15, paperFactor);
      const tintOrigG = og * lerpf(0.35, 1.15, paperFactor);
      const tintOrigB = ob * lerpf(0.35, 1.15, paperFactor);

      store<f32>(ptr, Mathf.max(0.0, lerpf(duoR, tintOrigR, origMix)) * a);
      store<f32>(ptr + 4, Mathf.max(0.0, lerpf(duoG, tintOrigG, origMix)) * a);
      store<f32>(ptr + 8, Mathf.max(0.0, lerpf(duoB, tintOrigB, origMix)) * a);
    }
  }
  return 0;
}
