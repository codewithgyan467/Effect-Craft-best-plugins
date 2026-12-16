import { allocScratch, clampf, hash21, lerpf, paramF32, sampleBilinear, smoothstep } from "../common/ec_abi";

@inline
function vnoise(x: f32, y: f32, seed: f32): f32 {
  const fx = Mathf.floor(x);
  const fy = Mathf.floor(y);
  const tx = x - fx;
  const ty = y - fy;
  const ux = tx * tx * ((3.0 as f32) - (2.0 as f32) * tx);
  const uy = ty * ty * ((3.0 as f32) - (2.0 as f32) * ty);
  const a = hash21(fx, fy, seed);
  const b = hash21(fx + 1.0, fy, seed);
  const c = hash21(fx, fy + 1.0, seed);
  const d = hash21(fx + 1.0, fy + 1.0, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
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
  if (nparams < 10 || width <= 0 || height <= 0) return 1;

  const progress = clampf(paramF32(params, 0) / (100.0 as f32), 0.0, 1.0);
  const windDeg = paramF32(params, 1);
  const grainSize = clampf(paramF32(params, 2) / (100.0 as f32), 0.15, 2.5);
  const driftPx = Mathf.max(4.0, paramF32(params, 3) * clampf(scale as f32, 0.25, 4.0));
  const emberGlow = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 1.5);
  const eR = clampf(paramF32(params, 5), 0.0, 1.0);
  const eG = clampf(paramF32(params, 6), 0.0, 1.0);
  const eB = clampf(paramF32(params, 7), 0.0, 1.0);
  const seed = paramF32(params, 9);

  if (progress <= 0.001) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  if (progress >= 0.999) {
    memory.fill(pxBase, 0, (count as usize) << 4);
    return 0;
  }

  const copyBytes = (count as usize) * 16;
  const scratch = allocScratch(copyBytes + 16);
  const copyBase = scratch;
  const tap = scratch + copyBytes;
  memory.copy(copyBase, pxBase, copyBytes);

  const wF = width as f32;
  const hF = height as f32;
  const rad = windDeg * (0.017453292 as f32);
  const wx = Mathf.cos(rad);
  const wy = Mathf.sin(rad);
  const sc = clampf(scale as f32, 0.25, 4.0);
  const cellPx = Mathf.max(2.0, (4.0 as f32) * grainSize * sc);
  const sweepEdge = lerpf(-0.22, 1.25, progress);

  for (let y = 0; y < height; y++) {
    const ny = ((y as f32) + 0.5) / hF;
    for (let x = 0; x < width; x++) {
      const nx = ((x as f32) + 0.5) / wF;
      const idx = y * width + x;
      const dp = pxBase + ((idx as usize) << 4);

      const dirProj = (nx - 0.5) * wx + (ny - 0.5) * wy + 0.5;
      const organic = vnoise(nx * (6.5 as f32), ny * (6.5 as f32), seed) * (0.28 as f32) +
                      vnoise(nx * (18.0 as f32), ny * (18.0 as f32), seed + 7.0) * (0.12 as f32);
      const front = dirProj + (organic - 0.18);

      // Solid remaining core behind dissolve threshold
      const remainMask = smoothstep(sweepEdge - (0.06 as f32), sweepEdge + (0.05 as f32), front);
      const or = load<f32>(copyBase + ((idx as usize) << 4));
      const og = load<f32>(copyBase + ((idx as usize) << 4) + 4);
      const ob = load<f32>(copyBase + ((idx as usize) << 4) + 8);
      const oa = load<f32>(copyBase + ((idx as usize) << 4) + 12);

      // Glowing ember boundary along disintegrating front
      const emberBand = Mathf.exp(-Mathf.pow((front - sweepEdge) / (0.045 as f32), 2.0 as f32)) * (oa > 0.05 ? 1.0 : 0.0) * emberGlow;

      // Drifting granular ash / dust particles blown downwind (backward sample upwind!)
      let dustR: f32 = 0.0, dustG: f32 = 0.0, dustB: f32 = 0.0, dustA: f32 = 0.0;
      const pastFront = clampf((sweepEdge - front) / (0.55 as f32), 0.0, 1.0);
      if (pastFront > 0.01 && pastFront < 0.99) {
        const flyDist = pastFront * driftPx * ((0.55 as f32) + (0.45 as f32) * hash21(Mathf.floor((x as f32) / cellPx), Mathf.floor((y as f32) / cellPx), seed + 13.0));
        const upX: f32 = (x as f32) - wx * flyDist;
        const upY: f32 = (y as f32) - wy * flyDist - Mathf.sin(pastFront * (4.5 as f32)) * (6.0 as f32) * sc;
        sampleBilinear(copyBase, width, height, upX, upY, tap);
        const srcA = load<f32>(tap + 12);
        const speck = hash21(Mathf.floor((x as f32) / cellPx), Mathf.floor((y as f32) / cellPx), seed + 31.0);
        if (srcA > 0.05 && speck > (0.35 as f32) + pastFront * (0.48 as f32)) {
          const ashFade = ((1.0 as f32) - smoothstep(0.15, 0.98, pastFront)) * srcA * (0.85 as f32);
          const ashCol = lerpf(0.28, 0.14, pastFront);
          const emberSpark = speck > 0.86 ? emberGlow * ((1.0 as f32) - pastFront) : 0.0;
          dustR = lerpf(ashCol, eR, clampf(emberSpark, 0.0, 1.0)) * ashFade;
          dustG = lerpf(ashCol, eG, clampf(emberSpark, 0.0, 1.0)) * ashFade;
          dustB = lerpf(ashCol, eB, clampf(emberSpark, 0.0, 1.0)) * ashFade;
          dustA = ashFade;
        }
      }

      const baseA = oa * remainMask;
      const outA = clampf(baseA + dustA * ((1.0 as f32) - baseA), 0.0, 1.0);
      const outR = clampf(or * remainMask + eR * emberBand * oa + dustR * ((1.0 as f32) - baseA), 0.0, 1.0);
      const outG = clampf(og * remainMask + eG * emberBand * oa + dustG * ((1.0 as f32) - baseA), 0.0, 1.0);
      const outB = clampf(ob * remainMask + eB * emberBand * oa + dustB * ((1.0 as f32) - baseA), 0.0, 1.0);

      store<f32>(dp, outR);
      store<f32>(dp + 4, outG);
      store<f32>(dp + 8, outB);
      store<f32>(dp + 12, outA);
    }
  }
  return 0;
}
