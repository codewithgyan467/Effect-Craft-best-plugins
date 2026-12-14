import {
  allocScratch,
  clampf,
  hash21,
  lerpf,
  paramF32,
  sampleBilinear,
  smoothstep
} from "../common/ec_abi";

@inline
function segDistSq(px: f32, py: f32, ax: f32, ay: f32, bx: f32, by: f32): f32 {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 1e-6) {
    const dx = px - ax;
    const dy = py - ay;
    return dx * dx + dy * dy;
  }
  const t = clampf(((px - ax) * vx + (py - ay) * vy) / lenSq, 0.0, 1.0);
  const cx = ax + vx * t;
  const cy = ay + vy * t;
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy;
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
  if (nparams < 7 || width <= 0 || height <= 0) return 1;

  const scratches = clampf(paramF32(params, 0) / (100.0 as f32), 0.0, 1.0);
  const dustAmt = clampf(paramF32(params, 1) / (100.0 as f32), 0.0, 1.0);
  const flicker = clampf(paramF32(params, 2) / (100.0 as f32), 0.0, 1.0);
  const scaleF = clampf(scale as f32, 0.25, 4.0);
  const weavePx = Mathf.max(0.0, paramF32(params, 3) * scaleF);
  const vignette = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 1.0);
  const seed = Mathf.round(clampf(paramF32(params, 5), 1.0, 9999.0)) as i32;
  const mix = clampf(paramF32(params, 6) / (100.0 as f32), 0.0, 1.0);

  if (mix <= 0.0005) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const rgbaBytes = (count as usize) << 4;
  const scratch = allocScratch(rgbaBytes + 16 + 120);
  const srcCopy = scratch;
  const sampleTmp = scratch + rgbaBytes;
  const trackBuf = sampleTmp + 16; // 10 tracks * 12 bytes (x, w, polarity)

  memory.copy(srcCopy, pxBase, rgbaBytes);

  const frameIdx = (Math.round(time * 24.0) as i32) & 65535;
  const frameF = frameIdx as f32;
  const seedF = seed as f32;
  const weaveX = (hash21(frameF, 11.0, seedF) - (0.5 as f32)) * (2.0 as f32) * weavePx;
  const weaveY = (hash21(frameF, 23.0, seedF) - (0.5 as f32)) * (2.0 as f32) * weavePx;
  const flickGain = (1.0 as f32) + (hash21(frameF, 37.0, seedF) - (0.48 as f32)) * flicker * (0.34 as f32);

  // Precompute up to 10 active vertical emulsion scratch tracks
  const numTracks = Mathf.round(scratches * (10.0 as f32)) as i32;
  const trackEpoch = frameIdx / 3;
  const epochF = trackEpoch as f32;
  const wF = Mathf.max(1.0, width as f32);
  const hF = Mathf.max(1.0, height as f32);
  const cellPx = Mathf.max(24.0, (56.0 as f32) * scaleF);

  for (let k = 0; k < numTracks; k++) {
    const kF = k as f32;
    const h0 = hash21(kF, epochF, (seed * 7 + 5) as f32);
    const drift = (hash21(kF, frameF, seedF) - (0.5 as f32)) * (18.0 as f32) * scaleF;
    const tp = trackBuf + (k as usize) * 12;
    store<f32>(tp, h0 * wF + drift);
    store<f32>(tp + 4, ((0.65 as f32) + hash21(kF, 1.0, seedF) * (1.25 as f32)) * scaleF);
    store<f32>(tp + 8, hash21(kF, epochF, 99.0) > 0.35 ? (1.0 as f32) : (-0.75 as f32));
  }

  for (let y = 0; y < height; y++) {
    const ny = ((y as f32) + (0.5 as f32)) / hF * (2.0 as f32) - (1.0 as f32);
    const cy = Mathf.floor((y as f32) / cellPx) as i32;

    for (let x = 0; x < width; x++) {
      const spOrig = srcCopy + (((y * width + x) as usize) << 4);
      const dp = pxBase + (((y * width + x) as usize) << 4);
      const xf = x as f32;
      const yf = y as f32;

      sampleBilinear(srcCopy, width, height, xf + weaveX, yf + weaveY, sampleTmp);
      let r = load<f32>(sampleTmp);
      let g = load<f32>(sampleTmp + 4);
      let b = load<f32>(sampleTmp + 8);
      const a = clampf(load<f32>(sampleTmp + 12), 0.0, 1.0);

      // Exposure flicker + slight warm 16mm vignette
      const nx = (xf + (0.5 as f32)) / wF * (2.0 as f32) - (1.0 as f32);
      const vigDist = Mathf.max(Mathf.abs(nx), Mathf.abs(ny)) * (0.45 as f32) + Mathf.sqrt(nx * nx + ny * ny) * (0.55 as f32);
      const vigMask = (1.0 as f32) - smoothstep(0.62, 1.32, vigDist) * vignette * (0.78 as f32);
      const gain = flickGain * vigMask;
      r *= gain;
      g *= gain;
      b *= gain;

      // Fine organic grain
      const grain = (hash21((x + frameIdx * 13) as f32, (y - frameIdx * 7) as f32, seedF) - (0.5 as f32)) * ((0.03 as f32) + dustAmt * (0.045 as f32));
      r += grain * a;
      g += grain * a;
      b += grain * a;

      // Vertical film scratches with slight sinusoidal wander
      const yBucket = Mathf.floor(yf / Mathf.max(8.0, (48.0 as f32) * scaleF));
      for (let k = 0; k < numTracks; k++) {
        const tp = trackBuf + (k as usize) * 12;
        const tx = load<f32>(tp);
        const tw = load<f32>(tp + 4);
        const polarity = load<f32>(tp + 8);
        const wobble = Mathf.sin(yf * (0.025 as f32) / scaleF + (k as f32) * (2.1 as f32) + frameF * (0.4 as f32)) * (2.6 as f32) * scaleF;
        const dist = Mathf.abs(xf - (tx + wobble));
        if (dist < tw) {
          const dashMask = smoothstep(0.15, 0.72, hash21(k as f32, yBucket, frameF));
          const sMask = ((1.0 as f32) - dist / tw) * dashMask * (0.72 as f32) * a;
          if (polarity > 0.0) {
            r = lerpf(r, a * (0.96 as f32), sMask);
            g = lerpf(g, a * (0.94 as f32), sMask);
            b = lerpf(b, a * (0.88 as f32), sMask);
          } else {
            r *= (1.0 as f32) - sMask * (0.85 as f32);
            g *= (1.0 as f32) - sMask * (0.85 as f32);
            b *= (1.0 as f32) - sMask * (0.85 as f32);
          }
        }
      }

      // Cellular dust specks and micro curved hairs
      if (dustAmt > 0.01) {
        const cx = Mathf.floor(xf / cellPx) as i32;
        const cxF = cx as f32;
        const cyF = cy as f32;
        const pCell = hash21((cx + frameIdx * 3) as f32, (cy - frameIdx * 5) as f32, (seed * 11 + 3) as f32);
        if (pCell < dustAmt * (0.14 as f32)) {
          const ax = (cxF + (0.2 as f32) + hash21(cxF, cyF, frameF + (1.0 as f32)) * (0.6 as f32)) * cellPx;
          const ay = (cyF + (0.2 as f32) + hash21(cxF, cyF, frameF + (2.0 as f32)) * (0.6 as f32)) * cellPx;
          const isHair = hash21(cxF, cyF, frameF + (3.0 as f32)) > 0.52;
          let dMask: f32 = 0.0;
          if (!isHair) {
            const rad = ((1.1 as f32) + hash21(cxF, cyF, frameF + (4.0 as f32)) * (2.6 as f32)) * scaleF;
            const d2 = (xf - ax) * (xf - ax) + (yf - ay) * (yf - ay);
            if (d2 < rad * rad) {
              dMask = smoothstep(rad, rad * (0.3 as f32), Mathf.sqrt(d2));
            }
          } else {
            const ang = hash21(cxF, cyF, frameF + (5.0 as f32)) * (6.2831853 as f32);
            const len = ((8.0 as f32) + hash21(cxF, cyF, frameF + (6.0 as f32)) * (16.0 as f32)) * scaleF;
            const bx = ax + Mathf.cos(ang) * len;
            const by = ay + Mathf.sin(ang) * len;
            const d2 = segDistSq(xf, yf, ax, ay, bx, by);
            const thick = (0.95 as f32) * scaleF;
            if (d2 < thick * thick) {
              dMask = smoothstep(thick, 0.0, Mathf.sqrt(d2)) * (0.88 as f32);
            }
          }
          if (dMask > 0.001) {
            const lightSpeck = hash21(cxF, cyF, frameF + (7.0 as f32)) > 0.45;
            if (lightSpeck) {
              r = lerpf(r, a * (0.95 as f32), dMask * (0.75 as f32));
              g = lerpf(g, a * (0.93 as f32), dMask * (0.75 as f32));
              b = lerpf(b, a * (0.86 as f32), dMask * (0.75 as f32));
            } else {
              const dark = (1.0 as f32) - dMask * (0.82 as f32);
              r *= dark; g *= dark; b *= dark;
            }
          }
        }
      }

      store<f32>(dp, lerpf(load<f32>(spOrig), Mathf.max(0.0, r), mix));
      store<f32>(dp + 4, lerpf(load<f32>(spOrig + 4), Mathf.max(0.0, g), mix));
      store<f32>(dp + 8, lerpf(load<f32>(spOrig + 8), Mathf.max(0.0, b), mix));
      store<f32>(dp + 12, lerpf(load<f32>(spOrig + 12), a, mix));
    }
  }

  return 0;
}
