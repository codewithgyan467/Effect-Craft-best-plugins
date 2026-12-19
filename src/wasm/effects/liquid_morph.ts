import { allocScratch, clampf, expBlurRGB, lerpf, paramF32, sampleBilinear, smoothstep } from "../common/ec_abi";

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
  time: f64,
  scale: f64
): i32 {
  if (nparams < 6 || width <= 0 || height <= 0) return 1;

  const sc = clampf(scale as f32, 0.25, 4.0);
  const smoothPx = Mathf.max(0.0, finiteOr(paramF32(params, 0), 12.0) * sc);
  const thresh = clampf(finiteOr(paramF32(params, 1), 48.0) / (100.0 as f32), 0.05, 0.95);
  const crisp = clampf(finiteOr(paramF32(params, 2), 82.0) / (100.0 as f32), 0.0, 1.0);
  const wobble = clampf(finiteOr(paramF32(params, 3), 18.0) / (100.0 as f32), 0.0, 1.0);
  const chromaRim = clampf(finiteOr(paramF32(params, 4), 24.0) / (100.0 as f32), 0.0, 1.0);
  const mix = clampf(finiteOr(paramF32(params, 5), 100.0) / (100.0 as f32), 0.0, 1.0);

  if (mix <= 0.0005) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const copyBytes = (count as usize) << 4;
  const rgbBytes = (count as usize) * 12;
  const scratch = allocScratch(copyBytes + rgbBytes + 16);
  const copyBase = scratch;
  const fieldBuf = scratch + copyBytes;
  const tap = fieldBuf + rgbBytes;
  memory.copy(copyBase, pxBase, copyBytes);

  // Store alpha + premultiplied RGB into blurred scalar/color metaball field
  for (let i = 0; i < count; i++) {
    const sp = copyBase + ((i as usize) << 4);
    const fp = fieldBuf + (i as usize) * 12;
    const a = clampf(finiteOr(load<f32>(sp + 12), 0.0), 0.0, 1.0);
    // Pack alpha in R, unpremultiplied/weighted brightness in G, B for rim color preservation
    store<f32>(fp, a);
    store<f32>(fp + 4, clampf(finiteOr(load<f32>(sp), 0.0), 0.0, 4.0));
    store<f32>(fp + 8, clampf(finiteOr(load<f32>(sp + 8), 0.0), 0.0, 4.0));
  }

  if (smoothPx > 0.35) {
    expBlurRGB(fieldBuf, width, height, smoothPx, smoothPx);
  }

  const wF = width as f32;
  const hF = height as f32;
  const tF = finiteOr(time as f32, 0.0);
  const wobbleAmp = wobble * (10.0 as f32) * sc;
  const halfBand = lerpf(0.28, 0.025, crisp);
  const edgeLo = clampf(thresh - halfBand, 0.0, 0.99);
  const edgeHi = clampf(thresh + halfBand, edgeLo + 0.005, 1.0);

  for (let y = 0; y < height; y++) {
    const ny = ((y as f32) + 0.5) / hF;
    for (let x = 0; x < width; x++) {
      const nx = ((x as f32) + 0.5) / wF;
      const idx = y * width + x;
      const dp = pxBase + ((idx as usize) << 4);
      const sp = copyBase + ((idx as usize) << 4);

      const wx = wobbleAmp > 0.01 ? Mathf.sin(ny * (18.0 as f32) + tF * (3.1 as f32)) * wobbleAmp : 0.0;
      const wy = wobbleAmp > 0.01 ? Mathf.cos(nx * (16.0 as f32) - tF * (2.6 as f32)) * wobbleAmp : 0.0;
      const sx = clampf((x as f32) + wx, 0.0, wF - 1.0);
      const sy = clampf((y as f32) + wy, 0.0, hF - 1.0);

      const sXi = Mathf.floor(sx) as i32;
      const sYi = Mathf.floor(sy) as i32;
      const fp = fieldBuf + ((sYi * width + sXi) as usize) * 12;
      const blurA = clampf(finiteOr(load<f32>(fp), 0.0), 0.0, 1.0);
      const newA = smoothstep(edgeLo, edgeHi, blurA);

      sampleBilinear(copyBase, width, height, sx, sy, tap);
      const origA = clampf(finiteOr(load<f32>(sp + 12), 0.0), 0.0, 1.0);
      const origR = finiteOr(load<f32>(sp), 0.0);
      const origG = finiteOr(load<f32>(sp + 4), 0.0);
      const origB = finiteOr(load<f32>(sp + 8), 0.0);

      const tapA = clampf(finiteOr(load<f32>(tap + 12), 0.0), 0.0, 1.0);
      let baseR = finiteOr(load<f32>(tap), 0.0);
      let baseG = finiteOr(load<f32>(tap + 4), 0.0);
      let baseB = finiteOr(load<f32>(tap + 8), 0.0);

      // Reconstruct straight RGB so gooey bridge areas remain cleanly colored instead of dark halos
      if (tapA > (0.04 as f32)) {
        const inv = (1.0 as f32) / tapA;
        baseR = clampf(baseR * inv, 0.0, 4.0);
        baseG = clampf(baseG * inv, 0.0, 4.0);
        baseB = clampf(baseB * inv, 0.0, 4.0);
      } else {
        baseR = clampf(finiteOr(load<f32>(fp + 4), 0.8), 0.0, 2.0);
        baseB = clampf(finiteOr(load<f32>(fp + 8), 1.0), 0.0, 2.0);
        baseG = clampf((baseR + baseB) * (0.52 as f32), 0.0, 2.0);
      }

      // Glossy liquid rim highlight right along the threshold crossing
      const rimDist = Mathf.abs(blurA - thresh);
      const rim = (1.0 as f32) - smoothstep(0.0, 0.14, rimDist);
      const rimBoost = rim * chromaRim * newA;
      const outR = (baseR + rimBoost * (0.38 as f32)) * newA;
      const outG = (baseG + rimBoost * (0.72 as f32)) * newA;
      const outB = (baseB + rimBoost * (1.05 as f32)) * newA;

      store<f32>(dp, finiteOr(lerpf(origR, outR, mix), origR));
      store<f32>(dp + 4, finiteOr(lerpf(origG, outG, mix), origG));
      store<f32>(dp + 8, finiteOr(lerpf(origB, outB, mix), origB));
      store<f32>(dp + 12, clampf(finiteOr(lerpf(origA, newA, mix), origA), 0.0, 1.0));
    }
  }

  return 0;
}
