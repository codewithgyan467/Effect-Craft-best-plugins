// Shared EffectCraft WebAssembly ABI v1 runtime helpers (zero imports, deterministic).

export function ecAbort(_msg: usize, _file: usize, _line: u32, _col: u32): void {
  unreachable();
}

let hostBasePtr: usize = 0;
let hostAllocatedBytes: usize = 0;

export function ec_api_version(): i32 {
  return 1;
}

/**
 * Allocates an 8-byte aligned linear memory buffer for parameters + pixels.
 * Tracks the host allocation size so effects can safely place temporary scratch
 * buffers immediately above it.
 */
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

/**
 * Ensures `scratchBytes` of 16-byte aligned scratch memory immediately after
 * the host's parameter/pixel buffer.
 */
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
export function paramF32(paramsPtr: i32, idx: i32): f32 {
  return load<f64>((paramsPtr as usize) + ((idx as usize) << 3)) as f32;
}

@inline
export function paramF64(paramsPtr: i32, idx: i32): f64 {
  return load<f64>((paramsPtr as usize) + ((idx as usize) << 3));
}

@inline
export function clampf(v: f32, lo: f32, hi: f32): f32 {
  return v < lo ? lo : v > hi ? hi : v;
}

@inline
export function lerpf(a: f32, b: f32, t: f32): f32 {
  return a + (b - a) * t;
}

@inline
export function smoothstep(edge0: f32, edge1: f32, x: f32): f32 {
  const span = edge1 - edge0;
  if (Mathf.abs(span) < 1e-6) return x >= edge1 ? 1.0 : 0.0;
  const t = clampf((x - edge0) / span, 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

@inline
export function fractf(x: f32): f32 {
  return x - Mathf.floor(x);
}

@inline
export function luma(r: f32, g: f32, b: f32): f32 {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

@inline
export function hash21(x: f32, y: f32, seed: f32): f32 {
  const p = Mathf.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return fractf(p);
}

@inline
export function clampCoord(v: i32, maxVal: i32): i32 {
  return v < 0 ? 0 : v >= maxVal ? maxVal - 1 : v;
}

/**
 * Samples premultiplied RGBA f32 pixel from `srcBase` with clamped bilinear interpolation.
 * Writes result into the 4-float scratch slot at `outPtr` (16 bytes).
 */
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
  const itx: f32 = 1.0 - tx;
  const ity: f32 = 1.0 - ty;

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
      load<f32>(p00 + c) * w00 +
      load<f32>(p10 + c) * w10 +
      load<f32>(p01 + c) * w01 +
      load<f32>(p11 + c) * w11;
    store<f32>(outPtr + c, val);
  }
}

/**
 * Bidirectional 1D exponential blur on an RGB f32 buffer (12 bytes per pixel: R, G, B).
 */
export function expBlurRGB(
  buf: usize,
  width: i32,
  height: i32,
  radiusX: f32,
  radiusY: f32
): void {
  const rowStride = (width as usize) * 12;

  if (radiusX > 0.25 && width > 1) {
    const decayX = Mathf.exp(-2.2 / radiusX);
    const keepX: f32 = 1.0 - decayX;
    for (let y = 0; y < height; y++) {
      const row = buf + (y as usize) * rowStride;
      let ar = load<f32>(row);
      let ag = load<f32>(row + 4);
      let ab = load<f32>(row + 8);
      for (let x = 1; x < width; x++) {
        const p = row + (x as usize) * 12;
        ar = load<f32>(p) * keepX + ar * decayX;
        ag = load<f32>(p + 4) * keepX + ag * decayX;
        ab = load<f32>(p + 8) * keepX + ab * decayX;
        store<f32>(p, ar);
        store<f32>(p + 4, ag);
        store<f32>(p + 8, ab);
      }
      const last = row + ((width - 1) as usize) * 12;
      ar = load<f32>(last);
      ag = load<f32>(last + 4);
      ab = load<f32>(last + 8);
      for (let x = width - 2; x >= 0; x--) {
        const p = row + (x as usize) * 12;
        ar = load<f32>(p) * keepX + ar * decayX;
        ag = load<f32>(p + 4) * keepX + ag * decayX;
        ab = load<f32>(p + 8) * keepX + ab * decayX;
        store<f32>(p, 0.5 * (load<f32>(p) + ar));
        store<f32>(p + 4, 0.5 * (load<f32>(p + 4) + ag));
        store<f32>(p + 8, 0.5 * (load<f32>(p + 8) + ab));
      }
    }
  }

  if (radiusY > 0.25 && height > 1) {
    const decayY = Mathf.exp(-2.2 / radiusY);
    const keepY: f32 = 1.0 - decayY;
    for (let x = 0; x < width; x++) {
      const col = buf + (x as usize) * 12;
      let ar = load<f32>(col);
      let ag = load<f32>(col + 4);
      let ab = load<f32>(col + 8);
      for (let y = 1; y < height; y++) {
        const p = col + (y as usize) * rowStride;
        ar = load<f32>(p) * keepY + ar * decayY;
        ag = load<f32>(p + 4) * keepY + ag * decayY;
        ab = load<f32>(p + 8) * keepY + ab * decayY;
        store<f32>(p, ar);
        store<f32>(p + 4, ag);
        store<f32>(p + 8, ab);
      }
      const last = col + ((height - 1) as usize) * rowStride;
      ar = load<f32>(last);
      ag = load<f32>(last + 4);
      ab = load<f32>(last + 8);
      for (let y = height - 2; y >= 0; y--) {
        const p = col + (y as usize) * rowStride;
        ar = load<f32>(p) * keepY + ar * decayY;
        ag = load<f32>(p + 4) * keepY + ag * decayY;
        ab = load<f32>(p + 8) * keepY + ab * decayY;
        store<f32>(p, 0.5 * (load<f32>(p) + ar));
        store<f32>(p + 4, 0.5 * (load<f32>(p + 4) + ag));
        store<f32>(p + 8, 0.5 * (load<f32>(p + 8) + ab));
      }
    }
  }
}
