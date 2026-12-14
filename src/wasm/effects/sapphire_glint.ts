import { allocScratch, clampf, clampCoord, lerpf, luma, paramF32 } from "../common/ec_abi";

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  _time: f64,
  scale: f64
): i32 {
  if (nparams < 9 || width <= 0 || height <= 0) return 1;

  const mode = Mathf.round(paramF32(params, 0)) as i32;
  const thresh = clampf(paramF32(params, 1) / (100.0 as f32), 0.25, 0.99);
  const reach = Mathf.max(3, Mathf.min(60, Mathf.round(paramF32(params, 2) * clampf(scale as f32, 0.25, 4.0)))) as i32;
  const boost = clampf(paramF32(params, 3) / (100.0 as f32), 0.0, 2.8);
  const tR = clampf(paramF32(params, 4), 0.0, 1.0);
  const tG = clampf(paramF32(params, 5), 0.0, 1.0);
  const tB = clampf(paramF32(params, 6), 0.0, 1.0);
  const baseRad = paramF32(params, 8) * (3.1415927 as f32) / (180.0 as f32);

  if (boost <= 0.002) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const accBuf = allocScratch((count as usize) * 12);
  memory.fill(accBuf, 0, (count as usize) * 12);

  const numArms: i32 = mode === 1 ? 6 : mode === 2 ? 8 : 4;
  const stepAngle: f32 = (3.1415927 as f32) * (2.0 as f32) / (numArms as f32);
  const cosBuf = allocScratch((numArms as usize) << 3);

  for (let aIdx = 0; aIdx < numArms; aIdx++) {
    const ang = baseRad + (aIdx as f32) * stepAngle + (mode === 3 && aIdx % 2 === 1 ? (0.45 as f32) : 0.0);
    store<f32>(cosBuf + ((aIdx as usize) << 3), Mathf.cos(ang));
    store<f32>(cosBuf + ((aIdx as usize) << 3) + 4, Mathf.sin(ang));
  }

  const invSpan = (1.0 as f32) / Mathf.max(0.02, (1.0 as f32) - thresh);
  const invReach = (1.0 as f32) / (reach as f32);
  const norm = boost * (0.28 as f32) * Mathf.sqrt(24.0 * invReach);
  const stride: i32 = reach > 28 ? 2 : 1;

  // Forward sparse scatter from specular highlight emitters ONLY (~500x faster than full per-pixel gather)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const src = pxBase + (((y * width + x) as usize) << 4);
      const a = load<f32>(src + 12);
      if (a <= 0.02) continue;
      const lv = luma(load<f32>(src), load<f32>(src + 4), load<f32>(src + 8)) / a;
      const pk = (lv - thresh) * invSpan;
      if (pk <= 0.04) continue;
      const hv = pk * pk * a * norm * (stride as f32);

      for (let aIdx = 0; aIdx < numArms; aIdx++) {
        const dx = load<f32>(cosBuf + ((aIdx as usize) << 3));
        const dy = load<f32>(cosBuf + ((aIdx as usize) << 3) + 4);
        for (let s = 1; s <= reach; s += stride) {
          const t = (s as f32) * invReach;
          const tx = Mathf.round((x as f32) + dx * (s as f32)) as i32;
          const ty = Mathf.round((y as f32) + dy * (s as f32)) as i32;
          if (tx < 0 || tx >= width || ty < 0 || ty >= height) break;
          const fall = (1.0 as f32) - t;
          const w = hv * fall * fall;
          const ap = accBuf + ((clampCoord(ty, height) * width + clampCoord(tx, width)) as usize) * 12;
          const pR = lerpf(tR, 1.0, (0.35 as f32) * fall + t * (0.45 as f32));
          const pG = lerpf(tG, 1.0, (0.45 as f32) * fall);
          const pB = lerpf(tB, 1.0, (0.35 as f32) * fall + fall * (0.35 as f32));
          store<f32>(ap, load<f32>(ap) + w * pR);
          store<f32>(ap + 4, load<f32>(ap + 4) + w * pG);
          store<f32>(ap + 8, load<f32>(ap + 8) + w * pB);
        }
      }
    }
  }

  for (let i = 0; i < count; i++) {
    const ap = accBuf + (i as usize) * 12;
    const addR = clampf(load<f32>(ap), 0.0, 1.8);
    const addG = clampf(load<f32>(ap + 4), 0.0, 1.8);
    const addB = clampf(load<f32>(ap + 8), 0.0, 1.8);
    if (addR + addG + addB <= 0.001) continue;

    const dst = pxBase + ((i as usize) << 4);
    const r = load<f32>(dst), g = load<f32>(dst + 4), b = load<f32>(dst + 8), a = load<f32>(dst + 12);
    store<f32>(dst, clampf(r + addR * ((1.0 as f32) - r * (0.28 as f32)), 0.0, 1.0));
    store<f32>(dst + 4, clampf(g + addG * ((1.0 as f32) - g * (0.28 as f32)), 0.0, 1.0));
    store<f32>(dst + 8, clampf(b + addB * ((1.0 as f32) - b * (0.28 as f32)), 0.0, 1.0));
    store<f32>(dst + 12, clampf(Mathf.max(a, Mathf.max(addR, Mathf.max(addG, addB))), 0.0, 1.0));
  }
  return 0;
}
