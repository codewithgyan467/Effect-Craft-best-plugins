import { allocScratch, clampf, clampCoord, expBlurRGB, lerpf, luma, paramF32 } from "../common/ec_abi";

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  time: f64,
  scale: f64
): i32 {
  if (nparams < 9 || width <= 0 || height <= 0) return 1;

  const style = Mathf.round(paramF32(params, 0)) as i32;
  const coreRadius = clampf(paramF32(params, 1), 1.0, 24.0) * clampf(scale as f32, 0.25, 4.0);
  const glowSpread = clampf(paramF32(params, 2) / (100.0 as f32), 0.0, 2.0);
  const thresh = clampf(paramF32(params, 3) / (100.0 as f32), 0.03, 0.95);
  const bR = clampf(paramF32(params, 4), 0.0, 1.0);
  const bG = clampf(paramF32(params, 5), 0.0, 1.0);
  const bB = clampf(paramF32(params, 6), 0.0, 1.0);
  const flickerAmt = clampf(paramF32(params, 8) / (100.0 as f32), 0.0, 1.0);

  const count = width * height;
  const byteLen = (count as usize) << 4;
  const pxBase = pixels as usize;
  const scratch = allocScratch(byteLen + (count as usize) * 16);
  const glowBuf = scratch + byteLen;
  memory.copy(scratch, pxBase, byteLen);

  const tF = time as f32;
  const waveSpeed = style === 3 ? (18.0 as f32) : style === 1 ? (9.0 as f32) : (5.5 as f32);

  // Extract strong contour mask from both alpha boundaries (text/masks) and luminance edges (footage)
  for (let y = 0; y < height; y++) {
    const yU = clampCoord(y - 1, height);
    const yD = clampCoord(y + 1, height);
    for (let x = 0; x < width; x++) {
      const xL = clampCoord(x - 1, width);
      const xR = clampCoord(x + 1, width);
      const pL = scratch + (((y * width + xL) as usize) << 4);
      const pR = scratch + (((y * width + xR) as usize) << 4);
      const pU = scratch + (((yU * width + x) as usize) << 4);
      const pD = scratch + (((yD * width + x) as usize) << 4);

      const aL = load<f32>(pL + 12), aR = load<f32>(pR + 12), aU = load<f32>(pU + 12), aD = load<f32>(pD + 12);
      const alphaEdge = Mathf.abs(aL - aR) + Mathf.abs(aU - aD);

      const lL = luma(load<f32>(pL), load<f32>(pL + 4), load<f32>(pL + 8));
      const lR = luma(load<f32>(pR), load<f32>(pR + 4), load<f32>(pR + 8));
      const lU = luma(load<f32>(pU), load<f32>(pU + 4), load<f32>(pU + 8));
      const lD = luma(load<f32>(pD), load<f32>(pD + 4), load<f32>(pD + 8));
      const lumEdge = (Mathf.abs(lL - lR) + Mathf.abs(lU - lD)) * (0.75 as f32);

      let edge = Mathf.max(alphaEdge * (1.25 as f32), lumEdge);
      edge = clampf((edge - thresh * (0.45 as f32)) / Mathf.max(0.08, (1.0 as f32) - thresh * (0.45 as f32)), 0.0, 1.0);

      // Animated plasma / arc lightning modulation along edges
      let mod: f32 = 1.0;
      if (flickerAmt > 0.01 && edge > 0.02) {
        const w = Mathf.sin((x as f32) * (0.045 as f32) + tF * waveSpeed) * Mathf.cos((y as f32) * (0.045 as f32) - tF * waveSpeed * (0.7 as f32));
        mod = (1.0 as f32) + flickerAmt * ((style === 3 ? (0.85 as f32) : (0.42 as f32)) * w);
      }
      const coreVal = clampf(edge * mod, 0.0, 1.5);
      const gPtr = glowBuf + (((y * width + x) as usize) << 4);
      store<f32>(gPtr, coreVal); // channel 0: sharp beam energy
      store<f32>(gPtr + 4, coreVal * bR);
      store<f32>(gPtr + 8, coreVal * bG);
      store<f32>(gPtr + 12, coreVal * bB);
    }
  }

  // Blur RGB plasma aura outward using glowBuf RGB channels (offset +4 in 16B stride? Note expBlurRGB expects 12B packed, so pack tight into scratch reuse!)
  const rgbTmp = glowBuf; // Temporarily copy colored beam into tight 12-byte buffer in unused tail after saving sharp beam in scratch alpha or dedicated pass!
  // Actually let's keep sharp energy in `scratch` high precision? No, blur directly on a 12-byte buffer allocated inside extra scratch or compute box/exp blur on separated R/G/B cleanly:
  const tightRgb = scratch; // Note we still need original RGBA pixels! Wait: `pixels` holds the original pixels untouched until final write!
  // Pack glow color into `tightRgb` (12B stride) and keep sharp energy in `glowBuf` stride!
  for (let i = 0; i < count; i++) {
    const gp = glowBuf + ((i as usize) << 4);
    const tp = tightRgb + (i as usize) * 12;
    store<f32>(tp, load<f32>(gp + 4));
    store<f32>(tp + 4, load<f32>(gp + 8));
    store<f32>(tp + 8, load<f32>(gp + 12));
  }

  const blurRad = (coreRadius * (1.25 as f32) + glowSpread * (14.0 as f32)) * (0.95 as f32);
  if (blurRad > 0.4) {
    const rClamp = clampf(blurRad, 0.4, 34.0);
    expBlurRGB(tightRgb, width, height, rClamp, rClamp);
  }

  // Composite white-hot core + glowing outer Saber/Tracery aura onto `pixels`
  for (let i = 0; i < count; i++) {
    const dst = pxBase + ((i as usize) << 4);
    const gp = glowBuf + ((i as usize) << 4);
    const tp = tightRgb + (i as usize) * 12;

    const srcR = load<f32>(dst);
    const srcG = load<f32>(dst + 4);
    const srcB = load<f32>(dst + 8);
    const srcA = load<f32>(dst + 12);

    const sharp = load<f32>(gp);
    const gR = load<f32>(tp) * glowSpread * (1.85 as f32);
    const gG = load<f32>(tp + 4) * glowSpread * (1.85 as f32);
    const gB = load<f32>(tp + 8) * glowSpread * (1.85 as f32);

    const coreBoost = Mathf.pow(clampf(sharp * (coreRadius * (0.28 as f32)), 0.0, 1.5), 1.4);
    let hotR = lerpf(bR, 1.0, 0.85) * coreBoost + gR;
    let hotG = lerpf(bG, 1.0, 0.85) * coreBoost + gG;
    let hotB = lerpf(bB, 1.0, 0.85) * coreBoost + gB;

    if (style === 1) {
      // Plasma Fire shifts core yellow-orange while outer wisps glow deepember
      hotR = (1.0 as f32) * coreBoost + gR * (1.35 as f32);
      hotG = (0.72 as f32) * coreBoost + gG * (0.78 as f32);
      hotB = (0.25 as f32) * coreBoost + gB * (0.35 as f32);
    }

    const energyAlpha = clampf(Mathf.max(coreBoost, Mathf.max(gR, Mathf.max(gG, gB))) * (0.95 as f32), 0.0, 1.0);
    const outA = clampf(Mathf.max(srcA, energyAlpha), 0.0, 1.0);
    // Screen composite over original footage/text
    const outR = clampf(srcR + hotR * ((1.0 as f32) - srcR * (0.32 as f32)), 0.0, 1.0);
    const outG = clampf(srcG + hotG * ((1.0 as f32) - srcG * (0.32 as f32)), 0.0, 1.0);
    const outB = clampf(srcB + hotB * ((1.0 as f32) - srcB * (0.32 as f32)), 0.0, 1.0);

    store<f32>(dst, style === 2 ? lerpf(srcR * (0.45 as f32), outR, 0.92) : outR);
    store<f32>(dst + 4, style === 2 ? lerpf(srcG * (0.45 as f32), outG, 0.92) : outG);
    store<f32>(dst + 8, style === 2 ? lerpf(srcB * (0.45 as f32), outB, 0.92) : outB);
    store<f32>(dst + 12, outA);
  }
  return 0;
}
