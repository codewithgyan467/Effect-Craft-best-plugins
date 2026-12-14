import {
  allocScratch,
  clampf,
  expBlurRGB,
  lerpf,
  luma,
  paramF32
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
  if (nparams < 10 || width <= 0 || height <= 0) return 1;

  const keyColor = Mathf.round(paramF32(params, 0)) as i32;
  const suppress = clampf(paramF32(params, 1) / (100.0 as f32), 0.0, 1.0);
  const lumaPres = clampf(paramF32(params, 2) / (100.0 as f32), 0.0, 1.0);
  const wrapWidth = Mathf.max(0.0, paramF32(params, 3) * clampf(scale as f32, 0.25, 4.0));
  const wR = clampf(paramF32(params, 4), 0.0, 1.0);
  const wG = clampf(paramF32(params, 5), 0.0, 1.0);
  const wB = clampf(paramF32(params, 6), 0.0, 1.0);
  const wrapIntensity = clampf(paramF32(params, 8) / (100.0 as f32), 0.0, 1.0);
  const mix = clampf(paramF32(params, 9) / (100.0 as f32), 0.0, 1.0);

  if (mix <= 0.0005) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const rgbBytes = (count as usize) * 12;
  const useWrap = wrapWidth > 0.25 && wrapIntensity > 0.005;
  const scratch = allocScratch(useWrap ? rgbBytes : 0);

  if (useWrap) {
    for (let i = 0; i < count; i++) {
      const sp = pxBase + ((i as usize) << 4);
      const mp = scratch + (i as usize) * 12;
      const a = clampf(load<f32>(sp + 12), 0.0, 1.0);
      store<f32>(mp, (1.0 as f32) - a);
      store<f32>(mp + 4, a);
      store<f32>(mp + 8, 0.0);
    }
    expBlurRGB(scratch, width, height, wrapWidth, wrapWidth);
  }

  for (let i = 0; i < count; i++) {
    const dp = pxBase + ((i as usize) << 4);
    const origR = load<f32>(dp);
    const origG = load<f32>(dp + 4);
    const origB = load<f32>(dp + 8);
    const origA = load<f32>(dp + 12);
    if (origA <= 1e-5) continue;

    const invA = (1.0 as f32) / origA;
    const r = Mathf.max(0.0, origR * invA);
    const g = Mathf.max(0.0, origG * invA);
    const b = Mathf.max(0.0, origB * invA);

    let sr = r;
    let sg = g;
    let sb = b;

    if (suppress > 0.0005) {
      const yBefore = luma(r, g, b);
      if (keyColor <= 0) {
        // Green spill
        const limit = r * (0.55 as f32) + b * (0.45 as f32);
        const spill = Mathf.max(0.0, g - limit) * suppress;
        sg = g - spill;
      } else if (keyColor == 1) {
        // Blue spill
        const limit = r * (0.45 as f32) + g * (0.55 as f32);
        const spill = Mathf.max(0.0, b - limit) * suppress;
        sb = b - spill;
      } else {
        // Cyan-teal spill
        const spillG = Mathf.max(0.0, g - r) * suppress * (0.85 as f32);
        const spillB = Mathf.max(0.0, b - r) * suppress * (0.85 as f32);
        sg = g - spillG;
        sb = b - spillB;
      }
      const yAfter = luma(sr, sg, sb);
      const lumaDiff = Mathf.max(0.0, yBefore - yAfter) * lumaPres;
      sr += lumaDiff;
      sg += lumaDiff;
      sb += lumaDiff;
    }

    if (useWrap) {
      const wrapAmount = clampf(load<f32>(scratch + (i as usize) * 12) * wrapIntensity * (1.35 as f32), 0.0, 1.0);
      // Screen-like ambient light wrap inside subject edges
      sr = sr + (wR * (1.0 as f32) - sr * wR * (0.35 as f32)) * wrapAmount;
      sg = sg + (wG * (1.0 as f32) - sg * wG * (0.35 as f32)) * wrapAmount;
      sb = sb + (wB * (1.0 as f32) - sb * wB * (0.35 as f32)) * wrapAmount;
    }

    const outR = Mathf.max(0.0, sr) * origA;
    const outG = Mathf.max(0.0, sg) * origA;
    const outB = Mathf.max(0.0, sb) * origA;

    store<f32>(dp, lerpf(origR, outR, mix));
    store<f32>(dp + 4, lerpf(origG, outG, mix));
    store<f32>(dp + 8, lerpf(origB, outB, mix));
  }

  return 0;
}
