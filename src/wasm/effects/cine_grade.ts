import { clampf, lerpf, luma, paramF32, smoothstep } from "../common/ec_abi";

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  _time: f64,
  _scale: f64
): i32 {
  if (nparams < 13 || width <= 0 || height <= 0) return 1;

  const preset = Mathf.round(paramF32(params, 0)) as i32;
  let bleach = clampf(paramF32(params, 1) / 100.0, 0.0, 1.0);
  let contrast = clampf(paramF32(params, 2) / 100.0, -0.5, 1.0);
  let sr = paramF32(params, 3);
  let sg = paramF32(params, 4);
  let sb = paramF32(params, 5);
  let hr = paramF32(params, 7);
  let hg = paramF32(params, 8);
  let hb = paramF32(params, 9);
  let vigAmt = clampf(paramF32(params, 11) / 100.0, 0.0, 1.0);
  const mix = clampf(paramF32(params, 12) / 100.0, 0.0, 1.0);

  if (mix <= 0.0001) return 0;

  let toneAmt: f32 = 0.56;
  let sat: f32 = 1.0;

  if (preset == 1) {
    // Kodak 2383 Warm
    sr = 0.04; sg = 0.16; sb = 0.28;
    hr = 1.0; hg = 0.84; hb = 0.54;
    toneAmt = 0.62;
  } else if (preset == 2) {
    // Teal & Orange Blockbuster
    sr = 0.0; sg = 0.42; sb = 0.52;
    hr = 1.0; hg = 0.58; hb = 0.16;
    toneAmt = 0.72;
    sat = 1.15;
  } else if (preset == 3) {
    // Moody Noir
    sr = 0.06; sg = 0.08; sb = 0.11;
    hr = 0.90; hg = 0.92; hb = 0.96;
    sat = 0.12;
    bleach = Mathf.max(bleach, 0.58);
    contrast = Mathf.max(contrast, 0.42);
  } else if (preset == 4) {
    // Pastel Indie
    sr = 0.24; sg = 0.16; sb = 0.36;
    hr = 1.0; hg = 0.90; hb = 0.80;
    toneAmt = 0.48;
    sat = 0.85;
  } else if (preset == 5) {
    // Cyber Neon
    sr = 0.14; sg = 0.02; sb = 0.42;
    hr = 0.08; hg = 0.95; hb = 1.0;
    toneAmt = 0.74;
    sat = 1.28;
  }

  const pxBase = pixels as usize;
  const invW: f32 = 1.0 / (width as f32);
  const invH: f32 = 1.0 / (height as f32);
  const cFactor: f32 = 1.0 + contrast * 1.4;

  for (let y = 0; y < height; y++) {
    const ny = ((y as f32) + 0.5) * invH * 2.0 - 1.0;
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const ptr = pxBase + ((idx as usize) << 4);
      const a = load<f32>(ptr + 12);
      if (a <= 1e-5) continue;

      const or = load<f32>(ptr) / a;
      const og = load<f32>(ptr + 4) / a;
      const ob = load<f32>(ptr + 8) / a;

      let r = or;
      let g = og;
      let b = ob;

      // Saturation adjustment
      const lum0 = luma(r, g, b);
      r = lerpf(lum0, r, sat);
      g = lerpf(lum0, g, sat);
      b = lerpf(lum0, b, sat);

      // Bleach bypass (overlay luma with original)
      if (bleach > 0.001) {
        const l: f32 = clampf(lum0, 0.0, 1.0);
        const br: f32 = l < 0.5 ? 2.0 * r * l : (1.0 as f32) - 2.0 * ((1.0 as f32) - clampf(r, 0.0, 1.0)) * ((1.0 as f32) - l);
        const bg: f32 = l < 0.5 ? 2.0 * g * l : (1.0 as f32) - 2.0 * ((1.0 as f32) - clampf(g, 0.0, 1.0)) * ((1.0 as f32) - l);
        const bb: f32 = l < 0.5 ? 2.0 * b * l : (1.0 as f32) - 2.0 * ((1.0 as f32) - clampf(b, 0.0, 1.0)) * ((1.0 as f32) - l);
        r = lerpf(r, br, bleach);
        g = lerpf(g, bg, bleach);
        b = lerpf(b, bb, bleach);
      }

      // Film S-curve contrast around middle grey
      r = clampf((r - 0.5) * cFactor + 0.5, 0.0, 2.0);
      g = clampf((g - 0.5) * cFactor + 0.5, 0.0, 2.0);
      b = clampf((b - 0.5) * cFactor + 0.5, 0.0, 2.0);

      // Split tone shadow / highlight tinting
      const lum: f32 = clampf(luma(r, g, b), 0.0, 1.0);
      const shW: f32 = ((1.0 as f32) - smoothstep(0.05, 0.55, lum)) * toneAmt;
      const hiW: f32 = smoothstep(0.45, 0.95, lum) * toneAmt;
      r = r * ((1.0 as f32) - shW * 0.5) + sr * shW + (hr - 0.5) * hiW * 0.42;
      g = g * ((1.0 as f32) - shW * 0.5) + sg * shW + (hg - 0.5) * hiW * 0.42;
      b = b * ((1.0 as f32) - shW * 0.5) + sb * shW + (hb - 0.5) * hiW * 0.42;

      // Vignette
      if (vigAmt > 0.001) {
        const nx: f32 = ((x as f32) + 0.5) * invW * 2.0 - 1.0;
        const d2: f32 = nx * nx * 0.72 + ny * ny;
        const vig: f32 = (1.0 as f32) - smoothstep(0.35, 1.65, d2) * vigAmt * 0.85;
        r *= vig;
        g *= vig;
        b *= vig;
      }

      const fr = Mathf.max(0.0, lerpf(or, r, mix)) * a;
      const fg = Mathf.max(0.0, lerpf(og, g, mix)) * a;
      const fb = Mathf.max(0.0, lerpf(ob, b, mix)) * a;

      store<f32>(ptr, fr);
      store<f32>(ptr + 4, fg);
      store<f32>(ptr + 8, fb);
    }
  }
  return 0;
}
