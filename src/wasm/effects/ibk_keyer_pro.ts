import { clampf, lerpf, luma, paramF32, smoothstep } from "../common/ec_abi";

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  _time: f64,
  _scale: f64
): i32 {
  if (nparams < 7 || width <= 0 || height <= 0) return 1;

  const isBlue = (Mathf.round(paramF32(params, 0)) as i32) === 1;
  const thresh = clampf(paramF32(params, 1) / (100.0 as f32), 0.0, 1.0);
  const balance = clampf(paramF32(params, 2) / (100.0 as f32), 0.0, 1.0);
  const hairDet = clampf(paramF32(params, 3) / (100.0 as f32), 0.0, 1.0);
  const despill = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 1.0);
  const cleanAmt = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.0);
  const viewMatte = (Mathf.round(paramF32(params, 6)) as i32) === 1;

  const count = width * height;
  const pxBase = pixels as usize;

  // IBK-style difference metric scaled cleanly by sensitivity & clip
  const sensScale: f32 = (1.6 as f32) + thresh * (4.4 as f32);
  const blkClip: f32 = cleanAmt * (0.28 as f32);
  const whtClip: f32 = (1.0 as f32) - cleanAmt * (0.22 as f32) * ((1.0 as f32) - hairDet * (0.55 as f32));

  for (let i = 0; i < count; i++) {
    const dp = pxBase + ((i as usize) << 4);
    const oa = load<f32>(dp + 12);
    if (oa <= 1e-5) continue;

    const invA: f32 = (1.0 as f32) / oa;
    const r = clampf(load<f32>(dp) * invA, 0.0, 1.2);
    const g = clampf(load<f32>(dp + 4) * invA, 0.0, 1.2);
    const b = clampf(load<f32>(dp + 8) * invA, 0.0, 1.2);

    const prim = isBlue ? b : g;
    const secA = r;
    const secB = isBlue ? g : b;
    const comp = lerpf(secA, secB, balance);

    // Chroma excess indicates screen pixel; hair preserves intermediate semi-transparency
    const excess = Mathf.max(0.0, prim - comp);
    let matte: f32 = (1.0 as f32) - clampf(excess * sensScale, 0.0, 1.0);

    // Protect dark fine hair / specular highlights from over-keying when hair detail high
    const lum = luma(r, g, b);
    const protectFine = smoothstep(0.08, 0.55, comp) * hairDet * (0.18 as f32);
    matte = clampf(matte + protectFine * ((1.0 as f32) - smoothstep(0.05, 0.25, excess)), 0.0, 1.0);
    matte = smoothstep(blkClip, Mathf.max(blkClip + (0.08 as f32), whtClip), matte);
    if (lum < 0.03 && excess < 0.05) matte = oa;

    if (viewMatte) {
      store<f32>(dp, matte);
      store<f32>(dp + 4, matte);
      store<f32>(dp + 8, matte);
      store<f32>(dp + 12, 1.0);
      continue;
    }

    // Precision despill with luminance restoration
    const yBefore = luma(r, g, b);
    let sr = r;
    let sg = g;
    let sb = b;
    const spAmt = excess * despill;
    if (isBlue) {
      sb = Mathf.max(0.0, b - spAmt);
    } else {
      sg = Mathf.max(0.0, g - spAmt);
    }
    const yAfter = luma(sr, sg, sb);
    const lumaDiff = Mathf.max(0.0, yBefore - yAfter) * (0.65 as f32);
    sr = clampf(sr + lumaDiff, 0.0, 1.0);
    sg = clampf(sg + lumaDiff, 0.0, 1.0);
    sb = clampf(sb + lumaDiff, 0.0, 1.0);

    const outA = clampf(oa * matte, 0.0, 1.0);
    store<f32>(dp, sr * outA);
    store<f32>(dp + 4, sg * outA);
    store<f32>(dp + 8, sb * outA);
    store<f32>(dp + 12, outA);
  }
  return 0;
}
