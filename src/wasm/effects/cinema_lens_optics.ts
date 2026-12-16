import { allocScratch, clampf, lerpf, paramF32, sampleBilinear, smoothstep } from "../common/ec_abi";

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  _time: f64,
  scale: f64
): i32 {
  if (nparams < 7 || width <= 0 || height <= 0) return 1;

  const profile = Mathf.round(paramF32(params, 0)) as i32;
  const distAmt = clampf(paramF32(params, 1) / (100.0 as f32), -0.6, 0.6);
  const chromaAmt = clampf(paramF32(params, 2) / (100.0 as f32), 0.0, 1.0);
  const comaAmt = clampf(paramF32(params, 3) / (100.0 as f32), 0.0, 1.0);
  const vigAmt = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 1.0);
  const breathing = clampf(paramF32(params, 5) / (100.0 as f32), -0.25, 0.25);
  const mix = clampf(paramF32(params, 6) / (100.0 as f32), 0.0, 1.0);

  if (mix <= 0.0005) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const copyBytes = (count as usize) * 16;
  const scratch = allocScratch(copyBytes + 64);
  const copyBase = scratch;
  const tapR = scratch + copyBytes;
  const tapG = tapR + 16;
  const tapB = tapR + 32;
  const tapBlur = tapR + 48;
  memory.copy(copyBase, pxBase, copyBytes);

  const wF = width as f32;
  const hF = height as f32;
  const halfW = wF * (0.5 as f32);
  const halfH = hF * (0.5 as f32);
  const squeezeX: f32 = profile === 0 ? 1.32 : 1.0;
  const squeezeY: f32 = profile === 0 ? 0.88 : 1.0;
  const breathScale = (1.0 as f32) - breathing;
  const sc = clampf(scale as f32, 0.25, 4.0);

  for (let y = 0; y < height; y++) {
    const ny0 = ((y as f32) + 0.5 - halfH) / Mathf.max(1.0, halfH);
    for (let x = 0; x < width; x++) {
      const nx0 = ((x as f32) + 0.5 - halfW) / Mathf.max(1.0, halfW);
      const nx = nx0 * breathScale;
      const ny = ny0 * breathScale;

      const rx = nx * squeezeX;
      const ry = ny * squeezeY;
      const r2 = nx * nx + ny * ny;
      const catR2 = rx * rx * (0.65 as f32) + ry * ry;

      // K1 + K2 optical radial warp
      const k1 = distAmt * (profile === 2 ? (0.48 as f32) : (0.30 as f32));
      const warp = (1.0 as f32) + k1 * r2 + k1 * (0.28 as f32) * r2 * r2;
      const sx = halfW + nx * warp * halfW;
      const sy = halfH + ny * warp * halfH;

      // Radial edge-only lateral chromatic aberration
      const caScale = (0.018 as f32) * chromaAmt * r2;
      const caOffX = nx * caScale * halfW;
      const caOffY = ny * caScale * halfH;

      sampleBilinear(copyBase, width, height, sx + caOffX, sy + caOffY, tapR);
      sampleBilinear(copyBase, width, height, sx, sy, tapG);
      sampleBilinear(copyBase, width, height, sx - caOffX, sy - caOffY, tapB);

      let r = load<f32>(tapR);
      let g = load<f32>(tapG + 4);
      let b = load<f32>(tapB + 8);
      const a = load<f32>(tapG + 12);

      // Coma radial edge softness
      const edgeMask = smoothstep(0.32, 1.35, r2);
      if (comaAmt > 0.01 && edgeMask > 0.01) {
        const cSpread = edgeMask * comaAmt * (4.2 as f32) * sc;
        sampleBilinear(copyBase, width, height, sx - nx * cSpread, sy - ny * cSpread, tapBlur);
        const wComa = edgeMask * comaAmt * (0.42 as f32);
        r = lerpf(r, load<f32>(tapBlur), wComa);
        g = lerpf(g, load<f32>(tapBlur + 4), wComa);
        b = lerpf(b, load<f32>(tapBlur + 8), wComa);
      }

      // Optical cat's-eye / cos^4 vignette
      const vig = (1.0 as f32) - vigAmt * smoothstep(0.28, 1.55, catR2) * (0.72 as f32);

      const dp = pxBase + (((y * width + x) as usize) << 4);
      const origR = load<f32>(copyBase + (((y * width + x) as usize) << 4));
      const origG = load<f32>(copyBase + (((y * width + x) as usize) << 4) + 4);
      const origB = load<f32>(copyBase + (((y * width + x) as usize) << 4) + 8);
      const origA = load<f32>(copyBase + (((y * width + x) as usize) << 4) + 12);

      store<f32>(dp, lerpf(origR, r * vig, mix));
      store<f32>(dp + 4, lerpf(origG, g * vig, mix));
      store<f32>(dp + 8, lerpf(origB, b * vig, mix));
      store<f32>(dp + 12, lerpf(origA, a, mix));
    }
  }
  return 0;
}
