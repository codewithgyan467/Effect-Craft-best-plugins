import {
  allocScratch,
  clampf,
  fractf,
  lerpf,
  paramF32,
  sampleBilinear,
  smoothstep
} from "../common/ec_abi";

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
  const ix = fx as i32;
  const iy = fy as i32;
  const tx = x - fx;
  const ty = y - fy;
  const ux = tx * tx * ((3.0 as f32) - (2.0 as f32) * tx);
  const uy = ty * ty * ((3.0 as f32) - (2.0 as f32) * ty);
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
    sum += vnoise(x * freq, y * freq, seed + o * 71) * amp;
    amp *= 0.5;
    freq *= 2.04;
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
  scale: f64
): i32 {
  if (nparams < 8 || width <= 0 || height <= 0) return 1;

  const progress = clampf(paramF32(params, 0) / (100.0 as f32), 0.0, 1.0);
  const direction = Mathf.round(paramF32(params, 1)) as i32;
  const nScale = Mathf.max(1.0, paramF32(params, 2));
  const emberPx = Mathf.max(1.0, paramF32(params, 3) * (scale as f32));
  const emberGlow = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 4.0);
  const charPx = Mathf.max(0.0, paramF32(params, 5) * (scale as f32));
  const shimmerAmt = clampf(paramF32(params, 6) / (100.0 as f32), 0.0, 1.0);
  const seed = Mathf.round(paramF32(params, 7)) as i32;

  if (progress <= 0.0005) return 0;

  const count = width * height;
  const byteLen = (count as usize) << 4;
  const pxBase = pixels as usize;
  const scratch = allocScratch(byteLen + 16);
  memory.copy(scratch, pxBase, byteLen);
  const tmp = scratch + byteLen;

  const wF = width as f32;
  const hF = height as f32;
  const minD = Mathf.max(1.0, Mathf.min(wF, hF));
  const emberNorm = emberPx / minD;
  const charNorm = charPx / minD;
  const thresh = lerpf(-0.32, 1.32, progress);
  const tF = time as f32;

  for (let y = 0; y < height; y++) {
    const v = (y as f32) / hF;
    for (let x = 0; x < width; x++) {
      const u = (x as f32) / wF;
      let dirVal: f32 = u;
      if (direction === 1) {
        dirVal = Mathf.hypot((u - (0.5 as f32)) * (wF / minD), (v - (0.5 as f32)) * (hF / minD)) * (0.78 as f32);
      } else if (direction === 2) {
        dirVal = (1.0 as f32) - v;
      } else if (direction === 3) {
        const edgeDist = Mathf.min(Mathf.min(u, (1.0 as f32) - u), Mathf.min(v, (1.0 as f32) - v));
        dirVal = edgeDist * (2.0 as f32);
      }

      const n = fbm(u * nScale + tF * (0.04 as f32), v * nScale - tF * (0.12 as f32), seed);
      const burnField = dirVal + (n - (0.5 as f32)) * (0.48 as f32);
      const dist = burnField - thresh;

      const dst = pxBase + (((y * width + x) as usize) << 4);
      if (dist <= -emberNorm * (0.35 as f32)) {
        store<f32>(dst, 0.0);
        store<f32>(dst + 4, 0.0);
        store<f32>(dst + 8, 0.0);
        store<f32>(dst + 12, 0.0);
        continue;
      }

      let sx = x as f32;
      let sy = y as f32;
      const heatZone: f32 = (1.0 as f32) - smoothstep(0.0, emberNorm * (3.2 as f32) + charNorm + (0.02 as f32), Mathf.max(0.0, dist));
      if (shimmerAmt > 0.001 && heatZone > 0.001) {
        const wave: f32 = Mathf.sin(v * (48.0 as f32) + tF * (14.0 as f32) + n * (12.0 as f32));
        sx += wave * shimmerAmt * heatZone * (7.0 as f32) * (scale as f32);
        sy -= Mathf.abs(wave) * shimmerAmt * heatZone * (4.0 as f32) * (scale as f32);
      }
      sampleBilinear(scratch, width, height, sx, sy, tmp);
      const r = load<f32>(tmp);
      const g = load<f32>(tmp + 4);
      const b = load<f32>(tmp + 8);
      const a = load<f32>(tmp + 12);

      const alphaMask: f32 = smoothstep(-emberNorm * (0.35 as f32), emberNorm * (0.28 as f32), dist);
      const charZone: f32 = charNorm > 0.0001
        ? ((1.0 as f32) - smoothstep(emberNorm * (0.45 as f32), emberNorm * (0.45 as f32) + charNorm, dist)) * alphaMask
        : 0.0;
      const emberPeak: f32 = smoothstep(-emberNorm * (0.25 as f32), emberNorm * (0.12 as f32), dist) *
        ((1.0 as f32) - smoothstep(emberNorm * (0.12 as f32), emberNorm * (1.25 as f32), dist));

      const pulse: f32 = (0.85 as f32) + (0.30 as f32) * fractf(Mathf.sin(n * (19.3 as f32) + tF * (8.0 as f32)) * (12.1 as f32));
      const eStr: f32 = emberPeak * emberGlow * pulse;
      const charMul: f32 = (1.0 as f32) - charZone * (0.86 as f32);

      let outR: f32 = r * charMul + eStr * (1.55 as f32);
      let outG: f32 = g * charMul + eStr * (0.58 as f32);
      let outB: f32 = b * charMul + eStr * (0.11 as f32);

      // Hot white filament core right at ignition edge
      const hotCore: f32 = emberPeak * emberPeak * emberGlow * (0.85 as f32);
      outR += hotCore * (0.95 as f32);
      outG += hotCore * (0.85 as f32);
      outB += hotCore * (0.55 as f32);

      const outA: f32 = clampf(Mathf.max(a * alphaMask, clampf(eStr * (0.65 as f32), 0.0, 1.0)), 0.0, 1.0);
      store<f32>(dst, Mathf.max(0.0, outR * outA + eStr * (0.45 as f32)));
      store<f32>(dst + 4, Mathf.max(0.0, outG * outA + eStr * (0.16 as f32)));
      store<f32>(dst + 8, Mathf.max(0.0, outB * outA + eStr * (0.02 as f32)));
      store<f32>(dst + 12, outA);
    }
  }
  return 0;
}
