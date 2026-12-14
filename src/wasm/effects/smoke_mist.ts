import { clampf, lerpf, luma, paramF32, smoothstep } from "../common/ec_abi";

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
    sum += vnoise(x * freq, y * freq, seed + o * 67) * amp;
    amp *= 0.5;
    freq *= 2.02;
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
  if (nparams < 11 || width <= 0 || height <= 0) return 1;

  const mode = Mathf.round(paramF32(params, 0)) as i32;
  const density = clampf(paramF32(params, 1) / (100.0 as f32), 0.0, 2.0);
  const sc = Mathf.max(0.1, paramF32(params, 2) / (25.0 as f32));
  const speed = clampf(paramF32(params, 3) / (40.0 as f32), 0.0, 4.0);
  const windRad = paramF32(params, 4) * ((3.14159265 as f32) / (180.0 as f32));
  const tR = clampf(paramF32(params, 5), 0.0, 1.0);
  const tG = clampf(paramF32(params, 6), 0.0, 1.0);
  const tB = clampf(paramF32(params, 7), 0.0, 1.0);
  const hWrap = clampf(paramF32(params, 9) / (100.0 as f32), 0.0, 1.0);
  const mix = clampf(paramF32(params, 10) / (100.0 as f32), 0.0, 1.0);

  if (density <= 0.001 || mix <= 0.001) return 0;

  const pxBase = pixels as usize;
  const wF = width as f32;
  const hF = height as f32;
  const aspect = wF / Mathf.max(1.0, hF);
  const tF = (time as f32) * speed + (1.2 as f32);
  const wx = Mathf.cos(windRad) * tF * (0.45 as f32);
  const wy = Mathf.sin(windRad) * tF * (0.45 as f32) - tF * (0.38 as f32);

  for (let y = 0; y < height; y++) {
    const v = ((y as f32) + (0.5 as f32)) / hF;
    for (let x = 0; x < width; x++) {
      const u = ((x as f32) + (0.5 as f32)) / wF;
      const sx = u * sc * aspect - wx;
      const sy = v * sc - wy;

      // Curl-like coordinate warp for billowing smoke plumes
      const qx = fbm(sx, sy, 311);
      const qy = fbm(sx + (4.2 as f32), sy + (1.7 as f32), 419);
      const f = fbm(sx + (qx - (0.5 as f32)) * (1.8 as f32), sy + (qy - (0.5 as f32)) * (1.8 as f32), 523);

      let env: f32 = 1.0;
      if (mode === 0) {
        // Rising central plume with organic sway
        const centerDrift = (0.5 as f32) + (qy - (0.5 as f32)) * (0.28 as f32);
        const coneWidth = lerpf(0.45, 0.14, v);
        const xMask: f32 = (1.0 as f32) - smoothstep(coneWidth * (0.35 as f32), coneWidth, Mathf.abs(u - centerDrift));
        const yMask: f32 = smoothstep(0.05, 0.78, v) * ((1.0 as f32) - smoothstep(0.92, 1.0, v) * (0.25 as f32));
        env = xMask * yMask;
      } else if (mode === 1) {
        // Ground fog pooled in lower 45%
        env = smoothstep(0.38, 0.94, v);
      } else {
        // Ambient rolling mist
        env = 0.75;
      }

      const wisp = smoothstep(0.28, 0.84, f) * env;
      const alphaSmoke = clampf(wisp * density, 0.0, 0.95) * mix;
      if (alphaSmoke <= 0.001) continue;

      const dst = pxBase + (((y * width + x) as usize) << 4);
      const origR = load<f32>(dst);
      const origG = load<f32>(dst + 4);
      const origB = load<f32>(dst + 8);
      const origA = load<f32>(dst + 12);

      // Modulate smoke brightness slightly with underlying light highlights
      const sceneLum = luma(origR, origG, origB);
      const lightBleed = lerpf(1.0, 0.72 + clampf(sceneLum, 0.0, 1.5) * (0.65 as f32), hWrap);
      const sR: f32 = tR * lightBleed * ((0.85 as f32) + (0.30 as f32) * qx);
      const sG: f32 = tG * lightBleed * ((0.85 as f32) + (0.30 as f32) * qx);
      const sB: f32 = tB * lightBleed * ((0.85 as f32) + (0.30 as f32) * qx);

      // Soft volumetric screen/over blend
      const outR = lerpf(origR, sR + origR * (0.35 as f32), alphaSmoke);
      const outG = lerpf(origG, sG + origG * (0.35 as f32), alphaSmoke);
      const outB = lerpf(origB, sB + origB * (0.35 as f32), alphaSmoke);
      store<f32>(dst, Mathf.max(0.0, outR));
      store<f32>(dst + 4, Mathf.max(0.0, outG));
      store<f32>(dst + 8, Mathf.max(0.0, outB));
      store<f32>(dst + 12, clampf(origA + alphaSmoke * ((1.0 as f32) - origA), 0.0, 1.0));
    }
  }
  return 0;
}
