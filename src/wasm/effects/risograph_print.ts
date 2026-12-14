import {
  allocScratch,
  clampf,
  fractf,
  hash21,
  lerpf,
  luma,
  paramF32,
  sampleBilinear,
  smoothstep
} from "../common/ec_abi";

@inline
function ignNoise(x: f32, y: f32): f32 {
  return fractf((52.9829189 as f32) * fractf((0.06711056 as f32) * x + (0.00583715 as f32) * y));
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
  if (nparams < 16 || width <= 0 || height <= 0) return 1;

  const k1R = clampf(paramF32(params, 0), 0.0, 1.0);
  const k1G = clampf(paramF32(params, 1), 0.0, 1.0);
  const k1B = clampf(paramF32(params, 2), 0.0, 1.0);

  const k2R = clampf(paramF32(params, 4), 0.0, 1.0);
  const k2G = clampf(paramF32(params, 5), 0.0, 1.0);
  const k2b = clampf(paramF32(params, 6), 0.0, 1.0);

  const k3R = clampf(paramF32(params, 8), 0.0, 1.0);
  const k3G = clampf(paramF32(params, 9), 0.0, 1.0);
  const k3B = clampf(paramF32(params, 10), 0.0, 1.0);

  const scaleF = clampf(scale as f32, 0.25, 4.0);
  const offPx = paramF32(params, 12) * scaleF;
  const stipple = clampf(paramF32(params, 13) / (100.0 as f32), 0.0, 1.0);
  const paperTooth = clampf(paramF32(params, 14) / (100.0 as f32), 0.0, 1.0);
  const mix = clampf(paramF32(params, 15) / (100.0 as f32), 0.0, 1.0);

  if (mix <= 0.0005) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const rgbaBytes = (count as usize) << 4;
  const scratch = allocScratch(rgbaBytes + 48);
  const srcCopy = scratch;
  const tmp1 = scratch + rgbaBytes;
  const tmp2 = tmp1 + 16;
  const tmp3 = tmp2 + 16;

  memory.copy(srcCopy, pxBase, rgbaBytes);

  const cellStep = Mathf.max(1.0, Mathf.round(scaleF) as f32);

  for (let y = 0; y < height; y++) {
    const yf = y as f32;
    const ny = Mathf.floor(yf / cellStep);
    for (let x = 0; x < width; x++) {
      const xf = x as f32;
      const nx = Mathf.floor(xf / cellStep);
      const spOrig = srcCopy + (((y * width + x) as usize) << 4);
      const dp = pxBase + (((y * width + x) as usize) << 4);

      const origR = load<f32>(spOrig);
      const origG = load<f32>(spOrig + 4);
      const origB = load<f32>(spOrig + 8);
      const origA = clampf(load<f32>(spOrig + 12), 0.0, 1.0);
      if (origA <= 1e-5) continue;

      // Offset plate sampling coordinates
      sampleBilinear(srcCopy, width, height, xf - offPx * (0.85 as f32), yf - offPx * (0.55 as f32), tmp1);
      sampleBilinear(srcCopy, width, height, xf + offPx, yf + offPx * (0.25 as f32), tmp2);
      sampleBilinear(srcCopy, width, height, xf - offPx * (0.25 as f32), yf + offPx * (0.9 as f32), tmp3);

      const a1 = Mathf.max(1e-4, load<f32>(tmp1 + 12));
      const r1 = clampf(load<f32>(tmp1) / a1, 0.0, 1.0);
      const g1 = clampf(load<f32>(tmp1 + 4) / a1, 0.0, 1.0);
      const b1 = clampf(load<f32>(tmp1 + 8) / a1, 0.0, 1.0);
      const y1 = luma(r1, g1, b1);

      const a2 = Mathf.max(1e-4, load<f32>(tmp2 + 12));
      const r2 = clampf(load<f32>(tmp2) / a2, 0.0, 1.0);
      const g2 = clampf(load<f32>(tmp2 + 4) / a2, 0.0, 1.0);
      const b2 = clampf(load<f32>(tmp2 + 8) / a2, 0.0, 1.0);
      const y2 = luma(r2, g2, b2);

      const a3 = Mathf.max(1e-4, load<f32>(tmp3 + 12));
      const r3 = clampf(load<f32>(tmp3) / a3, 0.0, 1.0);
      const g3 = clampf(load<f32>(tmp3 + 4) / a3, 0.0, 1.0);
      const b3 = clampf(load<f32>(tmp3 + 8) / a3, 0.0, 1.0);
      const y3 = luma(r3, g3, b3);

      // Ink density per plate:
      // Ink 1: Midtones + Magenta/Red density
      // Ink 2: Deep Shadows + Cyan/Blue density
      // Ink 3: Warm Highlights + Yellow density
      const rawCov1 = clampf(((0.85 as f32) - y1) * (0.72 as f32) + Mathf.max(0.0, r1 - g1 * (0.65 as f32)) * (0.55 as f32), 0.0, 1.0);
      const rawCov2 = clampf(((0.62 as f32) - y2) * (1.25 as f32) + Mathf.max(0.0, b2 - r2 * (0.65 as f32)) * (0.45 as f32), 0.0, 1.0);
      const rawCov3 = clampf((y3 - (0.18 as f32)) * (0.72 as f32) + Mathf.max(0.0, (r3 + g3) * (0.5 as f32) - b3) * (0.48 as f32), 0.0, 1.0);

      // Stochastic rotated blue-noise / IGN stipple screening
      const dither1 = ignNoise(nx, ny);
      const dither2 = ignNoise(nx + (19.0 as f32), ny + (37.0 as f32));
      const dither3 = ignNoise(nx + (53.0 as f32), ny + (11.0 as f32));

      const screenSoft = lerpf(1.0, 0.22, stipple);
      const cov1 = lerpf(rawCov1, smoothstep(dither1 - screenSoft * (0.5 as f32), dither1 + screenSoft * (0.5 as f32), rawCov1), stipple) * (0.86 as f32);
      const cov2 = lerpf(rawCov2, smoothstep(dither2 - screenSoft * (0.5 as f32), dither2 + screenSoft * (0.5 as f32), rawCov2), stipple) * (0.90 as f32);
      const cov3 = lerpf(rawCov3, smoothstep(dither3 - screenSoft * (0.5 as f32), dither3 + screenSoft * (0.5 as f32), rawCov3), stipple) * (0.78 as f32);

      // Paper base with uncoated tooth micro-grain
      const tooth = (hash21(nx, ny, 71.0) - (0.5 as f32)) * paperTooth * (0.09 as f32);
      let pR: f32 = (0.96 as f32) + tooth;
      let pG: f32 = (0.94 as f32) + tooth;
      let pB: f32 = (0.895 as f32) + tooth;

      // Subtractive multiplicative translucent ink overprinting
      pR *= lerpf(1.0, k3R, cov3) * lerpf(1.0, k1R, cov1) * lerpf(1.0, k2R, cov2);
      pG *= lerpf(1.0, k3G, cov3) * lerpf(1.0, k1G, cov1) * lerpf(1.0, k2G, cov2);
      pB *= lerpf(1.0, k3B, cov3) * lerpf(1.0, k1B, cov1) * lerpf(1.0, k2b, cov2);

      store<f32>(dp, lerpf(origR, clampf(pR, 0.0, 1.0) * origA, mix));
      store<f32>(dp + 4, lerpf(origG, clampf(pG, 0.0, 1.0) * origA, mix));
      store<f32>(dp + 8, lerpf(origB, clampf(pB, 0.0, 1.0) * origA, mix));
    }
  }

  return 0;
}
