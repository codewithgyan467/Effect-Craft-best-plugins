import { allocScratch, clampCoord, clampf, expBlurRGB, lerpf, luma, paramF32, smoothstep } from "../common/ec_abi";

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

  const radPx = clampf(paramF32(params, 0) * clampf(scale as f32, 0.25, 4.0), 1.0, 48.0);
  const edgeThresh = clampf(paramF32(params, 1) / (100.0 as f32), 0.05, 0.95);
  const presCore = clampf(paramF32(params, 2) / (100.0 as f32), 0.0, 1.0);
  const softness = clampf(paramF32(params, 3) / (100.0 as f32), 0.0, 1.0);
  const preDespill = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 1.0);
  const mix = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.0);

  if (mix <= 0.0005) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const rgbBytes = (count as usize) * 12;
  const scratch = allocScratch(rgbBytes + (count as usize) * 4);
  const colorBuf = scratch;
  const weightBuf = scratch + rgbBytes;

  // Step 1: Extract high-confidence interior pixels weighted by core alpha >= threshold
  for (let i = 0; i < count; i++) {
    const sp = pxBase + ((i as usize) << 4);
    const a = clampf(load<f32>(sp + 12), 0.0, 1.0);
    const cp = colorBuf + (i as usize) * 12;
    const wp = weightBuf + ((i as usize) << 2);
    if (a > edgeThresh) {
      const invA = (1.0 as f32) / a;
      let r = clampf(load<f32>(sp) * invA, 0.0, 1.2);
      let g = clampf(load<f32>(sp + 4) * invA, 0.0, 1.2);
      let b = clampf(load<f32>(sp + 8) * invA, 0.0, 1.2);
      if (preDespill > 0.01) {
        const yB = luma(r, g, b);
        const spill = Mathf.max(0.0, g - (r * (0.55 as f32) + b * (0.45 as f32))) * preDespill * (0.65 as f32);
        g = Mathf.max(0.0, g - spill);
        const dY = Mathf.max(0.0, yB - luma(r, g, b)) * (0.5 as f32);
        r += dY; g += dY; b += dY;
      }
      const w = smoothstep(edgeThresh, Mathf.min(0.99, edgeThresh + (0.25 as f32)), a);
      store<f32>(cp, r * w);
      store<f32>(cp + 4, g * w);
      store<f32>(cp + 8, b * w);
      store<f32>(wp, w);
    } else {
      store<f32>(cp, 0.0);
      store<f32>(cp + 4, 0.0);
      store<f32>(cp + 8, 0.0);
      store<f32>(wp, 0.0);
    }
  }

  // Step 2: Push interior RGB colors outward via separable blur on weighted color + weight normalization
  expBlurRGB(colorBuf, width, height, radPx, radPx);

  // Also sample sparse perimeter dilate weight in 3-ring search to prevent normalizing near zero
  const stepDist: i32 = (Mathf.max((1.0 as f32), Mathf.round(radPx * (0.5 as f32))) as i32);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const dp = pxBase + ((idx as usize) << 4);
      const oa = clampf(load<f32>(dp + 12), 0.0, 1.0);
      if (oa <= 1e-5) continue;

      const or = load<f32>(dp);
      const og = load<f32>(dp + 4);
      const ob = load<f32>(dp + 8);
      const invA = (1.0 as f32) / oa;
      const sr = or * invA;
      const sg = og * invA;
      const sb = ob * invA;

      const cp = colorBuf + (idx as usize) * 12;
      const br = load<f32>(cp);
      const bg = load<f32>(cp + 4);
      const bb = load<f32>(cp + 8);
      const energy = br + bg + bb;

      // Normalized directionally pushed clean foreground color
      let sumW: f32 = load<f32>(weightBuf + ((idx as usize) << 2));
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          if (ox === 0 && oy === 0) continue;
          const sx = clampCoord(x + ox * stepDist, width);
          const sy = clampCoord(y + oy * stepDist, height);
          sumW += load<f32>(weightBuf + (((sy * width + sx) as usize) << 2)) * (0.125 as f32);
        }
      }

      if (energy > 1e-4 && sumW > 1e-4) {
        const normDiv = Mathf.max(0.15, Mathf.max(br, Mathf.max(bg, bb)));
        const scaleLum = Mathf.max(luma(sr, sg, sb), (0.35 as f32));
        const extR = clampf((br / Mathf.max(1e-4, sumW)) * lerpf(1.0, scaleLum / Mathf.max(0.1, normDiv), (0.25 as f32)), 0.0, 1.0);
        const extG = clampf((bg / Mathf.max(1e-4, sumW)) * lerpf(1.0, scaleLum / Mathf.max(0.1, normDiv), (0.25 as f32)), 0.0, 1.0);
        const extB = clampf((bb / Mathf.max(1e-4, sumW)) * lerpf(1.0, scaleLum / Mathf.max(0.1, normDiv), (0.25 as f32)), 0.0, 1.0);

        const edgeZone: f32 = (1.0 as f32) - smoothstep(edgeThresh * ((1.0 as f32) - softness * (0.35 as f32)), Mathf.min(0.99, edgeThresh + (0.25 as f32)), oa) * presCore;
        const nr = lerpf(sr, extR, edgeZone);
        const ng = lerpf(sg, extG, edgeZone);
        const nb = lerpf(sb, extB, edgeZone);

        store<f32>(dp, lerpf(or, nr * oa, mix));
        store<f32>(dp + 4, lerpf(og, ng * oa, mix));
        store<f32>(dp + 8, lerpf(ob, nb * oa, mix));
      }
    }
  }
  return 0;
}
