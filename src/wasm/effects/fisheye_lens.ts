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
  if (nparams < 5 || width <= 0 || height <= 0) return 1;

  const dist: f32 = paramF32(params, 0) / (100.0 as f32);
  const zoom: f32 = Mathf.max(0.4, paramF32(params, 1) / (100.0 as f32));
  const chroma: f32 = (paramF32(params, 2) / (100.0 as f32)) * (0.14 as f32);
  const vig: f32 = clampf(paramF32(params, 3) / (100.0 as f32), 0.0, 1.0);
  const mix: f32 = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 1.0);
  if (mix <= 0.0005) return 0;

  const count = width * height;
  const byteLen = (count as usize) << 4;
  const pxBase = pixels as usize;
  const scratch = allocScratch(byteLen + 48);
  memory.copy(scratch, pxBase, byteLen);
  const tmpR = scratch + byteLen;
  const tmpG = tmpR + 16;
  const tmpB = tmpR + 32;

  const wF: f32 = width as f32;
  const hF: f32 = height as f32;
  const halfW: f32 = wF * (0.5 as f32);
  const halfH: f32 = hF * (0.5 as f32);
  const aspect: f32 = wF / Mathf.max(1.0, hF);
  const invZoom: f32 = (1.0 as f32) / zoom;
  const _sc = scale;

  for (let y = 0; y < height; y++) {
    const ny: f32 = (((y as f32) + (0.5 as f32)) - halfH) / halfH;
    for (let x = 0; x < width; x++) {
      const nx: f32 = ((((x as f32) + (0.5 as f32)) - halfW) / halfW) * aspect;
      const r2: f32 = nx * nx + ny * ny;
      const r: f32 = Mathf.sqrt(r2);

      const k: f32 = (1.0 as f32) - dist * r2 * (0.38 as f32);
      const factor: f32 = Mathf.max(0.08, k) * invZoom;

      const gx: f32 = (nx * factor) / aspect;
      const gy: f32 = ny * factor;

      const rx: f32 = gx * ((1.0 as f32) + chroma * r);
      const ry: f32 = gy * ((1.0 as f32) + chroma * r);
      const bx: f32 = gx * ((1.0 as f32) - chroma * r);
      const by: f32 = gy * ((1.0 as f32) - chroma * r);

      sampleBilinear(scratch, width, height, rx * halfW + halfW - (0.5 as f32), ry * halfH + halfH - (0.5 as f32), tmpR);
      sampleBilinear(scratch, width, height, gx * halfW + halfW - (0.5 as f32), gy * halfH + halfH - (0.5 as f32), tmpG);
      sampleBilinear(scratch, width, height, bx * halfW + halfW - (0.5 as f32), by * halfH + halfH - (0.5 as f32), tmpB);

      let outR: f32 = load<f32>(tmpR);
      let outG: f32 = load<f32>(tmpG + 4);
      let outB: f32 = load<f32>(tmpB + 8);
      const outA: f32 = load<f32>(tmpG + 12);

      if (vig > 0.001) {
        const dark: f32 = (1.0 as f32) - smoothstep(0.65, 1.65, r) * vig * (0.85 as f32);
        outR *= dark;
        outG *= dark;
        outB *= dark;
      }

      const idx = y * width + x;
      const dst = pxBase + ((idx as usize) << 4);
      store<f32>(dst, lerpf(load<f32>(dst), outR, mix));
      store<f32>(dst + 4, lerpf(load<f32>(dst + 4), outG, mix));
      store<f32>(dst + 8, lerpf(load<f32>(dst + 8), outB, mix));
      store<f32>(dst + 12, clampf(lerpf(load<f32>(dst + 12), outA, mix), 0.0, 1.0));
    }
  }
  return 0;
}
