// Shared EffectCraft WebAssembly ABI v2 runtime helpers (zero imports, deterministic).
// Supports multi-frame temporal sampling (t-1, t, t+1) with graceful single-frame fallback.

export function ecAbort(_msg: usize, _file: usize, _line: u32, _col: u32): void {
  unreachable();
}

let hostBasePtr: usize = 0;
let hostAllocatedBytes: usize = 0;
let temporalPrevPtr: usize = 0;
let temporalNextPtr: usize = 0;
let temporalFrameStepSec: f64 = 1.0 / 30.0;

export function ec_api_version(): i32 {
  return 2;
}

export function ec_set_temporal_frames(prevPtr: i32, nextPtr: i32, frameStepSec: f64): void {
  temporalPrevPtr = prevPtr > 0 ? (prevPtr as usize) : 0;
  temporalNextPtr = nextPtr > 0 ? (nextPtr as usize) : 0;
  temporalFrameStepSec = frameStepSec > 1e-5 ? frameStepSec : 1.0 / 30.0;
}

export function getPrevFramePtr(): usize {
  return temporalPrevPtr;
}

export function getNextFramePtr(): usize {
  return temporalNextPtr;
}

export function getFrameStepSec(): f64 {
  return temporalFrameStepSec;
}

export function ec_alloc(bytes: i32): i32 {
  const base: usize = (__heap_base + 7) & ~7;
  const need: usize = bytes > 0 ? (bytes as usize) : 0;
  hostBasePtr = base;
  hostAllocatedBytes = need;
  const target: usize = base + need;
  const curBytes: usize = (memory.size() as usize) << 16;
  if (target > curBytes) {
    const pages: i32 = ((target - curBytes + 65535) >> 16) as i32;
    memory.grow(pages);
  }
  return base as i32;
}

export function allocScratch(scratchBytes: usize): usize {
  const start: usize = (hostBasePtr + hostAllocatedBytes + 15) & ~15;
  const target: usize = start + scratchBytes;
  const curBytes: usize = (memory.size() as usize) << 16;
  if (target > curBytes) {
    const pages: i32 = ((target - curBytes + 65535) >> 16) as i32;
    memory.grow(pages);
  }
  return start;
}

@inline
export function safeFinite(v: f32, fallback: f32 = 0.0): f32 {
  return !isNaN<f32>(v) && isFinite<f32>(v) ? v : fallback;
}

@inline
export function paramF32(paramsPtr: i32, idx: i32): f32 {
  if (paramsPtr <= 0 || idx < 0) return 0.0;
  const v = load<f64>((paramsPtr as usize) + ((idx as usize) << 3)) as f32;
  return safeFinite(v, 0.0);
}

@inline
export function clampf(v: f32, lo: f32, hi: f32): f32 {
  const fv = safeFinite(v, lo);
  return fv < lo ? lo : fv > hi ? hi : fv;
}

@inline
export function lerpf(a: f32, b: f32, t: f32): f32 {
  return a + (b - a) * t;
}

@inline
export function luma(r: f32, g: f32, b: f32): f32 {
  return (0.2126 as f32) * r + (0.7152 as f32) * g + (0.0722 as f32) * b;
}

@inline
export function fractf(x: f32): f32 {
  return x - Mathf.floor(x);
}

@inline
export function hash21(x: f32, y: f32, seed: f32): f32 {
  const p = Mathf.sin(x * (127.1 as f32) + y * (311.7 as f32) + seed * (74.7 as f32)) * (43758.5453 as f32);
  return fractf(p);
}

@inline
export function clampCoord(v: i32, maxVal: i32): i32 {
  return v < 0 ? 0 : v >= maxVal ? maxVal - 1 : v;
}

@inline
export function loadLumaAt(base: usize, width: i32, height: i32, x: i32, y: i32): f32 {
  if (base == 0 || width <= 0 || height <= 0) return 0.0;
  const cx = clampCoord(x, width);
  const cy = clampCoord(y, height);
  const p = base + (((cy * width + cx) as usize) << 4);
  return luma(
    safeFinite(load<f32>(p), 0.0),
    safeFinite(load<f32>(p + 4), 0.0),
    safeFinite(load<f32>(p + 8), 0.0)
  );
}

export function sampleBilinear(
  srcBase: usize,
  width: i32,
  height: i32,
  fx: f32,
  fy: f32,
  outPtr: usize
): void {
  const maxX = (width - 1) as f32;
  const maxY = (height - 1) as f32;
  const cx = clampf(fx, 0.0, maxX);
  const cy = clampf(fy, 0.0, maxY);
  const x0 = Mathf.floor(cx) as i32;
  const y0 = Mathf.floor(cy) as i32;
  const x1 = x0 + 1 < width ? x0 + 1 : x0;
  const y1 = y0 + 1 < height ? y0 + 1 : y0;
  const tx = cx - (x0 as f32);
  const ty = cy - (y0 as f32);
  const itx: f32 = (1.0 as f32) - tx;
  const ity: f32 = (1.0 as f32) - ty;

  const stride = (width as usize) << 4;
  const p00 = srcBase + (y0 as usize) * stride + ((x0 as usize) << 4);
  const p10 = srcBase + (y0 as usize) * stride + ((x1 as usize) << 4);
  const p01 = srcBase + (y1 as usize) * stride + ((x0 as usize) << 4);
  const p11 = srcBase + (y1 as usize) * stride + ((x1 as usize) << 4);

  const w00 = itx * ity;
  const w10 = tx * ity;
  const w01 = itx * ty;
  const w11 = tx * ty;

  for (let c: usize = 0; c < 16; c += 4) {
    const val =
      safeFinite(load<f32>(p00 + c), 0.0) * w00 +
      safeFinite(load<f32>(p10 + c), 0.0) * w10 +
      safeFinite(load<f32>(p01 + c), 0.0) * w01 +
      safeFinite(load<f32>(p11 + c), 0.0) * w11;
    store<f32>(outPtr + c, clampf(val, 0.0, 64.0));
  }
}
