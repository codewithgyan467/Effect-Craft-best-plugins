import { clampf, lerpf, luma, paramF32, smoothstep } from "../common/ec_abi";

@inline
function filmicCurve(x: f32, shoulder: f32): f32 {
  if (x <= 0.0) return 0.0;
  // Soft organic Reinhard-filmic curve tending smoothly toward `shoulder`
  const a: f32 = x * ((1.0 as f32) + x * (0.22 as f32));
  const b: f32 = x + shoulder * (0.65 as f32);
  return clampf((a / Mathf.max(1e-5, b)) * shoulder * (0.98 as f32), 0.0, shoulder);
}

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  _time: f64,
  _scale: f64
): i32 {
  if (nparams < 7 || width <= 0 || height <= 0) return 1;

  const rolloff: f32 = clampf(paramF32(params, 0) / (100.0 as f32), 0.0, 1.0);
  const density: f32 = clampf(paramF32(params, 1) / (100.0 as f32), 0.0, 1.0);
  const blackPt: f32 = clampf(paramF32(params, 2) / (100.0 as f32), -0.25, 0.30);
  const whiteCeil: f32 = clampf(paramF32(params, 3) / (100.0 as f32), 0.55, 1.25);
  const midPop: f32 = clampf(paramF32(params, 4) / (100.0 as f32), -0.6, 1.2);
  const skinLock: f32 = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.0);
  const mix: f32 = clampf(paramF32(params, 6) / (100.0 as f32), 0.0, 1.0);

  if (mix <= 0.001) return 0;

  const count = width * height;
  const pxBase = pixels as usize;

  for (let i = 0; i < count; i++) {
    const src = pxBase + ((i as usize) << 4);
    const a = load<f32>(src + 12);
    if (a <= 1e-4) continue;
    const invA: f32 = (1.0 as f32) / a;
    const oR: f32 = load<f32>(src) * invA;
    const oG: f32 = load<f32>(src + 4) * invA;
    const oB: f32 = load<f32>(src + 8) * invA;

    // 1. Subtle AgX-inspired inset compression matrix to prevent digital neon clipping
    const agxR: f32 = oR * (0.856 as f32) + oG * (0.114 as f32) + oB * (0.030 as f32);
    const agxG: f32 = oR * (0.045 as f32) + oG * (0.892 as f32) + oB * (0.063 as f32);
    const agxB: f32 = oR * (0.025 as f32) + oG * (0.085 as f32) + oB * (0.890 as f32);

    let r: f32 = lerpf(oR, agxR, rolloff * (0.75 as f32));
    let g: f32 = lerpf(oG, agxG, rolloff * (0.75 as f32));
    let b: f32 = lerpf(oB, agxB, rolloff * (0.75 as f32));

    // 2. Smooth highlight shoulder + natural highlight desaturation
    const fr: f32 = filmicCurve(r, whiteCeil);
    const fg: f32 = filmicCurve(g, whiteCeil);
    const fb: f32 = filmicCurve(b, whiteCeil);
    r = lerpf(r, fr, rolloff);
    g = lerpf(g, fg, rolloff);
    b = lerpf(b, fb, rolloff);

    const yPost: f32 = luma(r, g, b);
    const hlDesat: f32 = smoothstep(0.62, 1.0, yPost) * rolloff * (0.45 as f32);
    r = lerpf(r, yPost, hlDesat);
    g = lerpf(g, yPost, hlDesat);
    b = lerpf(b, yPost, hlDesat);

    // 3. Subtractive color density (deepens luminance cleanly proportional to chroma)
    const sat: f32 = Mathf.max(r, Mathf.max(g, b)) - Mathf.min(r, Mathf.min(g, b));
    const skinMask: f32 = smoothstep(0.02, 0.16, oR - oG) * smoothstep(0.03, 0.22, oG - oB);
    const effDens: f32 = density * ((1.0 as f32) - skinMask * skinLock * (0.70 as f32));
    const densDark: f32 = (1.0 as f32) - effDens * sat * (0.34 as f32);
    r = lerpf(yPost, r, (1.0 as f32) + effDens * (0.35 as f32)) * densDark;
    g = lerpf(yPost, g, (1.0 as f32) + effDens * (0.33 as f32)) * densDark;
    b = lerpf(yPost, b, (1.0 as f32) + effDens * (0.31 as f32)) * densDark;

    // 4. Black point toe + Midtone S-pop
    const span: f32 = Mathf.max(0.25, whiteCeil - blackPt);
    r = clampf((r - blackPt) / span * whiteCeil, 0.0, 2.0);
    g = clampf((g - blackPt) / span * whiteCeil, 0.0, 2.0);
    b = clampf((b - blackPt) / span * whiteCeil, 0.0, 2.0);

    if (Mathf.abs(midPop) > 0.005) {
      const yNow: f32 = luma(r, g, b);
      const midW: f32 = yNow * ((1.0 as f32) - clampf(yNow, 0.0, 1.0)) * (4.0 as f32);
      const scaleMid: f32 = (1.0 as f32) + midPop * ((yNow - (0.45 as f32)) * midW * (0.65 as f32));
      r = Mathf.max(0.0, r * scaleMid);
      g = Mathf.max(0.0, g * scaleMid);
      b = Mathf.max(0.0, b * scaleMid);
    }

    store<f32>(src, Mathf.max(0.0, lerpf(oR, r, mix)) * a);
    store<f32>(src + 4, Mathf.max(0.0, lerpf(oG, g, mix)) * a);
    store<f32>(src + 8, Mathf.max(0.0, lerpf(oB, b, mix)) * a);
  }
  return 0;
}
