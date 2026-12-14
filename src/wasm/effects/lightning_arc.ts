import { allocScratch, clampCoord, clampf, expBlurRGB, luma, paramF32 } from "../common/ec_abi";

@inline
function hash1i(i: i32, seed: i32): f32 {
  let n: i32 = i * 374761393 + seed * 668265263;
  n = (n ^ (n >>> 13)) * 1274126177;
  return (((n ^ (n >>> 16)) >>> 0) as f32) / (4294967295.0 as f32);
}

@inline
function distToSegment(px: f32, py: f32, ax: f32, ay: f32, bx: f32, by: f32): f32 {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-6) return Mathf.hypot(px - ax, py - ay);
  const t = clampf(((px - ax) * vx + (py - ay) * vy) / lenSq, 0.0, 1.0);
  const qx = ax + vx * t;
  const qy = ay + vy * t;
  return Mathf.hypot(px - qx, py - qy);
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
  if (nparams < 13 || width <= 0 || height <= 0) return 1;

  const mode = Mathf.round(paramF32(params, 0)) as i32;
  const sx = clampf(paramF32(params, 1) / (100.0 as f32), 0.0, 1.0) * (width as f32);
  const sy = clampf(paramF32(params, 2) / (100.0 as f32), 0.0, 1.0) * (height as f32);
  const ex = clampf(paramF32(params, 3) / (100.0 as f32), 0.0, 1.0) * (width as f32);
  const ey = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 1.0) * (height as f32);
  const jitter = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.5);
  const branches: i32 = Mathf.max(0.0, Mathf.min(6.0, Mathf.round(paramF32(params, 6)))) as i32;
  const corePx = Mathf.max(0.8, paramF32(params, 7) * (scale as f32));
  const cR = clampf(paramF32(params, 8), 0.0, 1.0);
  const cG = clampf(paramF32(params, 9), 0.0, 1.0);
  const cB = clampf(paramF32(params, 10), 0.0, 1.0);
  const flickerHz = Mathf.max(0.0, paramF32(params, 12));

  const pxBase = pixels as usize;
  const fSeed = (Mathf.floor((time as f32) * Mathf.max(1.0, flickerHz)) as i32) + 37;
  const flickerGain: f32 = (0.78 as f32) + (0.35 as f32) * hash1i(fSeed, 99);

  if (mode === 1) {
    // Edge Aura mode: Sobel edge glow modulated by fractal bolt flickering
    const count = width * height;
    const byteLen = (count as usize) << 4;
    const scratch = allocScratch(byteLen + (count as usize) * 12);
    const glowBuf = scratch + byteLen;
    memory.copy(scratch, pxBase, byteLen);

    for (let y = 0; y < height; y++) {
      const yU = clampCoord(y - 1, height);
      const yD = clampCoord(y + 1, height);
      for (let x = 0; x < width; x++) {
        const xL = clampCoord(x - 1, width);
        const xR = clampCoord(x + 1, width);
        const pL = scratch + (((y * width + xL) as usize) << 4);
        const pR = scratch + (((y * width + xR) as usize) << 4);
        const pU = scratch + (((yU * width + x) as usize) << 4);
        const pD = scratch + (((yD * width + x) as usize) << 4);

        const aEdge = Mathf.abs(load<f32>(pL + 12) - load<f32>(pR + 12)) + Mathf.abs(load<f32>(pU + 12) - load<f32>(pD + 12));
        const lEdge = Mathf.abs(
          luma(load<f32>(pL), load<f32>(pL + 4), load<f32>(pL + 8)) -
          luma(load<f32>(pR), load<f32>(pR + 4), load<f32>(pR + 8))
        ) + Mathf.abs(
          luma(load<f32>(pU), load<f32>(pU + 4), load<f32>(pU + 8)) -
          luma(load<f32>(pD), load<f32>(pD + 4), load<f32>(pD + 8))
        );
        const arc = clampf((Mathf.max(aEdge * (1.4 as f32), lEdge) - (0.14 as f32)) * (2.2 as f32), 0.0, 1.0);
        const arcNoise: f32 = (0.55 as f32) + (0.9 as f32) * hash1i(((x >> 2) * 31 + (y >> 2) * 17) as i32, fSeed);
        const gIdx = glowBuf + ((y * width + x) as usize) * 12;
        const mag = arc * arcNoise * flickerGain;
        store<f32>(gIdx, mag * cR);
        store<f32>(gIdx + 4, mag * cG);
        store<f32>(gIdx + 8, mag * cB);
      }
    }
    expBlurRGB(glowBuf, width, height, corePx * (3.2 as f32), corePx * (3.2 as f32));
    for (let i = 0; i < count; i++) {
      const dst = pxBase + ((i as usize) << 4);
      const gl = glowBuf + (i as usize) * 12;
      const gr = load<f32>(gl) * (1.8 as f32);
      const gg = load<f32>(gl + 4) * (1.8 as f32);
      const gb = load<f32>(gl + 8) * (1.8 as f32);
      const oa = load<f32>(dst + 12);
      const gm = luma(gr, gg, gb);
      store<f32>(dst, Mathf.max(0.0, load<f32>(dst) + gr + gm * gm * 0.4));
      store<f32>(dst + 4, Mathf.max(0.0, load<f32>(dst + 4) + gg + gm * gm * 0.4));
      store<f32>(dst + 8, Mathf.max(0.0, load<f32>(dst + 8) + gb + gm * gm * 0.4));
      store<f32>(dst + 12, clampf(Mathf.max(oa, gm), 0.0, 1.0));
    }
    return 0;
  }

  // Point-to-Point mode: Build 16 main polyline nodes + forked branch segments in tiny scratch table
  const segs: i32 = 16;
  const maxNodes: i32 = segs + 1;
  const branchPts: i32 = branches * 5;
  const buf = allocScratch(((maxNodes + branchPts * 2) as usize) * 8);
  const dx = ex - sx;
  const dy = ey - sy;
  const totalLen = Mathf.max(8.0, Mathf.hypot(dx, dy));
  const nx = -dy / totalLen;
  const ny = dx / totalLen;
  const ampMax = totalLen * (0.24 as f32) * jitter;

  // Initialize endpoints and iterative midpoint displacement
  store<f32>(buf, sx);
  store<f32>(buf + 4, sy);
  store<f32>(buf + (segs as usize) * 8, ex);
  store<f32>(buf + (segs as usize) * 8 + 4, ey);

  let step: i32 = segs;
  let disp: f32 = ampMax;
  while (step > 1) {
    const half = step >> 1;
    for (let i = 0; i < segs; i += step) {
      const pA = buf + (i as usize) * 8;
      const pB = buf + ((i + step) as usize) * 8;
      const pM = buf + ((i + half) as usize) * 8;
      const rShift = (hash1i(i + half * 13, fSeed) - (0.5 as f32)) * (2.0 as f32) * disp;
      store<f32>(pM, (load<f32>(pA) + load<f32>(pB)) * (0.5 as f32) + nx * rShift);
      store<f32>(pM + 4, (load<f32>(pA + 4) + load<f32>(pB + 4)) * (0.5 as f32) + ny * rShift);
    }
    step = half;
    disp *= 0.56;
  }

  // Precompute sub-branch polyline nodes
  const brBuf = buf + (maxNodes as usize) * 8;
  for (let b = 0; b < branches; b++) {
    const rootIdx: i32 = Mathf.min((segs - 2) as f32, Mathf.max(2.0, Mathf.round(hash1i(b * 17, fSeed + 3) * (segs as f32)))) as i32;
    const rootPtr = buf + (rootIdx as usize) * 8;
    const rx = load<f32>(rootPtr);
    const ry = load<f32>(rootPtr + 4);
    const sideSign: f32 = (b & 1) === 0 ? 1.0 : -1.0;
    const bAng: f32 = Mathf.atan2(dy, dx) + sideSign * ((0.45 as f32) + hash1i(b * 29, fSeed + 7) * (0.45 as f32));
    const bLen: f32 = totalLen * ((0.22 as f32) + hash1i(b * 41, fSeed + 11) * (0.24 as f32));
    for (let s = 0; s < 5; s++) {
      const frac = (s as f32) / (4.0 as f32);
      const wob: f32 = s === 0 ? (0.0 as f32) : (hash1i(b * 97 + s * 11, fSeed + 5) - (0.5 as f32)) * bLen * (0.24 as f32) * jitter;
      const bp = brBuf + ((b * 5 + s) as usize) * 8;
      store<f32>(bp, rx + Mathf.cos(bAng) * (bLen * frac) - Mathf.sin(bAng) * wob);
      store<f32>(bp + 4, ry + Mathf.sin(bAng) * (bLen * frac) + Mathf.cos(bAng) * wob);
    }
  }

  const haloW = corePx * (4.6 as f32);
  for (let y = 0; y < height; y++) {
    const py = y as f32;
    for (let x = 0; x < width; x++) {
      const px = x as f32;
      let minDist: f32 = 1e9;
      for (let i = 0; i < segs; i++) {
        const p0 = buf + (i as usize) * 8;
        const p1 = buf + ((i + 1) as usize) * 8;
        const d = distToSegment(px, py, load<f32>(p0), load<f32>(p0 + 4), load<f32>(p1), load<f32>(p1 + 4));
        if (d < minDist) minDist = d;
      }

      let brMin: f32 = 1e9;
      for (let b = 0; b < branches; b++) {
        for (let s = 0; s < 4; s++) {
          const b0 = brBuf + ((b * 5 + s) as usize) * 8;
          const b1 = brBuf + ((b * 5 + s + 1) as usize) * 8;
          const d = distToSegment(px, py, load<f32>(b0), load<f32>(b0 + 4), load<f32>(b1), load<f32>(b1 + 4));
          if (d < brMin) brMin = d;
        }
      }

      const dEff = Mathf.min(minDist, brMin * (1.45 as f32));
      if (dEff > haloW * (4.2 as f32)) continue;

      const core = Mathf.exp(-(dEff * dEff) / Mathf.max(0.5, corePx * corePx)) * flickerGain;
      const halo = Mathf.exp(-dEff / Mathf.max(1.0, haloW)) * (1.25 as f32) * flickerGain;
      const addR = core * (1.4 as f32) + halo * cR;
      const addG = core * (1.4 as f32) + halo * cG;
      const addB = core * (1.4 as f32) + halo * cB;

      const dst = pxBase + (((y * width + x) as usize) << 4);
      const origA = load<f32>(dst + 12);
      store<f32>(dst, Mathf.max(0.0, load<f32>(dst) + addR));
      store<f32>(dst + 4, Mathf.max(0.0, load<f32>(dst + 4) + addG));
      store<f32>(dst + 8, Mathf.max(0.0, load<f32>(dst + 8) + addB));
      store<f32>(dst + 12, clampf(Mathf.max(origA, clampf(halo + core, 0.0, 1.0)), 0.0, 1.0));
    }
  }
  return 0;
}
