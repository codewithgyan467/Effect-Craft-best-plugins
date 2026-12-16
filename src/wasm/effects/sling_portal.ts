import { allocScratch, clampf, fractf, hash21, lerpf, paramF32, sampleBilinear, smoothstep } from "../common/ec_abi";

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

  const openPct = clampf(paramF32(params, 0) / (100.0 as f32), 0.0, 1.0);
  const cxPct = clampf(paramF32(params, 1) / (100.0 as f32), 0.0, 1.0);
  const cyPct = clampf(paramF32(params, 2) / (100.0 as f32), 0.0, 1.0);
  const radPct = clampf(paramF32(params, 3) / (100.0 as f32), 0.03, 0.95);
  const spinSpd = clampf(paramF32(params, 4) / (100.0 as f32), -4.0, 4.0);
  const sparkDens = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.0);
  const cR = clampf(paramF32(params, 6), 0.0, 1.0);
  const cG = clampf(paramF32(params, 7), 0.0, 1.0);
  const cB = clampf(paramF32(params, 8), 0.0, 1.0);
  const onlyAlpha = (Mathf.round(paramF32(params, 10)) as i32) === 1;

  const count = width * height;
  const pxBase = pixels as usize;
  if (openPct <= 0.005) {
    if (onlyAlpha) memory.fill(pxBase, 0, (count as usize) << 4);
    return 0;
  }

  const copyBytes = (count as usize) * 16;
  const scratch = allocScratch(copyBytes + 16);
  const copyBase = scratch;
  const tap = scratch + copyBytes;
  memory.copy(copyBase, pxBase, copyBytes);

  const wF = width as f32;
  const hF = height as f32;
  const minD = Mathf.max(1.0, Mathf.min(wF, hF));
  const cx = cxPct * wF;
  const cy = cyPct * hF;
  const targetR = Mathf.max(6.0, minD * radPct * openPct);
  const ringBand = Mathf.max(3.0, targetR * (0.14 as f32));
  const tF = (time as f32) * spinSpd * (3.6 as f32);
  const swirlPx = (4.5 as f32) * clampf(scale as f32, 0.25, 4.0) * openPct;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const dp = pxBase + ((idx as usize) << 4);
      const dx = (x as f32) - cx;
      const dy = (y as f32) - cy;
      const r = Mathf.hypot(dx, dy);
      const ang = Mathf.atan2(dy, dx);

      // Azimuthal fiery turbulence & tangential spark streaks flying outward from ring tangent
      const uRing = (ang + (3.14159265 as f32)) / (6.2831853 as f32);
      const rotPhase = fractf(uRing + tF * (0.18 as f32));
      const arcFlicker: f32 = (0.62 as f32) + (0.38 as f32) * Mathf.sin(ang * (7.0 as f32) - tF * (2.5 as f32)) * Mathf.cos(ang * (13.0 as f32) + tF * (1.9 as f32));

      const dRing: f32 = Mathf.abs(r - targetR);
      const coreRing: f32 = Mathf.exp(-Mathf.pow(dRing / Mathf.max((1.5 as f32), ringBand * (0.36 as f32)), (2.0 as f32)));
      const outerHalo: f32 = Mathf.exp(-Mathf.pow(dRing / Mathf.max((3.0 as f32), ringBand * (1.25 as f32)), (2.0 as f32))) * (0.55 as f32);

      // Tangential flying spark arcs triggered outside targetR
      let sparksE: f32 = 0.0;
      if (sparkDens > (0.01 as f32) && r > targetR * (0.72 as f32) && r < targetR * (1.85 as f32)) {
        const radialNorm: f32 = clampf((r - targetR * (0.75 as f32)) / Mathf.max((1.0 as f32), targetR * (1.1 as f32)), (0.0 as f32), (1.0 as f32));
        const signDir: f32 = spinSpd >= (0.0 as f32) ? (1.0 as f32) : (-1.0 as f32);
        const tangentTheta: f32 = ang - radialNorm * (0.95 as f32) * signDir - tF * (0.45 as f32);
        const cellA: f32 = Mathf.floor(fractf(tangentTheta / (6.2831853 as f32)) * (48.0 as f32));
        const cellR: f32 = Mathf.floor(radialNorm * (14.0 as f32));
        const h1: f32 = hash21(cellA, cellR, Mathf.floor((time as f32) * (18.0 as f32)));
        if (h1 < sparkDens * (0.34 as f32)) {
          const fine: f32 = Mathf.pow(Mathf.max((0.0 as f32), Mathf.cos(tangentTheta * (48.0 as f32))), (6.0 as f32));
          sparksE = fine * ((1.0 as f32) - smoothstep((0.5 as f32), (1.0 as f32), radialNorm)) * (1.35 as f32);
        }
      }

      const plasma: f32 = clampf((coreRing * arcFlicker * (1.25 as f32) + outerHalo * ((0.7 as f32) + (0.3 as f32) * rotPhase) + sparksE) * openPct, (0.0 as f32), (1.6 as f32));

      // Subtle interior portal heat swirl distortion
      let bgR: f32 = 0.0, bgG: f32 = 0.0, bgB: f32 = 0.0, bgA: f32 = 1.0;
      if (!onlyAlpha) {
        const inPortal = (1.0 as f32) - smoothstep(targetR * (0.85 as f32), targetR * (1.05 as f32), r);
        const sx = (x as f32) + Mathf.cos(ang + 1.57) * swirlPx * inPortal * Mathf.sin(r * (0.08 as f32) - tF);
        const sy = (y as f32) + Mathf.sin(ang + 1.57) * swirlPx * inPortal * Mathf.sin(r * (0.08 as f32) - tF);
        sampleBilinear(copyBase, width, height, sx, sy, tap);
        bgR = load<f32>(tap);
        bgG = load<f32>(tap + 4);
        bgB = load<f32>(tap + 8);
        bgA = load<f32>(tap + 12);
      }

      // White-hot plasma core cooling to custom fiery amber/magenta edge
      const hotMix = smoothstep(0.55, 1.35, plasma);
      const pR = lerpf(cR, 1.0, hotMix) * plasma;
      const pG = lerpf(cG, 0.96, hotMix) * plasma;
      const pB = lerpf(cB, 0.85, hotMix) * plasma;

      if (onlyAlpha) {
        const outA = clampf(plasma, 0.0, 1.0);
        store<f32>(dp, clampf(pR, 0.0, 1.0) * outA);
        store<f32>(dp + 4, clampf(pG, 0.0, 1.0) * outA);
        store<f32>(dp + 8, clampf(pB, 0.0, 1.0) * outA);
        store<f32>(dp + 12, outA);
      } else {
        // Screen/Add blend safely clamped
        const sr = clampf(1.0 - (1.0 - clampf(bgR, 0.0, 1.0)) * (1.0 - clampf(pR, 0.0, 1.0)), 0.0, 1.0);
        const sg = clampf(1.0 - (1.0 - clampf(bgG, 0.0, 1.0)) * (1.0 - clampf(pG, 0.0, 1.0)), 0.0, 1.0);
        const sb = clampf(1.0 - (1.0 - clampf(bgB, 0.0, 1.0)) * (1.0 - clampf(pB, 0.0, 1.0)), 0.0, 1.0);
        store<f32>(dp, sr);
        store<f32>(dp + 4, sg);
        store<f32>(dp + 8, sb);
        store<f32>(dp + 12, Mathf.max(bgA, clampf(plasma, 0.0, 1.0)));
      }
    }
  }
  return 0;
}
