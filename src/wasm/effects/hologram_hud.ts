import { allocScratch, clampf, hash21, lerpf, luma, paramF32, sampleBilinear, smoothstep } from "../common/ec_abi";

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

  const tr = paramF32(params, 0);
  const tg = paramF32(params, 1);
  const tb = paramF32(params, 2);
  const scanAmt = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 1.0);
  const flickAmt = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.0);
  const glitchAmt = clampf(paramF32(params, 6) / (100.0 as f32), 0.0, 1.0);
  const rimBoost = clampf(paramF32(params, 7) / (100.0 as f32), 0.0, 1.0);
  const mix = clampf(paramF32(params, 8) / (100.0 as f32), 0.0, 1.0);
  if (mix <= 0.0005) return 0;

  const count = width * height;
  const byteLen = (count as usize) << 4;
  const pxBase = pixels as usize;
  const scratch = allocScratch(byteLen + 32);
  memory.copy(scratch, pxBase, byteLen);
  const tmpL = scratch + byteLen;
  const tmpR = tmpL + 16;

  const tF: f32 = time as f32;
  const hF: f32 = height as f32;
  const wF: f32 = width as f32;
  const scF: f32 = Mathf.max(0.35, scale as f32);
  const pulse: f32 = (1.0 as f32) - flickAmt * (0.28 as f32) * ((0.5 as f32) + (0.5 as f32) * Mathf.sin(tF * (19.0 as f32) + hash21(tF, 1.0, 2.0) * (3.14 as f32)));
  const bandY: f32 = ((tF * (0.35 as f32)) - Mathf.floor(tF * (0.35 as f32)));

  for (let y = 0; y < height; y++) {
    const ny: f32 = (y as f32) / Mathf.max(1.0, hF);
    const bandDist: f32 = Mathf.abs(ny - bandY);
    const bandHit: f32 = smoothstep(0.10, 0.0, bandDist);
    const tear: f32 = (hash21(Mathf.floor(ny * (36.0 as f32)), Mathf.floor(tF * (18.0 as f32)), 7.0) - (0.5 as f32)) * glitchAmt * ((bandHit * (28.0 as f32)) + (5.0 as f32)) * scF;
    const scanWave: f32 = (0.5 as f32) + (0.5 as f32) * Mathf.sin((y as f32) * ((1.25 as f32) / scF) + tF * (8.0 as f32));
    const scanMask: f32 = (1.0 as f32) - scanAmt * ((0.55 as f32) * ((1.0 as f32) - scanWave));

    for (let x = 0; x < width; x++) {
      const fx: f32 = (x as f32) + tear;
      const fy: f32 = y as f32;
      sampleBilinear(scratch, width, height, fx, fy, tmpL);
      sampleBilinear(scratch, width, height, fx + (2.0 as f32), fy + (1.0 as f32), tmpR);

      const r0 = load<f32>(tmpL);
      const g0 = load<f32>(tmpL + 4);
      const b0 = load<f32>(tmpL + 8);
      const a0 = load<f32>(tmpL + 12);

      const lum0 = luma(r0, g0, b0);
      const lum1 = luma(load<f32>(tmpR), load<f32>(tmpR + 4), load<f32>(tmpR + 8));
      const edge = Mathf.abs(lum0 - lum1) * (2.6 as f32) * rimBoost;

      const beam = clampf(lum0 * (1.15 as f32) + edge + bandHit * (0.14 as f32), 0.0, 1.8) * scanMask * pulse;
      const hr = tr * beam + edge * (0.45 as f32);
      const hg = tg * beam + edge * (0.45 as f32);
      const hb = tb * beam + edge * (0.45 as f32);
      const ha = clampf(a0 * ((0.55 as f32) + (0.45 as f32) * scanMask) + edge * (0.25 as f32), 0.0, 1.0);

      const dst = pxBase + (((y * width + x) as usize) << 4);
      const dr = load<f32>(dst);
      const dg = load<f32>(dst + 4);
      const db = load<f32>(dst + 8);
      const da = load<f32>(dst + 12);

      store<f32>(dst, Mathf.max(0.0, lerpf(dr, dr * (0.18 as f32) + hr, mix)));
      store<f32>(dst + 4, Mathf.max(0.0, lerpf(dg, dg * (0.18 as f32) + hg, mix)));
      store<f32>(dst + 8, Mathf.max(0.0, lerpf(db, db * (0.18 as f32) + hb, mix)));
      store<f32>(dst + 12, clampf(lerpf(da, ha, mix), 0.0, 1.0));
    }
  }
  return 0;
}
