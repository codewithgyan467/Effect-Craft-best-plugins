import { clampf, hash21, lerpf, luma, paramF32 } from "../common/ec_abi";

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

  const pal = Mathf.round(paramF32(params, 0)) as i32;
  const cell = Mathf.max(4.0, paramF32(params, 1) * Mathf.max(0.35, scale as f32));
  const rainSpd = paramF32(params, 2) / (15.0 as f32);
  const contrast = clampf(paramF32(params, 3) / (100.0 as f32), 0.0, 1.0);
  const origMix = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 0.85);
  const mix = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.0);
  if (mix <= 0.0005) return 0;

  let cr: f32 = 0.14, cg: f32 = 1.0, cb: f32 = 0.36;
  if (pal === 1) {
    cr = 0.14; cg = 0.88; cb = 1.0;
  } else if (pal === 2) {
    cr = 1.0; cg = 0.68; cb = 0.12;
  } else if (pal === 3) {
    cr = 0.96; cg = 0.97; cb = 1.0;
  }

  const pxBase = pixels as usize;
  const tF: f32 = time as f32;
  const stepT: f32 = Mathf.floor(tF * ((8.0 as f32) + rainSpd * (2.5 as f32)));
  const invCell: f32 = (1.0 as f32) / cell;

  for (let y = 0; y < height; y++) {
    const cy = Mathf.floor((y as f32) * invCell);
    const py = ((y as f32) - cy * cell) * invCell;
    const sampleY = clampf(cy * cell + cell * (0.5 as f32), 0.0, (height - 1) as f32) as i32;

    for (let x = 0; x < width; x++) {
      const cx = Mathf.floor((x as f32) * invCell);
      const px = ((x as f32) - cx * cell) * invCell;
      const sampleX = clampf(cx * cell + cell * (0.5 as f32), 0.0, (width - 1) as f32) as i32;

      const cPtr = pxBase + (((sampleY * width + sampleX) as usize) << 4);
      let lum = luma(load<f32>(cPtr), load<f32>(cPtr + 4), load<f32>(cPtr + 8));
      lum = clampf((lum - (0.5 as f32)) * ((1.0 as f32) + contrast * (1.8 as f32)) + (0.5 as f32), 0.0, 1.0);

      // 3x4 procedural glyph sub-pixel density based on block luminance
      const gx = Mathf.floor(px * (3.0 as f32));
      const gy = Mathf.floor(py * (4.0 as f32));
      const inMargin = px < (0.12 as f32) || px > (0.88 as f32) || py < (0.10 as f32) || py > (0.90 as f32);
      const glyphSeed = hash21(cx * (3.0 as f32) + gx, cy * (4.0 as f32) + gy, stepT * (0.1 as f32) + (1.0 as f32));
      const bitOn: f32 = (!inMargin && glyphSeed < lum * (1.18 as f32) + (0.04 as f32)) ? (1.0 as f32) : (0.0 as f32);

      // Matrix vertical shimmer column
      const colOff = hash21(cx, 1.0, 9.0) * (12.0 as f32);
      const wave = (cy * (0.35 as f32) - tF * rainSpd + colOff);
      const trail = wave - Mathf.floor(wave);
      const shimmer: f32 = trail > (0.86 as f32) ? (1.35 as f32) : ((0.65 as f32) + trail * (0.45 as f32));

      const intensity = bitOn * (0.25 + lum * (0.95 as f32)) * shimmer;
      const dst = pxBase + (((y * width + x) as usize) << 4);
      const or = load<f32>(dst);
      const og = load<f32>(dst + 4);
      const ob = load<f32>(dst + 8);
      const oa = load<f32>(dst + 12);

      const mr = clampf(or * origMix + cr * intensity, 0.0, 1.4);
      const mg = clampf(og * origMix + cg * intensity, 0.0, 1.4);
      const mb = clampf(ob * origMix + cb * intensity, 0.0, 1.4);

      store<f32>(dst, lerpf(or, mr, mix));
      store<f32>(dst + 4, lerpf(og, mg, mix));
      store<f32>(dst + 8, lerpf(ob, mb, mix));
      store<f32>(dst + 12, oa);
    }
  }
  return 0;
}
