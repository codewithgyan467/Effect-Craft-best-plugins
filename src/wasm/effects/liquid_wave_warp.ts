import { allocScratch, clampf, lerpf, paramF32, sampleBilinear } from "../common/ec_abi";

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  time: f64,
  scale: f64
): i32 {
  if (nparams < 6 || width <= 0 || height <= 0) return 1;

  const mode = Mathf.round(paramF32(params, 0)) as i32;
  const amp = clampf(paramF32(params, 1) / (100.0 as f32), 0.0, 1.0);
  const freq = Mathf.max(1.0, paramF32(params, 2));
  const spd = paramF32(params, 3) / (15.0 as f32);
  const chroma = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 1.0);
  const mix = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.0);
  if (amp <= 0.002 || mix <= 0.0005) return 0;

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
  const minD = Mathf.min(wF, hF);
  const pxAmp = amp * minD * (0.045 as f32);
  const ph = (time as f32) * spd;
  const halfW = wF * (0.5 as f32);
  const halfH = hF * (0.5 as f32);
  const _sc = scale;

  for (let y = 0; y < height; y++) {
    const ny = (((y as f32) + (0.5 as f32)) - halfH) / Mathf.max(1.0, minD * (0.5 as f32));
    for (let x = 0; x < width; x++) {
      const nx = (((x as f32) + (0.5 as f32)) - halfW) / Mathf.max(1.0, minD * (0.5 as f32));
      let ox: f32 = 0.0;
      let oy: f32 = 0.0;

      if (mode === 1) {
        ox = Mathf.sin(ny * freq * (3.0 as f32) - ph) * pxAmp;
        oy = Mathf.cos(nx * freq * (2.2 as f32) + ph * (0.7 as f32)) * pxAmp * (0.45 as f32);
      } else if (mode === 2) {
        oy = Mathf.sin(nx * freq * (1.8 as f32) - ph) * pxAmp * (1.15 as f32);
        ox = Mathf.sin(ny * freq * (1.2 as f32) - ph * (0.8 as f32)) * pxAmp * (0.35 as f32);
      } else if (mode === 3) {
        const a = Mathf.atan2(ny, nx);
        const r = Mathf.sqrt(nx * nx + ny * ny);
        const w = Mathf.sin(r * freq * (3.5 as f32) - ph + a * (3.0 as f32));
        ox = Mathf.cos(a + w) * w * pxAmp;
        oy = Mathf.sin(a + w) * w * pxAmp;
      } else {
        const r = Mathf.sqrt(nx * nx + ny * ny);
        const w = Mathf.sin(r * freq * (4.0 as f32) - ph) * Mathf.exp(-r * (1.1 as f32));
        const invR = (1.0 as f32) / Mathf.max(0.05, r);
        ox = nx * invR * w * pxAmp * (1.35 as f32);
        oy = ny * invR * w * pxAmp * (1.35 as f32);
      }

      const gx = (x as f32) + ox;
      const gy = (y as f32) + oy;
      const cs = (1.0 as f32) + chroma * (0.45 as f32);
      const is = (1.0 as f32) - chroma * (0.45 as f32);

      sampleBilinear(scratch, width, height, (x as f32) + ox * cs, (y as f32) + oy * cs, tmpR);
      sampleBilinear(scratch, width, height, gx, gy, tmpG);
      sampleBilinear(scratch, width, height, (x as f32) + ox * is, (y as f32) + oy * is, tmpB);

      const dst = pxBase + (((y * width + x) as usize) << 4);
      store<f32>(dst, lerpf(load<f32>(dst), load<f32>(tmpR), mix));
      store<f32>(dst + 4, lerpf(load<f32>(dst + 4), load<f32>(tmpG + 4), mix));
      store<f32>(dst + 8, lerpf(load<f32>(dst + 8), load<f32>(tmpB + 8), mix));
      store<f32>(dst + 12, clampf(lerpf(load<f32>(dst + 12), load<f32>(tmpG + 12), mix), 0.0, 1.0));
    }
  }
  return 0;
}
