import { allocScratch, clampf, clampCoord, expBlurRGB, lerpf, luma, paramF32 } from "../common/ec_abi";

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

  const smoothAmt = clampf(paramF32(params, 0) / (100.0 as f32), 0.0, 1.0);
  const warmth = clampf(paramF32(params, 1) / (100.0 as f32), -0.5, 0.8);
  const detailKeep = clampf(paramF32(params, 2) / (100.0 as f32), 0.0, 1.0);
  const glowSoft = clampf(paramF32(params, 3) / (100.0 as f32), 0.0, 1.0);
  const skinFocus = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 1.0);
  const mix = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.0);

  if (mix <= 0.001) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const scratch = allocScratch((count as usize) * 24);
  const midBlur = scratch;
  const wideBlur = scratch + (count as usize) * 12;

  for (let i = 0; i < count; i++) {
    const src = pxBase + ((i as usize) << 4);
    const a = load<f32>(src + 12);
    const invA: f32 = a > 1e-4 ? (1.0 as f32) / a : 0.0;
    const r = clampf(load<f32>(src) * invA, 0.0, 1.0);
    const g = clampf(load<f32>(src + 4) * invA, 0.0, 1.0);
    const b = clampf(load<f32>(src + 8) * invA, 0.0, 1.0);

    const p1 = midBlur + (i as usize) * 12;
    store<f32>(p1, r); store<f32>(p1 + 4, g); store<f32>(p1 + 8, b);
    const p2 = wideBlur + (i as usize) * 12;
    store<f32>(p2, r); store<f32>(p2 + 4, g); store<f32>(p2 + 8, b);
  }

  const sc = clampf(scale as f32, 0.25, 4.0);
  expBlurRGB(midBlur, width, height, (3.2 as f32) * sc, (3.2 as f32) * sc);
  expBlurRGB(wideBlur, width, height, (8.5 as f32) * sc, (8.5 as f32) * sc);

  for (let y = 0; y < height; y++) {
    const yD = clampCoord(y + 1, height);
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) as usize;
      const dst = pxBase + (idx << 4);
      const a = load<f32>(dst + 12);
      if (a <= 1e-4) continue;
      const invA: f32 = (1.0 as f32) / a;

      const r = clampf(load<f32>(dst) * invA, 0.0, 1.0);
      const g = clampf(load<f32>(dst + 4) * invA, 0.0, 1.0);
      const b = clampf(load<f32>(dst + 8) * invA, 0.0, 1.0);

      // Skin-tone affinity detector in opponent/chrominance space (R > G > B warm hue focus)
      const rgDiff = clampf((r - g) * (4.5 as f32), 0.0, 1.0);
      const rbDiff = clampf((r - b) * (3.2 as f32), 0.0, 1.0);
      const lum = luma(r, g, b);
      const lumBand = lum > 0.14 && lum < 0.94 ? (1.0 as f32) : (0.25 as f32);
      const skinMask = lerpf(1.0, clampf(rgDiff * rbDiff * lumBand * (1.25 as f32), 0.12, 1.0), skinFocus);

      const mPtr = midBlur + idx * 12;
      const mR = load<f32>(mPtr), mG = load<f32>(mPtr + 4), mB = load<f32>(mPtr + 8);
      const wPtr = wideBlur + idx * 12;
      const wR = load<f32>(wPtr), wG = load<f32>(wPtr + 4), wB = load<f32>(wPtr + 8);

      // Edge-preserving bilateral weight: protect sharp features (eyes, eyelashes, hair, clothing)
      const diff = Mathf.abs(r - mR) + Mathf.abs(g - mG) + Mathf.abs(b - mB);
      const flatWeight = clampf((1.0 as f32) - diff * (5.2 as f32), 0.0, 1.0);

      // Subtle micro-texture restore even inside smoothed skin zones so skin avoids plastic smudge
      const rRight = load<f32>(pxBase + (((y * width + clampCoord(x + 1, width)) as usize) << 4)) * invA;
      const rDown = load<f32>(pxBase + (((yD * width + x) as usize) << 4)) * invA;
      const hiDetail = (r - (rRight + rDown) * (0.5 as f32)) * detailKeep * (0.45 as f32);

      const effSmooth = smoothAmt * skinMask * flatWeight;
      let oR = lerpf(r, mR, effSmooth) + hiDetail;
      let oG = lerpf(g, mG, effSmooth) + hiDetail * (0.85 as f32);
      let oB = lerpf(b, mB, effSmooth) + hiDetail * (0.75 as f32);

      // Subtle soft highlight complexion bloom
      if (glowSoft > 0.01) {
        const sg = glowSoft * skinMask * (0.35 as f32);
        oR = lerpf(oR, clampf(oR + wR * (0.28 as f32), 0.0, 1.0), sg);
        oG = lerpf(oG, clampf(oG + wG * (0.25 as f32), 0.0, 1.0), sg);
        oB = lerpf(oB, clampf(oB + wB * (0.22 as f32), 0.0, 1.0), sg);
      }

      // Golden skin tone warmth shift weighted to skinMask
      if (Mathf.abs(warmth) > 0.005) {
        const w = warmth * skinMask;
        oR += w * (0.14 as f32);
        oG += w * (0.04 as f32);
        oB -= w * (0.12 as f32);
      }

      store<f32>(dst, clampf(lerpf(r, clampf(oR, 0.0, 1.0), mix), 0.0, 1.0) * a);
      store<f32>(dst + 4, clampf(lerpf(g, clampf(oG, 0.0, 1.0), mix), 0.0, 1.0) * a);
      store<f32>(dst + 8, clampf(lerpf(b, clampf(oB, 0.0, 1.0), mix), 0.0, 1.0) * a);
    }
  }
  return 0;
}
