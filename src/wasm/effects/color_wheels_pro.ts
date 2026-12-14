import { clampf, lerpf, paramF32 } from "../common/ec_abi";

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  _time: f64,
  _scale: f64
): i32 {
  if (nparams < 19 || width <= 0 || height <= 0) return 1;

  const ev: f32 = clampf(paramF32(params, 0), -4.0, 4.0);
  const temp: f32 = clampf(paramF32(params, 1) / (100.0 as f32), -1.0, 1.0);
  const tint: f32 = clampf(paramF32(params, 2) / (100.0 as f32), -1.0, 1.0);

  // Neutral wheel color is (0.5, 0.5, 0.5) -> 0 shift
  const liftR: f32 = (clampf(paramF32(params, 3), 0.0, 1.0) - (0.5 as f32)) * (0.45 as f32);
  const liftG: f32 = (clampf(paramF32(params, 4), 0.0, 1.0) - (0.5 as f32)) * (0.45 as f32);
  const liftB: f32 = (clampf(paramF32(params, 5), 0.0, 1.0) - (0.5 as f32)) * (0.45 as f32);

  const gamR: f32 = Mathf.pow(2.0, ((0.5 as f32) - clampf(paramF32(params, 7), 0.05, 0.95)) * (1.35 as f32));
  const gamG: f32 = Mathf.pow(2.0, ((0.5 as f32) - clampf(paramF32(params, 8), 0.05, 0.95)) * (1.35 as f32));
  const gamB: f32 = Mathf.pow(2.0, ((0.5 as f32) - clampf(paramF32(params, 9), 0.05, 0.95)) * (1.35 as f32));

  const gainR: f32 = (1.0 as f32) + (clampf(paramF32(params, 11), 0.0, 1.0) - (0.5 as f32)) * (1.2 as f32);
  const gainG: f32 = (1.0 as f32) + (clampf(paramF32(params, 12), 0.0, 1.0) - (0.5 as f32)) * (1.2 as f32);
  const gainB: f32 = (1.0 as f32) + (clampf(paramF32(params, 13), 0.0, 1.0) - (0.5 as f32)) * (1.2 as f32);

  // Film lab printer light points: ~0.025 EV per printer point
  const prR: f32 = Mathf.pow(2.0, clampf(paramF32(params, 15), -12.0, 12.0) * (0.045 as f32));
  const prG: f32 = Mathf.pow(2.0, clampf(paramF32(params, 16), -12.0, 12.0) * (0.045 as f32));
  const prB: f32 = Mathf.pow(2.0, clampf(paramF32(params, 17), -12.0, 12.0) * (0.045 as f32));
  const mix: f32 = clampf(paramF32(params, 18) / (100.0 as f32), 0.0, 1.0);
  if (mix <= 0.001) return 0;

  const evGain: f32 = Mathf.pow(2.0, ev);
  const wbR: f32 = (1.0 as f32) + temp * (0.22 as f32) - tint * (0.10 as f32);
  const wbG: f32 = (1.0 as f32) + tint * (0.20 as f32);
  const wbB: f32 = (1.0 as f32) - temp * (0.22 as f32) - tint * (0.10 as f32);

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

    // 1. Exposure + White balance + Lab Printer Lights
    let r: f32 = clampf(oR * evGain * wbR * prR, 0.0, 8.0);
    let g: f32 = clampf(oG * evGain * wbG * prG, 0.0, 8.0);
    let b: f32 = clampf(oB * evGain * wbB * prB, 0.0, 8.0);

    // 2. ASC-CDL Slope (Gain) + Offset (Lift) + Power (Gamma)
    r = clampf(r * gainR + liftR * ((1.0 as f32) - clampf(r, 0.0, 1.0)), 0.0, 4.0);
    g = clampf(g * gainG + liftG * ((1.0 as f32) - clampf(g, 0.0, 1.0)), 0.0, 4.0);
    b = clampf(b * gainB + liftB * ((1.0 as f32) - clampf(b, 0.0, 1.0)), 0.0, 4.0);

    r = r > 0.0 ? Mathf.pow(r, gamR) : 0.0;
    g = g > 0.0 ? Mathf.pow(g, gamG) : 0.0;
    b = b > 0.0 ? Mathf.pow(b, gamB) : 0.0;

    store<f32>(src, Mathf.max(0.0, lerpf(oR, r, mix)) * a);
    store<f32>(src + 4, Mathf.max(0.0, lerpf(oG, g, mix)) * a);
    store<f32>(src + 8, Mathf.max(0.0, lerpf(oB, b, mix)) * a);
  }
  return 0;
}
