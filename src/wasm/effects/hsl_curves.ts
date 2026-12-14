import { clampf, lerpf, paramF32, smoothstep } from "../common/ec_abi";

@inline
function hueAngleDist(a: f32, b: f32): f32 {
  let d: f32 = Mathf.abs(a - b);
  if (d > (180.0 as f32)) d = (360.0 as f32) - d;
  return d;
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

  const vecIdx = Mathf.round(paramF32(params, 0)) as i32;
  const hueShift: f32 = clampf(paramF32(params, 1), -90.0, 90.0);
  const satAdj: f32 = clampf(paramF32(params, 2) / (100.0 as f32), -1.0, 1.0);
  const lumaAdj: f32 = clampf(paramF32(params, 3) / (100.0 as f32), -0.6, 0.6);
  const falloffDeg: f32 = (20.0 as f32) + clampf(paramF32(params, 4) / (100.0 as f32), 0.1, 1.0) * (65.0 as f32);
  const skinProtect = (Mathf.round(paramF32(params, 5)) as i32) === 0;
  const mix: f32 = clampf(paramF32(params, 6) / (100.0 as f32), 0.0, 1.0);

  if (mix <= 0.001) return 0;

  let centerHue: f32 = 185.0;
  if (vecIdx === 0) centerHue = 12.0;
  else if (vecIdx === 1) centerHue = 52.0;
  else if (vecIdx === 2) centerHue = 125.0;
  else if (vecIdx === 3) centerHue = 185.0;
  else if (vecIdx === 4) centerHue = 228.0;
  else centerHue = 305.0;

  const count = width * height;
  const pxBase = pixels as usize;

  for (let i = 0; i < count; i++) {
    const src = pxBase + ((i as usize) << 4);
    const a = load<f32>(src + 12);
    if (a <= 1e-4) continue;
    const invA: f32 = (1.0 as f32) / a;
    const oR: f32 = clampf(load<f32>(src) * invA, 0.0, 4.0);
    const oG: f32 = clampf(load<f32>(src + 4) * invA, 0.0, 4.0);
    const oB: f32 = clampf(load<f32>(src + 8) * invA, 0.0, 4.0);

    const cMax: f32 = Mathf.max(oR, Mathf.max(oG, oB));
    const cMin: f32 = Mathf.min(oR, Mathf.min(oG, oB));
    const delta: f32 = cMax - cMin;
    if (delta <= 1e-4) continue;

    // RGB -> HSL
    const l: f32 = (cMax + cMin) * (0.5 as f32);
    const s: f32 = l > (0.5 as f32)
      ? delta / Mathf.max(1e-5, (2.0 as f32) - cMax - cMin)
      : delta / Mathf.max(1e-5, cMax + cMin);

    let hDeg: f32 = 0.0;
    if (cMax === oR) {
      hDeg = (60.0 as f32) * (((oG - oB) / delta) + (oG < oB ? (6.0 as f32) : (0.0 as f32)));
    } else if (cMax === oG) {
      hDeg = (60.0 as f32) * (((oB - oR) / delta) + (2.0 as f32));
    } else {
      hDeg = (60.0 as f32) * (((oR - oG) / delta) + (4.0 as f32));
    }

    const d = hueAngleDist(hDeg, centerHue);
    if (d >= falloffDeg) continue;

    let w: f32 = (0.5 as f32) + (0.5 as f32) * Mathf.cos((d / falloffDeg) * (3.14159265 as f32));
    w *= smoothstep(0.04, 0.20, s);
    if (skinProtect && vecIdx !== 0) {
      const sd = hueAngleDist(hDeg, 24.0);
      if (sd < (24.0 as f32)) {
        w *= smoothstep(4.0, 24.0, sd);
      }
    }
    w *= mix;
    if (w <= 0.001) continue;

    let nH: f32 = hDeg + hueShift * w;
    while (nH < 0.0) nH += (360.0 as f32);
    while (nH >= 360.0) nH -= (360.0 as f32);

    const nS: f32 = clampf(s * ((1.0 as f32) + satAdj * w), 0.0, 1.0);
    const nL: f32 = clampf(l + lumaAdj * w * ((1.0 as f32) - Mathf.abs(l - (0.5 as f32))), 0.0, 1.5);

    // HSL -> RGB
    const c: f32 = ((1.0 as f32) - Mathf.abs((2.0 as f32) * clampf(nL, 0.0, 1.0) - (1.0 as f32))) * nS;
    const hPrime: f32 = nH / (60.0 as f32);
    const xVal: f32 = c * ((1.0 as f32) - Mathf.abs((hPrime % (2.0 as f32)) - (1.0 as f32)));
    const m: f32 = nL - c * (0.5 as f32);
    let r1: f32 = 0.0, g1: f32 = 0.0, b1: f32 = 0.0;
    if (hPrime < 1.0) { r1 = c; g1 = xVal; }
    else if (hPrime < 2.0) { r1 = xVal; g1 = c; }
    else if (hPrime < 3.0) { g1 = c; b1 = xVal; }
    else if (hPrime < 4.0) { g1 = xVal; b1 = c; }
    else if (hPrime < 5.0) { r1 = xVal; b1 = c; }
    else { r1 = c; b1 = xVal; }

    store<f32>(src, Mathf.max(0.0, lerpf(oR, r1 + m, w)) * a);
    store<f32>(src + 4, Mathf.max(0.0, lerpf(oG, g1 + m, w)) * a);
    store<f32>(src + 8, Mathf.max(0.0, lerpf(oB, b1 + m, w)) * a);
  }
  return 0;
}
