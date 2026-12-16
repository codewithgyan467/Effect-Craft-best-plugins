import { clampf, hash21, lerpf, paramF32, smoothstep } from "../common/ec_abi";

@inline
function hexEdgeDistance(px: f32, py: f32): f32 {
  // Axial hexagonal lattice distance to cell edge [0 = edge, 0.5 = center]
  const s3: f32 = 1.7320508;
  const rx: f32 = px;
  const ry: f32 = py;
  const ax1 = Mathf.floor(rx + 0.5);
  const ay1 = Mathf.floor(ry / s3 + 0.5) * s3;
  const ax2 = Mathf.floor(rx) + 0.5;
  const ay2 = (Mathf.floor(ry / s3) + 0.5) * s3;

  const dx1 = rx - ax1, dy1 = ry - ay1;
  const dx2 = rx - ax2, dy2 = ry - ay2;
  const useFirst = (dx1 * dx1 + dy1 * dy1) < (dx2 * dx2 + dy2 * dy2);
  const lx = useFirst ? Mathf.abs(dx1) : Mathf.abs(dx2);
  const ly = useFirst ? Mathf.abs(dy1) : Mathf.abs(dy2);
  const hexMetric = Mathf.max(lx, lx * (0.5 as f32) + ly * (s3 * 0.5 as f32));
  return clampf(0.5 - hexMetric, 0.0, 0.5);
}

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  time: f64,
  scale: f64
): i32 {
  if (nparams < 11 || width <= 0 || height <= 0) return 1;

  const opacity = clampf(paramF32(params, 0) / (100.0 as f32), 0.0, 1.0);
  const impactProg = clampf(paramF32(params, 1) / (100.0 as f32), 0.0, 1.0);
  const ixPct = clampf(paramF32(params, 2) / (100.0 as f32), 0.0, 1.0);
  const iyPct = clampf(paramF32(params, 3) / (100.0 as f32), 0.0, 1.0);
  const hexScale = clampf(paramF32(params, 4) / (100.0 as f32), 0.2, 3.0);
  const fresnelAmt = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.5);
  const cR = clampf(paramF32(params, 6), 0.0, 1.0);
  const cG = clampf(paramF32(params, 7), 0.0, 1.0);
  const cB = clampf(paramF32(params, 8), 0.0, 1.0);
  const onlyAlpha = (Mathf.round(paramF32(params, 10)) as i32) === 1;

  const count = width * height;
  const pxBase = pixels as usize;
  if (opacity <= 0.005) {
    if (onlyAlpha) memory.fill(pxBase, 0, (count as usize) << 4);
    return 0;
  }

  const wF = width as f32;
  const hF = height as f32;
  const minD = Mathf.max(1.0, Mathf.min(wF, hF));
  const ix = ixPct * wF;
  const iy = iyPct * hF;
  const sc = clampf(scale as f32, 0.25, 4.0);
  const gridStep = Mathf.max(8.0, minD * (0.065 as f32) * hexScale * sc);
  const rippleR = impactProg * minD * (0.85 as f32);
  const rippleW = Mathf.max(12.0, minD * (0.085 as f32));
  const rippleEnv = (1.0 as f32) - smoothstep(0.65, 0.99, impactProg);
  const tF = time as f32;

  for (let y = 0; y < height; y++) {
    const ny = ((y as f32) + 0.5) / hF - 0.5;
    for (let x = 0; x < width; x++) {
      const nx = ((x as f32) + 0.5) / wF - 0.5;
      const dp = pxBase + (((y * width + x) as usize) << 4);

      const or = load<f32>(dp);
      const og = load<f32>(dp + 4);
      const ob = load<f32>(dp + 8);
      const oa = load<f32>(dp + 12);

      // Dome radial Fresnel curve (stronger near shield rim / oval dome)
      const rDome = Mathf.hypot(nx * 2.0, ny * 2.0);
      const fresnel = Mathf.pow(clampf(rDome, 0.0, 1.0), (2.2 as f32)) * fresnelAmt;
      const domeFade = (1.0 as f32) - smoothstep(0.92, 1.08, rDome);

      // Impact shockwave ripple centered at (ix, iy)
      const dImp: f32 = Mathf.hypot((x as f32) - ix, (y as f32) - iy);
      const impGate: f32 = impactProg > (0.01 as f32) ? (1.0 as f32) : (0.0 as f32);
      const wave: f32 = Mathf.exp(-Mathf.pow((dImp - rippleR) / rippleW, (2.0 as f32))) * rippleEnv * impGate;
      const impactCore: f32 = Mathf.exp(-dImp / Mathf.max((8.0 as f32), minD * (0.09 as f32))) * ((1.0 as f32) - smoothstep(0.0, 0.45, impactProg)) * impGate * (1.2 as f32);

      // Slight spherical warp on hex UVs near impact wave
      const gx: f32 = (x as f32) / gridStep + nx * wave * (0.45 as f32);
      const gy: f32 = (y as f32) / gridStep + ny * wave * (0.45 as f32);
      const edgeD: f32 = hexEdgeDistance(gx, gy);
      const hexLine: f32 = (1.0 as f32) - smoothstep(0.015, 0.075, edgeD);
      const cellPulse: f32 = (0.65 as f32) + (0.35 as f32) * hash21(Mathf.floor(gx), Mathf.floor(gy), Mathf.floor(tF * (6.0 as f32)));

      const shieldE: f32 = clampf((hexLine * ((0.28 as f32) + fresnel * (0.65 as f32) + wave * (1.15 as f32) * cellPulse) + wave * (0.28 as f32) + impactCore + fresnel * (0.24 as f32)) * domeFade * opacity, (0.0 as f32), (1.6 as f32));

      const hot = smoothstep(0.65, 1.45, shieldE);
      const sR = lerpf(cR, 0.96, hot) * shieldE;
      const sG = lerpf(cG, 0.98, hot) * shieldE;
      const sB = lerpf(cB, 1.0, hot) * shieldE;

      if (onlyAlpha) {
        const outA = clampf(shieldE, 0.0, 1.0);
        store<f32>(dp, clampf(sR, 0.0, 1.0) * outA);
        store<f32>(dp + 4, clampf(sG, 0.0, 1.0) * outA);
        store<f32>(dp + 8, clampf(sB, 0.0, 1.0) * outA);
        store<f32>(dp + 12, outA);
      } else {
        store<f32>(dp, clampf(1.0 - (1.0 - clampf(or, 0.0, 1.0)) * (1.0 - clampf(sR, 0.0, 1.0)), 0.0, 1.0));
        store<f32>(dp + 4, clampf(1.0 - (1.0 - clampf(og, 0.0, 1.0)) * (1.0 - clampf(sG, 0.0, 1.0)), 0.0, 1.0));
        store<f32>(dp + 8, clampf(1.0 - (1.0 - clampf(ob, 0.0, 1.0)) * (1.0 - clampf(sB, 0.0, 1.0)), 0.0, 1.0));
        store<f32>(dp + 12, Mathf.max(oa, clampf(shieldE, 0.0, 1.0)));
      }
    }
  }
  return 0;
}
