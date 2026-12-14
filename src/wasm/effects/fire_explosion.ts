import { clampf, lerpf, paramF32, smoothstep } from "../common/ec_abi";

@inline
function hash2i(ix: i32, iy: i32, seed: i32): f32 {
  let n: i32 = ix * 374761393 + iy * 668265263 + seed * 1442695041;
  n = (n ^ (n >>> 13)) * 1274126177;
  return (((n ^ (n >>> 16)) >>> 0) as f32) / (4294967295.0 as f32);
}

@inline
function vnoise(x: f32, y: f32, seed: i32): f32 {
  const fx = Mathf.floor(x);
  const fy = Mathf.floor(y);
  const tx = x - fx;
  const ty = y - fy;
  const ux = tx * tx * ((3.0 as f32) - (2.0 as f32) * tx);
  const uy = ty * ty * ((3.0 as f32) - (2.0 as f32) * ty);
  const ix = fx as i32;
  const iy = fy as i32;
  const a = hash2i(ix, iy, seed);
  const b = hash2i(ix + 1, iy, seed);
  const c = hash2i(ix, iy + 1, seed);
  const d = hash2i(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: f32, y: f32, seed: i32): f32 {
  let sum: f32 = 0.0;
  let amp: f32 = 0.5;
  let freq: f32 = 1.0;
  for (let o = 0; o < 4; o++) {
    sum += vnoise(x * freq, y * freq, seed + o * 59) * amp;
    amp *= 0.5;
    freq *= 2.05;
  }
  return sum / (0.9375 as f32);
}

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  time: f64,
  _scale: f64
): i32 {
  if (nparams < 8 || width <= 0 || height <= 0) return 1;

  const progress = clampf(paramF32(params, 0) / (100.0 as f32), 0.0, 1.0);
  const ox = clampf(paramF32(params, 1) / (100.0 as f32), 0.0, 1.0);
  const oy = clampf(paramF32(params, 2) / (100.0 as f32), 0.0, 1.0);
  const blastScale = Mathf.max(0.1, paramF32(params, 3) / (100.0 as f32));
  const turb = Mathf.max(0.1, paramF32(params, 4) / (100.0 as f32));
  const sparks = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.0);
  const flash = clampf(paramF32(params, 6) / (100.0 as f32), 0.0, 2.5);
  const compMode = Mathf.round(paramF32(params, 7)) as i32;

  if (progress <= 0.001 || progress >= 0.999) {
    if (compMode === 1) {
      const cnt = width * height;
      memory.fill(pixels as usize, 0, (cnt as usize) << 4);
    }
    return 0;
  }

  const pxBase = pixels as usize;
  const wF = width as f32;
  const hF = height as f32;
  const minD = Mathf.max(1.0, Mathf.min(wF, hF));
  const cx = ox * wF;
  const cy = oy * hF;
  const tF = time as f32;

  // Rapid initial blast expansion curve + buoyant upward drift
  const expand = Mathf.pow(progress, 0.45 as f32);
  const radiusPx = minD * (0.58 as f32) * blastScale * expand;
  const riseY = progress * minD * (0.14 as f32) * blastScale;
  const fade: f32 = smoothstep(0.0, 0.08, progress) * ((1.0 as f32) - smoothstep(0.55, 0.99, progress));
  const flashEnv: f32 = Mathf.exp(-progress * (7.5 as f32)) * flash;
  const cool: f32 = smoothstep(0.18, 0.92, progress);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = (x as f32) - cx;
      const dy = ((y as f32) - (cy - riseY));
      const rPx = Mathf.hypot(dx, dy);
      const rNorm = rPx / Mathf.max(4.0, radiusPx);
      const ang = Mathf.atan2(dy, dx);

      const nx = (dx / Mathf.max(24.0, minD * (0.28 as f32))) * turb;
      const ny = (dy / Mathf.max(24.0, minD * (0.28 as f32))) * turb + progress * (1.6 as f32);
      const n1 = fbm(nx + Mathf.cos(ang) * (0.35 as f32), ny + Mathf.sin(ang) * (0.35 as f32), 211);
      const n2 = fbm(nx * (2.3 as f32) - progress * (1.8 as f32), ny * (2.3 as f32) + tF * (0.5 as f32), 503);

      const warpedR = rNorm - (n1 - (0.42 as f32)) * (0.55 as f32) - (n2 - (0.5 as f32)) * (0.22 as f32);
      const density = smoothstep(1.12, 0.22, warpedR) * fade;
      const temp: f32 = clampf(((1.0 as f32) - smoothstep(0.05, 0.85, warpedR)) * ((0.55 as f32) + n2 * (0.75 as f32)) * ((1.0 as f32) - cool * (0.55 as f32)), 0.0, 1.4);

      // Fire color gradient: soot -> deep red -> orange -> white hot core
      let fR: f32 = lerpf(0.14, 1.0, smoothstep(0.10, 0.42, temp));
      let fG: f32 = lerpf(0.12, 0.48, smoothstep(0.28, 0.72, temp));
      let fB: f32 = lerpf(0.12, 0.10, smoothstep(0.30, 0.70, temp));
      const hot = smoothstep(0.68, 1.15, temp);
      fR += hot * (0.85 as f32);
      fG += hot * (0.75 as f32);
      fB += hot * (0.65 as f32);

      // Flying radial sparks outside main fireball
      let sparkGlow: f32 = 0.0;
      if (sparks > 0.01 && rNorm < 1.85) {
        const spField = vnoise(ang * (14.0 as f32) + progress * (2.0 as f32), rNorm * (9.5 as f32) - progress * (8.0 as f32), 809);
        const spThresh: f32 = (0.86 as f32) - sparks * (0.14 as f32);
        if (spField > spThresh && rNorm > 0.28) {
          sparkGlow = smoothstep(spThresh, 0.99, spField) * ((1.0 as f32) - smoothstep(1.15, 1.85, rNorm)) * fade * (2.2 as f32);
        }
      }

      const blastHalo = flashEnv * Mathf.exp(-rNorm * rNorm * (1.6 as f32));
      const fireA = clampf(density * (0.95 as f32) + sparkGlow * (0.65 as f32), 0.0, 1.0);
      const addR = fR * density + sparkGlow * (1.35 as f32) + blastHalo * (1.4 as f32);
      const addG = fG * density + sparkGlow * (0.72 as f32) + blastHalo * (0.88 as f32);
      const addB = fB * density + sparkGlow * (0.18 as f32) + blastHalo * (0.42 as f32);

      const dst = pxBase + (((y * width + x) as usize) << 4);
      if (compMode === 1) {
        const aOut = clampf(Mathf.max(fireA, blastHalo * (0.65 as f32)), 0.0, 1.0);
        store<f32>(dst, Mathf.max(0.0, addR));
        store<f32>(dst + 4, Mathf.max(0.0, addG));
        store<f32>(dst + 8, Mathf.max(0.0, addB));
        store<f32>(dst + 12, aOut);
      } else {
        const origR = load<f32>(dst);
        const origG = load<f32>(dst + 4);
        const origB = load<f32>(dst + 8);
        const origA = load<f32>(dst + 12);
        // Soot darkens lightly in cool outer smoke while bright flame screens additively
        const smokeDim: f32 = (1.0 as f32) - density * cool * (0.42 as f32) * ((1.0 as f32) - smoothstep(0.2, 0.6, temp));
        const softComp: f32 = (1.0 as f32) - clampf(origR, 0.0, 0.8) * (0.35 as f32);
        const softCompG: f32 = (1.0 as f32) - clampf(origG, 0.0, 0.8) * (0.35 as f32);
        const softCompB: f32 = (1.0 as f32) - clampf(origB, 0.0, 0.8) * (0.35 as f32);
        const outR: f32 = origR * smokeDim + addR * softComp;
        const outG: f32 = origG * smokeDim + addG * softCompG;
        const outB: f32 = origB * smokeDim + addB * softCompB;
        store<f32>(dst, Mathf.max(0.0, outR));
        store<f32>(dst + 4, Mathf.max(0.0, outG));
        store<f32>(dst + 8, Mathf.max(0.0, outB));
        store<f32>(dst + 12, clampf(Mathf.max(origA, fireA), 0.0, 1.0));
      }
    }
  }
  return 0;
}
