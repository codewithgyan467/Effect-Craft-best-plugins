import {
  allocScratch,
  clampf,
  expBlurRGB,
  hash21,
  lerpf,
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
  time: f64,
  scale: f64
): i32 {
  if (nparams < 6 || width <= 0 || height <= 0) return 1;

  const threshold = clampf(paramF32(params, 0) / 100.0, 0.0, 1.0);
  const radius = Mathf.max(0.5, paramF32(params, 1) * (scale as f32));
  const warmth = clampf(paramF32(params, 2) / 100.0, 0.0, 1.0);
  const intensity = Mathf.max(0.0, paramF32(params, 3) / 100.0);
  const grainAmt = clampf(paramF32(params, 4) / 100.0, 0.0, 0.5);
  const mix = clampf(paramF32(params, 5) / 100.0, 0.0, 1.0);

  if (mix <= 0.0001 || (intensity <= 0.0001 && grainAmt <= 0.0001)) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const scratch = allocScratch((count as usize) * 12);

  // Halation tint shifts from neutral bloom to deep red-orange film scatter
  const tintR: f32 = 1.0;
  const tintG = lerpf(0.95, 0.28, warmth);
  const tintB = lerpf(0.95, 0.05, warmth);

  // Pass 1: Extract bright highlights into RGB scratch buffer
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
    const mask = smoothstep(threshold - 0.12, threshold + 0.18, y) * a;
    const excess = Mathf.max(0.0, y - threshold * 0.65);
    const weight = mask * (0.45 + excess);
    store<f32>(dst, r * tintR * weight);
    store<f32>(dst + 4, g * tintG * weight);
    store<f32>(dst + 8, b * tintB * weight);
  }

  // Pass 2: Fast separable O(1) exponential blur
  expBlurRGB(scratch, width, height, radius, radius);

  // Pass 3: Screen/additive halation + film grain composite
  const tSeed = (time * 24.0) as f32;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const src = pxBase + ((idx as usize) << 4);
      const glow = scratch + (idx as usize) * 12;

      const origR = load<f32>(src);
      const origG = load<f32>(src + 4);
      const origB = load<f32>(src + 8);
      const origA = load<f32>(src + 12);

      const hr = load<f32>(glow) * intensity;
      const hg = load<f32>(glow + 4) * intensity;
      const hb = load<f32>(glow + 8) * intensity;

      // Soft screen-like highlight rolloff so midtones don't clip harshly
      let outR = origR + hr * (1.0 - clampf(origR, 0.0, 0.85) * 0.45);
      let outG = origG + hg * (1.0 - clampf(origG, 0.0, 0.85) * 0.45);
      let outB = origB + hb * (1.0 - clampf(origB, 0.0, 0.85) * 0.45);

      if (grainAmt > 0.0001 && origA > 1e-5) {
        const n = (hash21(x as f32, y as f32, tSeed) - 0.5) * grainAmt * origA;
        outR += n;
        outG += n * 0.98;
        outB += n * 1.04;
      }

      const glowAlpha = clampf(luma(hr, hg, hb) * 0.75, 0.0, 1.0);
      const outA = clampf(origA + glowAlpha * (1.0 - origA), 0.0, 1.0);

      store<f32>(src, Mathf.max(0.0, lerpf(origR, outR, mix)));
      store<f32>(src + 4, Mathf.max(0.0, lerpf(origG, outG, mix)));
      store<f32>(src + 8, Mathf.max(0.0, lerpf(origB, outB, mix)));
      store<f32>(src + 12, clampf(lerpf(origA, outA, mix), 0.0, 1.0));
    }
  }
  return 0;
}
