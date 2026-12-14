import {
  allocScratch,
  clampf,
  lerpf,
  paramF32,
  sampleBilinear
} from "../common/ec_abi";

@inline
function foldCoord(c: f32, size: i32, mode: i32): f32 {
  if (size <= 1) return 0.0;
  const maxC = (size - 1) as f32;
  if (mode <= 0) {
    return clampf(c, 0.0, maxC);
  }
  if (mode == 1) {
    // Mirror fold inside [0, maxC]
    const period = maxC * (2.0 as f32);
    let m = c % period;
    if (m < 0.0) m += period;
    if (m > maxC) m = period - m;
    return clampf(m, 0.0, maxC);
  }
  // Repeat wrap
  const fSize = size as f32;
  let w = c % fSize;
  if (w < 0.0) w += fSize;
  return clampf(w, 0.0, maxC);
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
  if (nparams < 7 || width <= 0 || height <= 0) return 1;

  const amount = Mathf.max(0.0, paramF32(params, 0));
  const angleRad = paramF32(params, 1) * (0.017453292519943295 as f32);
  const curvature = clampf(paramF32(params, 2) / (100.0 as f32), -1.0, 1.0);
  const taper = clampf(paramF32(params, 3) / (100.0 as f32), 0.0, 1.0);
  const samples = Mathf.round(clampf(paramF32(params, 4), 6.0, 48.0)) as i32;
  const edgeMode = Mathf.round(paramF32(params, 5)) as i32;
  const mix = clampf(paramF32(params, 6) / (100.0 as f32), 0.0, 1.0);

  if (mix <= 0.0005 || amount <= 0.1) return 0;

  const scaleF = clampf(scale as f32, 0.25, 4.0);
  const halfLen = amount * scaleF * (0.82 as f32);
  const dirX = Mathf.cos(angleRad);
  const dirY = Mathf.sin(angleRad);
  const perpX = -dirY;
  const perpY = dirX;
  const sag = curvature * halfLen * (0.68 as f32);

  const count = width * height;
  const pxBase = pixels as usize;
  const rgbaBytes = (count as usize) << 4;
  // Allocate srcCopy + sampleTmp + precomputed tap table (samples * 12 bytes: dx, dy, weight)
  const tapBytes = (samples as usize) * 12;
  const scratch = allocScratch(rgbaBytes + 16 + tapBytes);
  const srcCopy = scratch;
  const sampleTmp = scratch + rgbaBytes;
  const tapTable = sampleTmp + 16;

  memory.copy(srcCopy, pxBase, rgbaBytes);

  let weightSum: f32 = 0.0;
  const nMinus1 = Mathf.max(1.0, (samples - 1) as f32);
  for (let s = 0; s < samples; s++) {
    const t = ((s as f32) / nMinus1) * (2.0 as f32) - (1.0 as f32); // [-1, +1]
    const dx = t * halfLen * dirX + (t * t) * sag * perpX;
    const dy = t * halfLen * dirY + (t * t) * sag * perpY;
    const distFall = (1.0 as f32) - Mathf.abs(t) * ((0.25 as f32) + taper * (0.55 as f32));
    const dirBias = t < 0.0 ? ((1.0 as f32) - taper * (0.58 as f32)) : (1.0 as f32);
    const w = Mathf.max(0.05, distFall * dirBias);
    const tp = tapTable + (s as usize) * 12;
    store<f32>(tp, dx);
    store<f32>(tp + 4, dy);
    store<f32>(tp + 8, w);
    weightSum += w;
  }
  const invWeight = weightSum > 1e-5 ? ((1.0 as f32) / weightSum) : (1.0 as f32);

  for (let y = 0; y < height; y++) {
    const yf = y as f32;
    for (let x = 0; x < width; x++) {
      const xf = x as f32;
      let accR: f32 = 0.0;
      let accG: f32 = 0.0;
      let accB: f32 = 0.0;
      let accA: f32 = 0.0;

      for (let s = 0; s < samples; s++) {
        const tp = tapTable + (s as usize) * 12;
        const sx = foldCoord(xf + load<f32>(tp), width, edgeMode);
        const sy = foldCoord(yf + load<f32>(tp + 4), height, edgeMode);
        const w = load<f32>(tp + 8);
        sampleBilinear(srcCopy, width, height, sx, sy, sampleTmp);
        accR += load<f32>(sampleTmp) * w;
        accG += load<f32>(sampleTmp + 4) * w;
        accB += load<f32>(sampleTmp + 8) * w;
        accA += load<f32>(sampleTmp + 12) * w;
      }

      const off = ((y * width + x) as usize) << 4;
      const sp = srcCopy + off;
      const dp = pxBase + off;

      store<f32>(dp, lerpf(load<f32>(sp), accR * invWeight, mix));
      store<f32>(dp + 4, lerpf(load<f32>(sp + 4), accG * invWeight, mix));
      store<f32>(dp + 8, lerpf(load<f32>(sp + 8), accB * invWeight, mix));
      store<f32>(dp + 12, clampf(lerpf(load<f32>(sp + 12), accA * invWeight, mix), 0.0, 1.0));
    }
  }

  return 0;
}
