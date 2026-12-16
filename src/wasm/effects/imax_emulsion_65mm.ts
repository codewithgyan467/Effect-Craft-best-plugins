import { allocScratch, clampf, expBlurRGB, hash21, lerpf, luma, paramF32, smoothstep } from "../common/ec_abi";

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  time: f64,
  scale: f64
): i32 {
  if (nparams < 8 || width <= 0 || height <= 0) return 1;

  const stock = Mathf.round(paramF32(params, 0)) as i32;
  const grainAmt = clampf(paramF32(params, 1) / (100.0 as f32), 0.0, 1.0);
  const mtfSoft = clampf(paramF32(params, 2) / (100.0 as f32), 0.0, 1.0);
  const halAmt = clampf(paramF32(params, 3) / (100.0 as f32), 0.0, 1.0);
  const hazR = clampf(paramF32(params, 4) / (50.0 as f32), -1.0, 1.0) * (0.14 as f32);
  const hazG = clampf(paramF32(params, 5) / (50.0 as f32), -1.0, 1.0) * (0.14 as f32);
  const hazB = clampf(paramF32(params, 6) / (50.0 as f32), -1.0, 1.0) * (0.14 as f32);
  const mix = clampf(paramF32(params, 7) / (100.0 as f32), 0.0, 1.0);

  if (mix <= 0.0005) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const rgbBytes = (count as usize) * 12;
  const scratch = allocScratch(rgbBytes * 2);
  const mtfBuf = scratch;
  const halBuf = scratch + rgbBytes;

  for (let i = 0; i < count; i++) {
    const sp = pxBase + ((i as usize) << 4);
    const a = load<f32>(sp + 12);
    const mp = mtfBuf + (i as usize) * 12;
    const hp = halBuf + (i as usize) * 12;
    if (a <= 1e-5) {
      store<f32>(mp, 0.0); store<f32>(mp + 4, 0.0); store<f32>(mp + 8, 0.0);
      store<f32>(hp, 0.0); store<f32>(hp + 4, 0.0); store<f32>(hp + 8, 0.0);
      continue;
    }
    const r = clampf(load<f32>(sp) / a, 0.0, 1.5);
    const g = clampf(load<f32>(sp + 4) / a, 0.0, 1.5);
    const b = clampf(load<f32>(sp + 8) / a, 0.0, 1.5);
    store<f32>(mp, r); store<f32>(mp + 4, g); store<f32>(mp + 8, b);

    const y = luma(r, g, b);
    const hMask = smoothstep(0.60, 0.96, y) * halAmt;
    store<f32>(hp, r * hMask * (1.0 as f32));
    store<f32>(hp + 4, g * hMask * (0.28 as f32));
    store<f32>(hp + 8, b * hMask * (0.06 as f32));
  }

  const sc = clampf(scale as f32, 0.25, 4.0);
  if (mtfSoft > 0.01) {
    const mRad = Mathf.max(0.35, mtfSoft * (1.45 as f32) * sc);
    expBlurRGB(mtfBuf, width, height, mRad, mRad);
  }
  if (halAmt > 0.01) {
    const hRad = Mathf.max(2.0, ((stock === 2 ? 12.0 : 8.0) as f32) * sc);
    expBlurRGB(halBuf, width, height, hRad, hRad);
  }

  // Stock contrast / warmth bias
  const contrast: f32 = stock === 2 ? 1.18 : stock === 1 ? 1.08 : 1.12;
  const fineGrainScale: f32 = stock === 2 ? 0.085 : 0.042;
  const seedBase = ((Mathf.floor((time as f32) * 24.0)) as f32);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const dp = pxBase + ((idx as usize) << 4);
      const oa = load<f32>(dp + 12);
      if (oa <= 1e-5) continue;

      const or = load<f32>(dp);
      const og = load<f32>(dp + 4);
      const ob = load<f32>(dp + 8);
      const invA = (1.0 as f32) / oa;
      const mp = mtfBuf + (idx as usize) * 12;
      const hp = halBuf + (idx as usize) * 12;

      let r = lerpf(or * invA, load<f32>(mp), mtfSoft * (0.55 as f32));
      let g = lerpf(og * invA, load<f32>(mp + 4), mtfSoft * (0.55 as f32));
      let b = lerpf(ob * invA, load<f32>(mp + 8), mtfSoft * (0.55 as f32));

      // Printer light / tungsten-vs-daylight stock curve
      if (stock === 1) {
        r *= (0.96 as f32); b *= (1.06 as f32);
      } else if (stock === 0) {
        r *= (1.03 as f32); g *= (1.01 as f32); b *= (0.96 as f32);
      }
      r = clampf(r + hazR, 0.0, 1.4);
      g = clampf(g + hazG, 0.0, 1.4);
      b = clampf(b + hazB, 0.0, 1.4);

      // Photochemical S-curve density
      r = clampf((r - (0.5 as f32)) * contrast + (0.5 as f32), 0.0, 1.0);
      g = clampf((g - (0.5 as f32)) * contrast + (0.5 as f32), 0.0, 1.0);
      b = clampf((b - (0.5 as f32)) * contrast + (0.5 as f32), 0.0, 1.0);

      // Halation scatter
      r = clampf(r + load<f32>(hp), 0.0, 1.0);
      g = clampf(g + load<f32>(hp + 4), 0.0, 1.0);
      b = clampf(b + load<f32>(hp + 8), 0.0, 1.0);

      // Per-channel organic dye-cloud grain (attenuated in shadows & clipped highlights)
      if (grainAmt > 0.005) {
        const lum = luma(r, g, b);
        const midEnv = smoothstep(0.02, 0.25, lum) * ((1.0 as f32) - smoothstep(0.78, 0.99, lum)) * grainAmt * fineGrainScale;
        const xf = stock === 2 ? (x as f32) : ((x >> 0) as f32) * (0.85 as f32);
        const yf = stock === 2 ? (y as f32) : ((y >> 0) as f32) * (0.85 as f32);
        const gr = (hash21(xf, yf, seedBase + 1.0) - (0.5 as f32)) * midEnv;
        const gg = (hash21(xf, yf, seedBase + 17.0) - (0.5 as f32)) * midEnv * (0.85 as f32);
        const gb = (hash21(xf, yf, seedBase + 43.0) - (0.5 as f32)) * midEnv * (1.15 as f32);
        r = clampf(r + gr, 0.0, 1.0);
        g = clampf(g + gg, 0.0, 1.0);
        b = clampf(b + gb, 0.0, 1.0);
      }

      store<f32>(dp, lerpf(or, r * oa, mix));
      store<f32>(dp + 4, lerpf(og, g * oa, mix));
      store<f32>(dp + 8, lerpf(ob, b * oa, mix));
    }
  }
  return 0;
}
