import {
  allocScratch,
  clampf,
  expBlurRGB,
  luma,
  paramF32,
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
  if (nparams < 8 || width <= 0 || height <= 0) return 1;

  const leakAmt = clampf(paramF32(params, 0) / 100.0, 0.0, 1.5);
  const bloomAmt = clampf(paramF32(params, 1) / 100.0, 0.0, 1.5);
  const lr = paramF32(params, 2);
  const lg = paramF32(params, 3);
  const lb = paramF32(params, 4);
  const speed = Mathf.max(0.0, paramF32(params, 6));
  const rad = (paramF32(params, 7) * (3.1415927 as f32)) / (180.0 as f32);

  const count = width * height;
  const pxBase = pixels as usize;
  const scratch = allocScratch((count as usize) * 12);

  // Soft wide highlight bloom
  for (let i = 0; i < count; i++) {
    const src = pxBase + ((i as usize) << 4);
    const dst = scratch + (i as usize) * 12;
    const a = load<f32>(src + 12);
    if (a <= 1e-5 || bloomAmt <= 0.001) {
      store<f32>(dst, 0.0);
      store<f32>(dst + 4, 0.0);
      store<f32>(dst + 8, 0.0);
      continue;
    }
    const r = load<f32>(src) / a;
    const g = load<f32>(src + 4) / a;
    const b = load<f32>(src + 8) / a;
    const y = luma(r, g, b);
    const w = smoothstep(0.50, 0.95, y) * a;
    store<f32>(dst, r * w);
    store<f32>(dst + 4, g * w);
    store<f32>(dst + 8, b * w);
  }

  if (bloomAmt > 0.001) {
    const radPx = Mathf.max(2.0, (24.0 as f32) * (scale as f32));
    expBlurRGB(scratch, width, height, radPx, radPx);
  }

  const invW: f32 = (1.0 as f32) / (width as f32);
  const invH: f32 = (1.0 as f32) / (height as f32);
  const t = (time as f32) * speed;
  const dirX = Mathf.cos(rad);
  const dirY = Mathf.sin(rad);
  const pulse: f32 = (0.72 as f32) + (0.28 as f32) * Mathf.sin(t * (2.1 as f32));

  for (let y = 0; y < height; y++) {
    const ny: f32 = ((y as f32) + (0.5 as f32)) * invH * (2.0 as f32) - (1.0 as f32);
    for (let x = 0; x < width; x++) {
      const nx: f32 = ((x as f32) + (0.5 as f32)) * invW * (2.0 as f32) - (1.0 as f32);
      const idx = y * width + x;
      const ptr = pxBase + ((idx as usize) << 4);
      const bl = scratch + (idx as usize) * 12;

      const oa = load<f32>(ptr + 12);
      if (oa <= 1e-5) continue;

      const or = load<f32>(ptr);
      const og = load<f32>(ptr + 4);
      const ob = load<f32>(ptr + 8);

      // Directional organic corner flare wash
      const proj: f32 = nx * dirX + ny * dirY + (0.25 as f32) * Mathf.sin(ny * (2.4 as f32) + t);
      const flareMask: f32 = smoothstep(0.05, 1.25, proj) * leakAmt * pulse * oa;

      const br = load<f32>(bl) * bloomAmt;
      const bg = load<f32>(bl + 4) * bloomAmt;
      const bb = load<f32>(bl + 8) * bloomAmt;

      const fr = lr * flareMask * (0.72 as f32);
      const fg = lg * flareMask * (0.72 as f32);
      const fb = lb * flareMask * (0.72 as f32);

      // Screen-like blend
      const outR = or + br + fr * ((1.0 as f32) - clampf(or, 0.0, 0.9) * (0.5 as f32));
      const outG = og + bg + fg * ((1.0 as f32) - clampf(og, 0.0, 0.9) * (0.5 as f32));
      const outB = ob + bb + fb * ((1.0 as f32) - clampf(ob, 0.0, 0.9) * (0.5 as f32));

      store<f32>(ptr, Mathf.max(0.0, outR));
      store<f32>(ptr + 4, Mathf.max(0.0, outG));
      store<f32>(ptr + 8, Mathf.max(0.0, outB));
    }
  }
  return 0;
}
