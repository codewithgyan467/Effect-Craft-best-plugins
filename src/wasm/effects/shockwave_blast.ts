import { allocScratch, clampf, lerpf, paramF32, sampleBilinear, smoothstep } from "../common/ec_abi";

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  _time: f64,
  _scale: f64
): i32 {
  if (nparams < 8 || width <= 0 || height <= 0) return 1;

  const progress = clampf(paramF32(params, 0) / (100.0 as f32), 0.0, 1.0);
  const ox = clampf(paramF32(params, 1) / (100.0 as f32), 0.0, 1.0);
  const oy = clampf(paramF32(params, 2) / (100.0 as f32), 0.0, 1.0);
  const ringW = clampf(paramF32(params, 3) / (100.0 as f32), 0.02, 0.6);
  const refract = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 2.0);
  const chroma = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.0);
  const edgeGlow = clampf(paramF32(params, 6) / (100.0 as f32), 0.0, 2.0);
  const mix = clampf(paramF32(params, 7) / (100.0 as f32), 0.0, 1.0);

  if (progress <= 0.001 || progress >= 0.999 || mix <= 0.001) return 0;

  const count = width * height;
  const byteLen = (count as usize) << 4;
  const pxBase = pixels as usize;
  const scratch = allocScratch(byteLen + 48);
  memory.copy(scratch, pxBase, byteLen);
  const tmpR = scratch + byteLen;
  const tmpG = tmpR + 16;
  const tmpB = tmpR + 32;

  const wF = width as f32;
  const hF = height as f32;
  const minD = Mathf.max(1.0, Mathf.min(wF, hF));
  const aspect = wF / minD;
  const hAspect = hF / minD;
  const cx = ox * aspect;
  const cy = oy * hAspect;
  const waveRadius: f32 = Mathf.pow(progress, 0.62 as f32) * Mathf.max(aspect, hAspect) * (0.95 as f32);
  const envFade: f32 = smoothstep(0.0, 0.06, progress) * ((1.0 as f32) - smoothstep(0.70, 1.0, progress));
  const dispPxMax = refract * minD * (0.095 as f32) * envFade;

  for (let y = 0; y < height; y++) {
    const py = (((y as f32) + (0.5 as f32)) / hF) * hAspect;
    for (let x = 0; x < width; x++) {
      const px = (((x as f32) + (0.5 as f32)) / wF) * aspect;
      const dx = px - cx;
      const dy = py - cy;
      const dist = Mathf.hypot(dx, dy);
      const diff = dist - waveRadius;
      if (Mathf.abs(diff) > ringW) continue;

      const uNorm = diff / ringW; // -1..1
      const bell: f32 = Mathf.cos(uNorm * (1.5708 as f32));
      const waveProfile: f32 = bell * bell * Mathf.sin(uNorm * (3.14159 as f32));
      const invD = (1.0 as f32) / Mathf.max(0.005, dist);
      const nx = dx * invD;
      const ny = dy * invD;

      const shiftBase = waveProfile * dispPxMax;
      const gx = (x as f32) - nx * shiftBase;
      const gy = (y as f32) - ny * shiftBase;
      const chFactor = chroma * (0.38 as f32);

      sampleBilinear(scratch, width, height, (x as f32) - nx * shiftBase * ((1.0 as f32) + chFactor), (y as f32) - ny * shiftBase * ((1.0 as f32) + chFactor), tmpR);
      sampleBilinear(scratch, width, height, gx, gy, tmpG);
      sampleBilinear(scratch, width, height, (x as f32) - nx * shiftBase * ((1.0 as f32) - chFactor), (y as f32) - ny * shiftBase * ((1.0 as f32) - chFactor), tmpB);

      const sheen = bell * bell * edgeGlow * envFade * (0.45 as f32);
      const dst = pxBase + (((y * width + x) as usize) << 4);
      const oR = load<f32>(dst);
      const oG = load<f32>(dst + 4);
      const oB = load<f32>(dst + 8);
      const oA = load<f32>(dst + 12);

      store<f32>(dst, Mathf.max(0.0, lerpf(oR, load<f32>(tmpR) + sheen, mix)));
      store<f32>(dst + 4, Mathf.max(0.0, lerpf(oG, load<f32>(tmpG + 4) + sheen * (0.94 as f32), mix)));
      store<f32>(dst + 8, Mathf.max(0.0, lerpf(oB, load<f32>(tmpB + 8) + sheen * (1.05 as f32), mix)));
      store<f32>(dst + 12, clampf(lerpf(oA, load<f32>(tmpG + 12), mix), 0.0, 1.0));
    }
  }
  return 0;
}
