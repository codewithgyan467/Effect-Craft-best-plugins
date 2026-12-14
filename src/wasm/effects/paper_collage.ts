import { clampf, hash21, lerpf, luma, paramF32, smoothstep } from "../common/ec_abi";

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

  const grain = clampf(paramF32(params, 0) / 100.0, 0.0, 1.0);
  const levels = Mathf.max(3.0, Mathf.round(paramF32(params, 1)));
  const warmth = clampf(paramF32(params, 2) / 100.0, 0.0, 1.0);
  const vigAmt = clampf(paramF32(params, 3) / 100.0, 0.0, 1.0);
  const fps = Mathf.max(0.0, paramF32(params, 4));
  const mix = clampf(paramF32(params, 5) / 100.0, 0.0, 1.0);

  if (mix <= 0.0005) return 0;

  const sc = Mathf.max(0.25, scale as f32);
  const pxBase = pixels as usize;
  const invW: f32 = (1.0 as f32) / (width as f32);
  const invH: f32 = (1.0 as f32) / (height as f32);
  const tick: f32 = fps > 0.01 ? Mathf.floor((time as f32) * fps) : 1.0;

  for (let y = 0; y < height; y++) {
    const fy = (y as f32) / sc;
    const ny: f32 = ((y as f32) + (0.5 as f32)) * invH * (2.0 as f32) - (1.0 as f32);
    for (let x = 0; x < width; x++) {
      const fx = (x as f32) / sc;
      const ptr = pxBase + (((y * width + x) as usize) << 4);
      const a = load<f32>(ptr + 12);
      if (a <= 1e-5) continue;

      const or = load<f32>(ptr) / a;
      const og = load<f32>(ptr + 4) / a;
      const ob = load<f32>(ptr + 8) / a;

      // Subtle print ink quantization (blended softly so gradients stay organic)
      let r: f32 = or;
      let g: f32 = og;
      let b: f32 = ob;
      if (levels < 48.0) {
        const qr = Mathf.floor(clampf(or, 0.0, 1.0) * levels) / levels;
        const qg = Mathf.floor(clampf(og, 0.0, 1.0) * levels) / levels;
        const qb = Mathf.floor(clampf(ob, 0.0, 1.0) * levels) / levels;
        r = lerpf(or, qr, 0.48);
        g = lerpf(og, qg, 0.48);
        b = lerpf(ob, qb, 0.48);
      }

      // Warm newsprint cream highlights + slightly desaturated ink
      if (warmth > 0.001) {
        const y0 = luma(r, g, b);
        r = lerpf(r, y0 * (1.04 as f32) + (0.04 as f32), warmth * (0.45 as f32));
        g = lerpf(g, y0 * (0.98 as f32) + (0.02 as f32), warmth * (0.45 as f32));
        b = lerpf(b, y0 * (0.82 as f32), warmth * (0.45 as f32));
      }

      // Multi-scale paper fiber texture (coarse + fine)
      if (grain > 0.001) {
        const cx = Mathf.floor(fx * (0.35 as f32));
        const cy = Mathf.floor(fy * (0.35 as f32));
        const coarse = hash21(cx, cy, tick) - (0.5 as f32);
        const fine = hash21(Mathf.floor(fx), Mathf.floor(fy), tick + 13.0) - (0.5 as f32);
        const streak = Mathf.sin(fy * (0.9 as f32) + coarse * (3.0 as f32)) * (0.03 as f32);
        const tex = (coarse * (0.14 as f32) + fine * (0.08 as f32) + streak) * grain;
        r += tex;
        g += tex * (0.96 as f32);
        b += tex * (0.88 as f32);
      }

      // Burned paper edge vignette
      if (vigAmt > 0.001) {
        const nx: f32 = ((x as f32) + (0.5 as f32)) * invW * (2.0 as f32) - (1.0 as f32);
        const d2: f32 = nx * nx * (0.8 as f32) + ny * ny;
        const burn: f32 = (1.0 as f32) - smoothstep(0.45, 1.55, d2) * vigAmt * (0.68 as f32);
        r *= burn;
        g *= burn * lerpf(1.0, 0.94, vigAmt);
        b *= burn * lerpf(1.0, 0.84, vigAmt);
      }

      store<f32>(ptr, Mathf.max(0.0, lerpf(or, r, mix)) * a);
      store<f32>(ptr + 4, Mathf.max(0.0, lerpf(og, g, mix)) * a);
      store<f32>(ptr + 8, Mathf.max(0.0, lerpf(ob, b, mix)) * a);
    }
  }
  return 0;
}
