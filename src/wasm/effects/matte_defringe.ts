import {
  allocScratch,
  clampCoord,
  clampf,
  expBlurRGB,
  lerpf,
  paramF32,
  smoothstep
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
  if (nparams < 5 || width <= 0 || height <= 0) return 1;

  const scaleF = clampf(scale as f32, 0.25, 4.0);
  const chokeRaw = paramF32(params, 0) * scaleF;
  const softness = clampf(paramF32(params, 1) / (100.0 as f32), 0.0, 1.0);
  const inpaintRad = Mathf.max(0.0, paramF32(params, 2) * scaleF);
  const edgeGamma = clampf(paramF32(params, 3), 0.25, 3.0);
  const mix = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 1.0);

  if (mix <= 0.0005) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const floatBytes = (count as usize) << 2;
  const rgbBytes = (count as usize) * 12;
  // alphaH + alphaHV(packed RGB) + inpaintRGB + inpaintWeightRGB
  const scratch = allocScratch(floatBytes + rgbBytes * 3);
  const alphaH = scratch;
  const alphaRgb = scratch + floatBytes;
  const inpaintRgb = alphaRgb + rgbBytes;
  const weightRgb = inpaintRgb + rgbBytes;

  // Step 1: Separable sub-pixel morphological choke (erode < 0, dilate > 0)
  const isErode = chokeRaw < 0.0;
  const absChoke = Mathf.min(24.0, Mathf.abs(chokeRaw));
  const rInt = Mathf.floor(absChoke) as i32;
  const rFrac = absChoke - (rInt as f32);

  if (absChoke <= 0.02) {
    for (let i = 0; i < count; i++) {
      const a = clampf(load<f32>(pxBase + ((i as usize) << 4) + 12), 0.0, 1.0);
      const mp = alphaRgb + (i as usize) * 12;
      store<f32>(mp, a);
      store<f32>(mp + 4, a);
      store<f32>(mp + 8, 0.0);
    }
  } else {
    const rMax = rInt + (rFrac > 0.001 ? 1 : 0);
    // Horizontal pass
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let exInner = load<f32>(pxBase + (((y * width + x) as usize) << 4) + 12);
        let exOuter = exInner;
        for (let d = -rMax; d <= rMax; d++) {
          const sx = clampCoord(x + d, width);
          const a = clampf(load<f32>(pxBase + (((y * width + sx) as usize) << 4) + 12), 0.0, 1.0);
          if (isErode) {
            if (Mathf.abs(d as f32) <= (rInt as f32) && a < exInner) exInner = a;
            if (a < exOuter) exOuter = a;
          } else {
            if (Mathf.abs(d as f32) <= (rInt as f32) && a > exInner) exInner = a;
            if (a > exOuter) exOuter = a;
          }
        }
        store<f32>(alphaH + ((y * width + x) as usize) * 4, lerpf(exInner, exOuter, rFrac));
      }
    }
    // Vertical pass
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let exInner = load<f32>(alphaH + ((y * width + x) as usize) * 4);
        let exOuter = exInner;
        for (let d = -rMax; d <= rMax; d++) {
          const sy = clampCoord(y + d, height);
          const a = load<f32>(alphaH + ((sy * width + x) as usize) * 4);
          if (isErode) {
            if (Mathf.abs(d as f32) <= (rInt as f32) && a < exInner) exInner = a;
            if (a < exOuter) exOuter = a;
          } else {
            if (Mathf.abs(d as f32) <= (rInt as f32) && a > exInner) exInner = a;
            if (a > exOuter) exOuter = a;
          }
        }
        const choked = clampf(lerpf(exInner, exOuter, rFrac), 0.0, 1.0);
        const mp = alphaRgb + ((y * width + x) as usize) * 12;
        store<f32>(mp, choked);
        store<f32>(mp + 4, choked);
        store<f32>(mp + 8, 0.0);
      }
    }
  }

  if (softness > 0.005) {
    const softRad = softness * (12.0 as f32) * scaleF;
    expBlurRGB(alphaRgb, width, height, softRad, softRad);
  }

  // Step 2: Color inpainting from high-alpha core into fringe edges
  const doInpaint = inpaintRad > 0.1;
  if (doInpaint) {
    for (let i = 0; i < count; i++) {
      const sp = pxBase + ((i as usize) << 4);
      const ir = inpaintRgb + (i as usize) * 12;
      const wr = weightRgb + (i as usize) * 12;
      const a = clampf(load<f32>(sp + 12), 0.0, 1.0);
      if (a > 0.05) {
        const coreW = a * a * a;
        const invA = (1.0 as f32) / a;
        store<f32>(ir, Mathf.max(0.0, load<f32>(sp) * invA) * coreW);
        store<f32>(ir + 4, Mathf.max(0.0, load<f32>(sp + 4) * invA) * coreW);
        store<f32>(ir + 8, Mathf.max(0.0, load<f32>(sp + 8) * invA) * coreW);
        store<f32>(wr, coreW);
        store<f32>(wr + 4, 0.0);
        store<f32>(wr + 8, 0.0);
      } else {
        store<f32>(ir, 0.0);
        store<f32>(ir + 4, 0.0);
        store<f32>(ir + 8, 0.0);
        store<f32>(wr, 0.0);
        store<f32>(wr + 4, 0.0);
        store<f32>(wr + 8, 0.0);
      }
    }
    expBlurRGB(inpaintRgb, width, height, inpaintRad, inpaintRad);
    expBlurRGB(weightRgb, width, height, inpaintRad, inpaintRad);
  }

  // Step 3: Apply shaped edge alpha & uncontaminated edge color
  for (let i = 0; i < count; i++) {
    const dp = pxBase + ((i as usize) << 4);
    const origR = load<f32>(dp);
    const origG = load<f32>(dp + 4);
    const origB = load<f32>(dp + 8);
    const origA = clampf(load<f32>(dp + 12), 0.0, 1.0);

    const rawNewA = clampf(load<f32>(alphaRgb + (i as usize) * 12), 0.0, 1.0);
    const shapedA = rawNewA > 1e-5 ? Mathf.pow(rawNewA, edgeGamma) : 0.0;
    const finalA = lerpf(origA, shapedA, mix);

    if (finalA <= 1e-5) {
      store<f32>(dp, 0.0);
      store<f32>(dp + 4, 0.0);
      store<f32>(dp + 8, 0.0);
      store<f32>(dp + 12, 0.0);
      continue;
    }

    const invOrigA = origA > 1e-4 ? ((1.0 as f32) / origA) : 0.0;
    let sr = origA > 1e-4 ? Mathf.max(0.0, origR * invOrigA) : 0.0;
    let sg = origA > 1e-4 ? Mathf.max(0.0, origG * invOrigA) : 0.0;
    let sb = origA > 1e-4 ? Mathf.max(0.0, origB * invOrigA) : 0.0;

    if (doInpaint) {
      const cw = load<f32>(weightRgb + (i as usize) * 12);
      if (cw > 1e-4) {
        const ir = inpaintRgb + (i as usize) * 12;
        const cr = Mathf.max(0.0, load<f32>(ir) / cw);
        const cg = Mathf.max(0.0, load<f32>(ir + 4) / cw);
        const cb = Mathf.max(0.0, load<f32>(ir + 8) / cw);
        const edgeMask = (1.0 as f32) - smoothstep(0.18, 0.96, origA);
        const inpaintAmt = edgeMask * clampf(inpaintRad / (1.5 as f32), 0.0, 1.0);
        sr = lerpf(sr, cr, inpaintAmt * mix);
        sg = lerpf(sg, cg, inpaintAmt * mix);
        sb = lerpf(sb, cb, inpaintAmt * mix);
      }
    }

    store<f32>(dp, lerpf(origR, sr * finalA, mix));
    store<f32>(dp + 4, lerpf(origG, sg * finalA, mix));
    store<f32>(dp + 8, lerpf(origB, sb * finalA, mix));
    store<f32>(dp + 12, finalA);
  }

  return 0;
}
