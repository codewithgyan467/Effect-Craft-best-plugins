import { allocScratch, clampf, expBlurRGB, lerpf, luma, paramF32 } from "../common/ec_abi";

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

  const preset = Mathf.round(paramF32(params, 0)) as i32;
  const clarity = clampf(paramF32(params, 1) / (100.0 as f32), 0.0, 1.0);
  const sharp = clampf(paramF32(params, 2) / (100.0 as f32), 0.0, 1.0);
  const vib = paramF32(params, 3) / (100.0 as f32);
  const shadowLift = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 1.0);
  const mix = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.0);
  if (mix <= 0.0005) return 0;

  let pCon: f32 = 1.08, pSat: f32 = 0.05, pLift: f32 = 0.0;
  if (preset === 1) { pCon = 1.24; pSat = 0.14; pLift = 0.08; }
  else if (preset === 2) { pCon = 1.12; pSat = 0.36; pLift = 0.04; }
  else if (preset === 3) { pCon = 1.10; pSat = 0.12; pLift = 0.32; }
  else if (preset === 4) { pCon = 1.04; pSat = 0.0; pLift = 0.0; }

  const count = width * height;
  const pxBase = pixels as usize;
  const localBuf = allocScratch((count as usize) * 24);
  const sharpBuf = localBuf + (count as usize) * 12;

  for (let i = 0; i < count; i++) {
    const s = pxBase + ((i as usize) << 4);
    const off = (i as usize) * 12;
    const r = load<f32>(s);
    const g = load<f32>(s + 4);
    const b = load<f32>(s + 8);
    store<f32>(localBuf + off, r);
    store<f32>(localBuf + off + 4, g);
    store<f32>(localBuf + off + 8, b);
    store<f32>(sharpBuf + off, r);
    store<f32>(sharpBuf + off + 4, g);
    store<f32>(sharpBuf + off + 8, b);
  }

  const scF = Mathf.max(0.35, scale as f32);
  expBlurRGB(localBuf, width, height, (14.0 as f32) * scF, (14.0 as f32) * scF);
  expBlurRGB(sharpBuf, width, height, (1.4 as f32) * scF, (1.4 as f32) * scF);

  const totalLift = clampf(shadowLift + pLift, 0.0, 1.2);
  const totalSat = vib + pSat;

  for (let i = 0; i < count; i++) {
    const src = pxBase + ((i as usize) << 4);
    const off = (i as usize) * 12;
    const or = load<f32>(src);
    const og = load<f32>(src + 4);
    const ob = load<f32>(src + 8);
    const oa = load<f32>(src + 12);
    if (oa <= 1e-5) continue;

    let nr = or / oa;
    let ng = og / oa;
    let nb = ob / oa;

    // Low-light gamma lift concentrated in shadows
    if (totalLift > 0.005) {
      const y = luma(nr, ng, nb);
      const darkW = (1.0 as f32) - clampf(y * (1.4 as f32), 0.0, 1.0);
      const gain = (1.0 as f32) + totalLift * darkW * (0.95 as f32);
      nr = clampf(nr * gain + totalLift * (0.04 as f32) * darkW, 0.0, 1.0);
      ng = clampf(ng * gain + totalLift * (0.04 as f32) * darkW, 0.0, 1.0);
      nb = clampf(nb * gain + totalLift * (0.04 as f32) * darkW, 0.0, 1.0);
    }

    // Local HDR clarity + micro-sharpen
    const lr = load<f32>(localBuf + off) / oa;
    const lg = load<f32>(localBuf + off + 4) / oa;
    const lb = load<f32>(localBuf + off + 8) / oa;
    const sr = load<f32>(sharpBuf + off) / oa;
    const sg = load<f32>(sharpBuf + off + 4) / oa;
    const sb = load<f32>(sharpBuf + off + 8) / oa;

    nr += (nr - lr) * clarity * (0.55 as f32) + (nr - sr) * sharp * (1.15 as f32);
    ng += (ng - lg) * clarity * (0.55 as f32) + (ng - sg) * sharp * (1.15 as f32);
    nb += (nb - lb) * clarity * (0.55 as f32) + (nb - sb) * sharp * (1.15 as f32);

    // Preset S-curve contrast
    nr = clampf((nr - (0.5 as f32)) * pCon + (0.5 as f32), 0.0, 1.0);
    ng = clampf((ng - (0.5 as f32)) * pCon + (0.5 as f32), 0.0, 1.0);
    nb = clampf((nb - (0.5 as f32)) * pCon + (0.5 as f32), 0.0, 1.0);

    // Smart vibrance protecting saturated reds/skin tones slightly
    if (Mathf.abs(totalSat) > 0.005) {
      const mx = Mathf.max(nr, Mathf.max(ng, nb));
      const mn = Mathf.min(nr, Mathf.min(ng, nb));
      const curSat = mx - mn;
      const vibBoost = totalSat * ((1.0 as f32) - curSat * (0.45 as f32));
      const lum = luma(nr, ng, nb);
      nr = clampf(lum + (nr - lum) * ((1.0 as f32) + vibBoost), 0.0, 1.0);
      ng = clampf(lum + (ng - lum) * ((1.0 as f32) + vibBoost), 0.0, 1.0);
      nb = clampf(lum + (nb - lum) * ((1.0 as f32) + vibBoost), 0.0, 1.0);
    }

    store<f32>(src, lerpf(or, nr * oa, mix));
    store<f32>(src + 4, lerpf(og, ng * oa, mix));
    store<f32>(src + 8, lerpf(ob, nb * oa, mix));
  }
  return 0;
}
