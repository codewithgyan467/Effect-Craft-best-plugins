import { allocScratch, clampf, fractf, hash21, lerpf, paramF32, sampleBilinear, smoothstep } from "../common/ec_abi";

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

  const density = clampf(paramF32(params, 0) / (100.0 as f32), 0.0, 1.0);
  const dropSize = clampf(paramF32(params, 1) / (100.0 as f32), 0.2, 2.5);
  const mistAmt = clampf(paramF32(params, 2) / (100.0 as f32), 0.0, 1.0);
  const sweepPos = paramF32(params, 3) / (100.0 as f32);
  const gloss = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 1.5);
  const slideSpd = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 2.5);
  const mix = clampf(paramF32(params, 6) / (100.0 as f32), 0.0, 1.0);

  if (mix <= 0.0005) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const copyBytes = (count as usize) * 16;
  const scratch = allocScratch(copyBytes + 16);
  const copyBase = scratch;
  const tap = scratch + copyBytes;
  memory.copy(copyBase, pxBase, copyBytes);

  const wF = width as f32;
  const hF = height as f32;
  const minD = Mathf.max(1.0, Mathf.min(wF, hF));
  const sc = clampf(scale as f32, 0.25, 4.0);
  const cellPx = Mathf.max(8.0, (minD * (0.045 as f32)) * dropSize * sc);
  const tF = (time as f32) * slideSpd;

  for (let y = 0; y < height; y++) {
    const ny = ((y as f32) + 0.5) / hF;
    for (let x = 0; x < width; x++) {
      const nx = ((x as f32) + 0.5) / wF;
      const dp = pxBase + (((y * width + x) as usize) << 4);
      const oa = load<f32>(copyBase + (((y * width + x) as usize) << 4) + 12);
      if (oa <= 1e-5) continue;

      const or = load<f32>(copyBase + (((y * width + x) as usize) << 4));
      const og = load<f32>(copyBase + (((y * width + x) as usize) << 4) + 4);
      const ob = load<f32>(copyBase + (((y * width + x) as usize) << 4) + 8);

      // Cellular droplet field with gentle downward gravity creep on larger drops
      const gx = (x as f32) / cellPx;
      const gy = (y as f32) / cellPx - tF * (0.35 as f32);
      const cix = Mathf.floor(gx);
      const ciy = Mathf.floor(gy);
      const hSeed = hash21(cix, ciy, 19.0);
      let refX: f32 = 0.0;
      let refY: f32 = 0.0;
      let specBoost: f32 = 0.0;
      let dropMask: f32 = 0.0;

      if (hSeed < density) {
        const jx = hash21(cix, ciy, 3.0) * (0.55 as f32) + (0.225 as f32);
        const jy = hash21(cix, ciy, 7.0) * (0.55 as f32) + (0.225 as f32);
        const fx = fractf(gx) - jx;
        const fy = (fractf(gy) - jy) * (0.78 as f32);
        const rad = (0.14 as f32) + hash21(cix, ciy, 11.0) * (0.24 as f32);
        const dist = Mathf.hypot(fx, fy);
        if (dist < rad) {
          dropMask = (1.0 as f32) - smoothstep(rad * (0.75 as f32), rad, dist);
          // Spherical lens normal magnification inside droplet
          refX = -(fx / Mathf.max(0.02, rad)) * cellPx * (0.45 as f32) * dropMask;
          refY = -(fy / Mathf.max(0.02, rad)) * cellPx * (0.45 as f32) * dropMask;
          // Crisp commercial studio specular glint top-left + bottom bounce
          const hl: f32 = Mathf.max((0.0 as f32), (1.0 as f32) - Mathf.hypot(fx + rad * (0.35 as f32), fy + rad * (0.35 as f32)) / (rad * (0.45 as f32)));
          specBoost = hl * hl * gloss * (0.95 as f32);
        }
      }

      sampleBilinear(copyBase, width, height, (x as f32) + refX, (y as f32) + refY, tap);
      let r = clampf(load<f32>(tap) / oa, 0.0, 1.2);
      let g = clampf(load<f32>(tap + 4) / oa, 0.0, 1.2);
      let b = clampf(load<f32>(tap + 8) / oa, 0.0, 1.2);

      // Chilled bottle condensation frost haze cleared sharply inside water droplets
      if (mistAmt > 0.005) {
        const microM: f32 = ((0.5 as f32) + (0.5 as f32) * hash21((x as f32) * (0.5 as f32), (y as f32) * (0.5 as f32), 5.0)) * mistAmt * (0.18 as f32) * ((1.0 as f32) - dropMask);
        r = lerpf(r, (0.88 as f32), microM);
        g = lerpf(g, (0.94 as f32), microM);
        b = lerpf(b, (0.98 as f32), microM);
      }

      // Vertical angled softbox studio highlight sweep across bottle/packshot
      const sweepCoord: f32 = nx * (0.85 as f32) + ny * (0.25 as f32);
      const swBand: f32 = Mathf.exp(-Mathf.pow((sweepCoord - sweepPos) / (0.095 as f32), (2.0 as f32))) * gloss * (0.26 as f32);
      const totalSpec: f32 = specBoost + swBand * ((0.65 as f32) + (0.65 as f32) * dropMask);

      r = clampf(r + totalSpec * (0.96 as f32), 0.0, 1.0);
      g = clampf(g + totalSpec * (0.98 as f32), 0.0, 1.0);
      b = clampf(b + totalSpec, 0.0, 1.0);

      store<f32>(dp, lerpf(or, r * oa, mix));
      store<f32>(dp + 4, lerpf(og, g * oa, mix));
      store<f32>(dp + 8, lerpf(ob, b * oa, mix));
    }
  }
  return 0;
}
