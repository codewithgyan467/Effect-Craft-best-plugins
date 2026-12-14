import {
  allocScratch,
  clampf,
  fractf,
  hash21,
  paramF32,
  sampleBilinear,
  smoothstep
} from "../common/ec_abi";

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  time: f64,
  scale: f64
): i32 {
  if (nparams < 7 || width <= 0 || height <= 0) return 1;

  const scanlines = clampf(paramF32(params, 0) / 100.0, 0.0, 1.0);
  const chroma = Mathf.max(0.0, paramF32(params, 1) * (scale as f32));
  const wobble = Mathf.max(0.0, paramF32(params, 2) * (scale as f32));
  const tracking = clampf(paramF32(params, 3) / 100.0, 0.0, 1.0);
  const noiseAmt = clampf(paramF32(params, 4) / 100.0, 0.0, 1.0);
  const warpAmt = clampf(paramF32(params, 5) / 100.0, 0.0, 1.0) * 0.35;
  const speed = Mathf.max(0.0, paramF32(params, 6));

  const t = (time as f32) * speed;
  const pxBase = pixels as usize;
  const frameBytes = ((width as usize) * (height as usize)) << 4;
  // Copy source pixels + reserve 48 bytes (3 x 16) for bilinear sample outputs
  const scratch = allocScratch(frameBytes + 48);
  memory.copy(scratch, pxBase, frameBytes);
  const sR = scratch + frameBytes;
  const sG = sR + 16;
  const sB = sR + 32;

  const fw = width as f32;
  const fh = height as f32;
  const invW: f32 = (1.0 as f32) / fw;
  const invH: f32 = (1.0 as f32) / fh;

  // Rolling VHS tracking bar position
  const barY: f32 = fractf(t * (0.22 as f32));

  for (let y = 0; y < height; y++) {
    const v: f32 = ((y as f32) + (0.5 as f32)) * invH;
    const ny: f32 = v * (2.0 as f32) - (1.0 as f32);

    // Tape wobble + rolling tracking tear offset
    const lineRand: f32 = hash21(y as f32, 1.0, Mathf.floor(t * 24.0)) - (0.5 as f32);
    let xOff: f32 = Mathf.sin(v * 26.0 + t * 9.0) * wobble * 0.65 + lineRand * wobble * 0.9;

    const distBar = Mathf.abs(v - barY);
    if (tracking > 0.01 && distBar < 0.09) {
      const band: f32 = (1.0 as f32) - distBar / (0.09 as f32);
      xOff += (hash21(y as f32, 7.0, t * 30.0) - (0.5 as f32)) * 48.0 * tracking * band * (scale as f32);
    }

    const scanFactor: f32 =
      (1.0 as f32) - scanlines * (0.42 as f32) * ((0.5 as f32) + (0.5 as f32) * Mathf.sin((y as f32) * (3.1415927 as f32) / Mathf.max(1.0, scale as f32)));

    for (let x = 0; x < width; x++) {
      const u: f32 = ((x as f32) + (0.5 as f32)) * invW;
      const nx: f32 = u * (2.0 as f32) - (1.0 as f32);
      const r2: f32 = nx * nx + ny * ny;

      // Barrel warp
      const k: f32 = (1.0 as f32) + warpAmt * r2;
      const su: f32 = (nx * k * (0.5 as f32) + (0.5 as f32)) * fw + xOff;
      const sv: f32 = (ny * k * (0.5 as f32) + (0.5 as f32)) * fh;

      const dst = pxBase + (((y * width + x) as usize) << 4);
      if (su < 0.0 || su >= fw || sv < 0.0 || sv >= fh) {
        store<f32>(dst, 0.0);
        store<f32>(dst + 4, 0.0);
        store<f32>(dst + 8, 0.0);
        store<f32>(dst + 12, 0.0);
        continue;
      }

      sampleBilinear(scratch, width, height, su - chroma, sv, sR);
      sampleBilinear(scratch, width, height, su, sv, sG);
      sampleBilinear(scratch, width, height, su + chroma, sv, sB);

      let outR = load<f32>(sR);
      let outG = load<f32>(sG + 4);
      let outB = load<f32>(sB + 8);
      const outA = load<f32>(sG + 12);

      // Subtle CRT RGB subpixel phosphor tint
      const triad = x % 3;
      const maskAmt: f32 = scanlines * (0.18 as f32);
      if (triad == 0) outR *= (1.0 as f32) + maskAmt;
      else if (triad == 1) outG *= (1.0 as f32) + maskAmt;
      else outB *= (1.0 as f32) + maskAmt;

      outR *= scanFactor;
      outG *= scanFactor;
      outB *= scanFactor;

      if (noiseAmt > 0.001) {
        const snow: f32 = (hash21(x as f32, y as f32, t * 47.0) - (0.5 as f32)) * noiseAmt * (0.45 as f32) * outA;
        const trackingSnow: f32 =
          tracking > 0.05 && distBar < 0.045
            ? (hash21(x as f32, y as f32, t * 91.0) - (0.2 as f32)) * tracking * (0.7 as f32) * outA
            : 0.0;
        outR += snow + trackingSnow;
        outG += snow + trackingSnow;
        outB += snow + trackingSnow;
      }

      // CRT edge vignette when curved
      if (warpAmt > 0.01) {
        const edge: f32 = (1.0 as f32) - smoothstep(0.75, 1.55, r2) * warpAmt * (1.4 as f32);
        outR *= edge;
        outG *= edge;
        outB *= edge;
      }

      store<f32>(dst, Mathf.max(0.0, outR));
      store<f32>(dst + 4, Mathf.max(0.0, outG));
      store<f32>(dst + 8, Mathf.max(0.0, outB));
      store<f32>(dst + 12, clampf(outA, 0.0, 1.0));
    }
  }
  return 0;
}
