import { allocScratch, clampf, expBlurRGB, lerpf, luma, paramF32, smoothstep } from "../common/ec_abi";

@inline
function finiteOr(v: f32, fallback: f32): f32 {
  return isFinite(v) ? v : fallback;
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
  if (nparams < 9 || width <= 0 || height <= 0) return 1;

  const mode = Mathf.round(finiteOr(paramF32(params, 0), 0.0)) as i32;
  const sc = clampf(scale as f32, 0.25, 4.0);
  const choke = finiteOr(paramF32(params, 1), 0.0) * sc;
  const soft = Mathf.max(0.0, finiteOr(paramF32(params, 2), 1.5) * sc);
  const spillAmt = clampf(finiteOr(paramF32(params, 3), 85.0) / (100.0 as f32), 0.0, 1.0);
  const bgR = clampf(finiteOr(paramF32(params, 4), 0.0), 0.0, 1.0);
  const bgG = clampf(finiteOr(paramF32(params, 5), 1.0), 0.0, 1.0);
  const bgB = clampf(finiteOr(paramF32(params, 6), 0.0), 0.0, 1.0);
  const mix = clampf(finiteOr(paramF32(params, 8), 100.0) / (100.0 as f32), 0.0, 1.0);

  if (mix <= 0.0005) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const rgbBytes = (count as usize) * 12;
  const needBlur = Mathf.abs(choke) > 0.2 || soft > 0.25;
  const scratch = allocScratch(needBlur ? rgbBytes : 0);

  // Build initial alpha matte (either preserve alpha or chroma key green/blue)
  if (needBlur) {
    for (let i = 0; i < count; i++) {
      const sp = pxBase + ((i as usize) << 4);
      const oa = clampf(finiteOr(load<f32>(sp + 12), 0.0), 0.0, 1.0);
      let m = oa;
      if (mode >= 1 && oa > 1e-4) {
        const inv = (1.0 as f32) / oa;
        const r = finiteOr(load<f32>(sp), 0.0) * inv;
        const g = finiteOr(load<f32>(sp + 4), 0.0) * inv;
        const b = finiteOr(load<f32>(sp + 8), 0.0) * inv;
        const excess = mode == 1
          ? g - Mathf.max(r, b) * (1.02 as f32)
          : b - Mathf.max(r, g) * (1.02 as f32);
        const keyMask = smoothstep(0.06, 0.26, excess);
        m = oa * ((1.0 as f32) - keyMask);
      }
      const mp = scratch + (i as usize) * 12;
      store<f32>(mp, m);
      store<f32>(mp + 4, 0.0);
      store<f32>(mp + 8, 0.0);
    }
    const rad = Mathf.max(0.5, soft + Mathf.abs(choke) * (0.65 as f32));
    expBlurRGB(scratch, width, height, rad, rad);
  }

  for (let i = 0; i < count; i++) {
    const dp = pxBase + ((i as usize) << 4);
    const origR = finiteOr(load<f32>(dp), 0.0);
    const origG = finiteOr(load<f32>(dp + 4), 0.0);
    const origB = finiteOr(load<f32>(dp + 8), 0.0);
    const origA = clampf(finiteOr(load<f32>(dp + 12), 0.0), 0.0, 1.0);

    let r: f32 = 0.0;
    let g: f32 = 0.0;
    let b: f32 = 0.0;
    if (origA > 1e-4) {
      const inv = (1.0 as f32) / origA;
      r = Mathf.max(0.0, origR * inv);
      g = Mathf.max(0.0, origG * inv);
      b = Mathf.max(0.0, origB * inv);
    }

    let a = origA;
    if (needBlur) {
      const ba = clampf(finiteOr(load<f32>(scratch + (i as usize) * 12), origA), 0.0, 1.0);
      const shift = clampf(choke / (24.0 as f32), -0.45, 0.45);
      const lo = clampf(0.15 + shift, 0.0, 0.85);
      const hi = clampf(0.85 + shift, lo + 0.05, 1.0);
      a = smoothstep(lo, hi, ba);
    } else if (mode >= 1 && origA > 1e-4) {
      const excess = mode == 1
        ? g - Mathf.max(r, b) * (1.02 as f32)
        : b - Mathf.max(r, g) * (1.02 as f32);
      a = origA * ((1.0 as f32) - smoothstep(0.06, 0.26, excess));
    }

    // Spill suppression when keying out green/blue
    if (mode >= 1 && spillAmt > 0.001 && a > 1e-4) {
      const y0 = luma(r, g, b);
      if (mode == 1) {
        const lim = r * (0.55 as f32) + b * (0.45 as f32);
        const sp = Mathf.max(0.0, g - lim) * spillAmt;
        g -= sp;
      } else {
        const lim = r * (0.45 as f32) + g * (0.55 as f32);
        const sp = Mathf.max(0.0, b - lim) * spillAmt;
        b -= sp;
      }
      const y1 = luma(r, g, b);
      const deltaY = (y0 - y1) * (0.55 as f32);
      r = Mathf.max(0.0, r + deltaY);
      g = Mathf.max(0.0, g + deltaY);
      b = Mathf.max(0.0, b + deltaY);
    }

    let outR: f32;
    let outG: f32;
    let outB: f32;
    let outA: f32;

    if (mode <= 0) {
      // Composite isolated subject cleanly onto solid chroma green (#00FF00 or override)
      const invA = (1.0 as f32) - a;
      outR = r * a + bgR * invA;
      outG = g * a + bgG * invA;
      outB = b * a + bgB * invA;
      outA = 1.0;
    } else {
      // Key out green/blue screen -> premultiplied RGBA cutout
      outR = r * a;
      outG = g * a;
      outB = b * a;
      outA = a;
    }

    store<f32>(dp, finiteOr(lerpf(origR, outR, mix), origR));
    store<f32>(dp + 4, finiteOr(lerpf(origG, outG, mix), origG));
    store<f32>(dp + 8, finiteOr(lerpf(origB, outB, mix), origB));
    store<f32>(dp + 12, clampf(finiteOr(lerpf(origA, outA, mix), origA), 0.0, 1.0));
  }

  return 0;
}
