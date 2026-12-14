import { clampf, clampCoord, paramF32 } from "../common/ec_abi";

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  _time: f64,
  _scale: f64
): i32 {
  if (nparams < 9 || width <= 0 || height <= 0) return 1;

  const centerPct = paramF32(params, 0) / (100.0 as f32);
  const angleRad = paramF32(params, 1) * (3.1415927 as f32) / (180.0 as f32);
  const beamW = clampf(paramF32(params, 2) / (100.0 as f32), 0.03, 1.2);
  const intensity = clampf(paramF32(params, 3) / (100.0 as f32), 0.0, 3.0);
  const swR = clampf(paramF32(params, 4), 0.0, 1.0);
  const swG = clampf(paramF32(params, 5), 0.0, 1.0);
  const swB = clampf(paramF32(params, 6), 0.0, 1.0);
  const edgeBoost = clampf(paramF32(params, 8) / (100.0 as f32), 0.0, 1.5);

  if (intensity <= 0.001) return 0;

  const pxBase = pixels as usize;
  const invW: f32 = (1.0 as f32) / Mathf.max(1.0, width as f32);
  const invH: f32 = (1.0 as f32) / Mathf.max(1.0, height as f32);
  const cs = Mathf.cos(angleRad);
  const sn = Mathf.sin(angleRad);
  const invSigmaSq: f32 = (1.0 as f32) / Mathf.max(0.0004, beamW * beamW * (0.28 as f32));

  for (let y = 0; y < height; y++) {
    const ny = (y as f32) * invH - (0.5 as f32);
    const yL = clampCoord(y - 1, height);
    const yR = clampCoord(y + 1, height);
    for (let x = 0; x < width; x++) {
      const ptr = pxBase + (((y * width + x) as usize) << 4);
      const a = load<f32>(ptr + 12);
      if (a <= 0.001) continue;

      const nx = (x as f32) * invW - (0.5 as f32);
      const proj = nx * cs + ny * sn + (0.5 as f32);
      const d = proj - centerPct;
      const beam = Mathf.exp(-(d * d) * invSigmaSq);
      if (beam <= 0.002) continue;

      let rim: f32 = 1.0;
      if (edgeBoost > 0.01) {
        const aL = load<f32>(pxBase + (((y * width + clampCoord(x - 1, width)) as usize) << 4) + 12);
        const aR = load<f32>(pxBase + (((y * width + clampCoord(x + 1, width)) as usize) << 4) + 12);
        const aU = load<f32>(pxBase + (((yL * width + x) as usize) << 4) + 12);
        const aD = load<f32>(pxBase + (((yR * width + x) as usize) << 4) + 12);
        const edgeGrad = Mathf.abs(aL - aR) + Mathf.abs(aU - aD);
        rim = (1.0 as f32) + edgeGrad * edgeBoost * (1.8 as f32);
      }

      const addGlow = beam * intensity * rim * a;
      const core = beam * beam * intensity * (0.45 as f32) * a;
      const r = load<f32>(ptr);
      const g = load<f32>(ptr + 4);
      const b = load<f32>(ptr + 8);

      store<f32>(ptr, clampf(r + (swR * addGlow + core) * ((1.0 as f32) - r * (0.28 as f32)), 0.0, 1.0));
      store<f32>(ptr + 4, clampf(g + (swG * addGlow + core) * ((1.0 as f32) - g * (0.28 as f32)), 0.0, 1.0));
      store<f32>(ptr + 8, clampf(b + (swB * addGlow + core) * ((1.0 as f32) - b * (0.28 as f32)), 0.0, 1.0));
    }
  }
  return 0;
}
