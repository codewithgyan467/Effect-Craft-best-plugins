import { allocScratch, clampf, hash21, lerpf, paramF32, sampleBilinear, smoothstep } from "../common/ec_abi";

@inline
function vnoise(x: f32, y: f32): f32 {
  const fx = Mathf.floor(x);
  const fy = Mathf.floor(y);
  const tx = x - fx;
  const ty = y - fy;
  const ux = tx * tx * ((3.0 as f32) - (2.0 as f32) * tx);
  const uy = ty * ty * ((3.0 as f32) - (2.0 as f32) * ty);
  const a = hash21(fx, fy, 11.0);
  const b = hash21(fx + 1.0, fy, 11.0);
  const c = hash21(fx, fy + 1.0, 11.0);
  const d = hash21(fx + 1.0, fy + 1.0, 11.0);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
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
  if (nparams < 7 || width <= 0 || height <= 0) return 1;

  const strength = clampf(paramF32(params, 0) / (100.0 as f32), 0.0, 1.5);
  const turbScale = clampf(paramF32(params, 1) / (100.0 as f32), 0.2, 3.0);
  const riseSpeed = clampf(paramF32(params, 2) / (100.0 as f32), 0.0, 4.0);
  const maskStart = clampf(paramF32(params, 3) / (100.0 as f32), 0.0, 1.0);
  const mirage = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 1.0);
  const warmth = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.0);
  const mix = clampf(paramF32(params, 6) / (100.0 as f32), 0.0, 1.0);

  if (mix <= 0.0005 || strength <= 0.0005) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const copyBytes = (count as usize) * 16;
  const scratch = allocScratch(copyBytes + 48);
  const copyBase = scratch;
  const tapR = scratch + copyBytes;
  const tapG = tapR + 16;
  const tapB = tapR + 32;
  memory.copy(copyBase, pxBase, copyBytes);

  const wF = width as f32;
  const hF = height as f32;
  const sc = clampf(scale as f32, 0.25, 4.0);
  const maxDisp = (14.0 as f32) * strength * sc;
  const tF = (time as f32) * riseSpeed * (4.2 as f32);
  const freqX = ((8.5 as f32) / turbScale);
  const freqY = ((11.0 as f32) / turbScale);

  for (let y = 0; y < height; y++) {
    const ny = ((y as f32) + 0.5) / hF;
    const vMask = maskStart > 0.02
      ? smoothstep(Mathf.max(0.0, maskStart - (0.15 as f32)), Mathf.min(1.0, maskStart + (0.25 as f32)), ny)
      : (1.0 as f32);

    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const dp = pxBase + ((idx as usize) << 4);
      const oa = load<f32>(copyBase + ((idx as usize) << 4) + 12);
      if (oa <= 1e-5 || vMask <= 0.001) continue;

      const nx = ((x as f32) + 0.5) / wF;
      const n1 = vnoise(nx * freqX, ny * freqY + tF);
      const n2 = vnoise(nx * freqX * (2.1 as f32) + 3.7, ny * freqY * (2.1 as f32) + tF * (1.4 as f32));
      const dx = ((n1 - 0.5) * (0.65 as f32) + (n2 - 0.5) * (0.35 as f32)) * maxDisp * vMask;
      const dy = ((vnoise(nx * freqX + 7.1, ny * freqY + tF * (1.25 as f32)) - 0.5) * maxDisp * (0.85 as f32)) * vMask;

      const sx = (x as f32) + dx;
      const sy = (y as f32) + dy;
      const caShift = mirage * maxDisp * (0.32 as f32) * vMask;

      sampleBilinear(copyBase, width, height, sx + caShift, sy, tapR);
      sampleBilinear(copyBase, width, height, sx, sy, tapG);
      sampleBilinear(copyBase, width, height, sx - caShift, sy, tapB);

      const or = load<f32>(copyBase + ((idx as usize) << 4));
      const og = load<f32>(copyBase + ((idx as usize) << 4) + 4);
      const ob = load<f32>(copyBase + ((idx as usize) << 4) + 8);

      let r = clampf(load<f32>(tapR) / oa, 0.0, 1.2);
      let g = clampf(load<f32>(tapG + 4) / oa, 0.0, 1.2);
      let b = clampf(load<f32>(tapB + 8) / oa, 0.0, 1.2);

      // Subtle warm desert/exhaust mirage sheen inside active refraction zone
      if (warmth > 0.005) {
        const wEnv = warmth * vMask * (0.14 as f32);
        r = clampf(r + wEnv * (1.0 as f32), 0.0, 1.0);
        g = clampf(g + wEnv * (0.62 as f32), 0.0, 1.0);
        b = clampf(b + wEnv * (0.18 as f32), 0.0, 1.0);
      }

      store<f32>(dp, lerpf(or, r * oa, mix));
      store<f32>(dp + 4, lerpf(og, g * oa, mix));
      store<f32>(dp + 8, lerpf(ob, b * oa, mix));
    }
  }
  return 0;
}
