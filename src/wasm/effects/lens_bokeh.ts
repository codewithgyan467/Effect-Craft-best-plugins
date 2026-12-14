import {
  allocScratch,
  clampCoord,
  clampf,
  lerpf,
  luma,
  paramF32,
  smoothstep
} from "../common/ec_abi";

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  _time: f64,
  scale: f64
): i32 {
  if (nparams < 7 || width <= 0 || height <= 0) return 1;

  const radius = Mathf.max(0.0, paramF32(params, 0) * clampf(scale as f32, 0.25, 4.0));
  const bladeMode = Mathf.round(paramF32(params, 1)) as i32;
  const rotRad = paramF32(params, 2) * (3.1415927 as f32) / (180.0 as f32);
  const boost = Mathf.max(0.0, paramF32(params, 3) / (100.0 as f32));
  const threshold = clampf(paramF32(params, 4) / (100.0 as f32), 0.1, 0.99);
  const focusY = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.0);
  const mix = clampf(paramF32(params, 6) / (100.0 as f32), 0.0, 1.0);

  if (radius <= 0.25 || mix <= 0.0005) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const frameBytes = (count as usize) << 4;
  // Hold copy + per-pixel specular energy weight + 32x2 kernel sample offset table
  const TAPS: i32 = 28;
  const scratch = allocScratch(frameBytes + (count as usize) * 4 + (TAPS as usize) * 8);
  const srcCopy = scratch;
  const weightBuf = scratch + frameBytes;
  const tapBuf = weightBuf + (count as usize) * 4;
  memory.copy(srcCopy, pxBase, frameBytes);

  // Pass 1: Precompute per-pixel specular weight boost so bright points bloom into iris discs
  for (let i = 0; i < count; i++) {
    const p = srcCopy + ((i as usize) << 4);
    const a = load<f32>(p + 12);
    if (a <= 1e-5) {
      store<f32>(weightBuf + ((i as usize) << 2), 1.0);
      continue;
    }
    const y = luma(load<f32>(p) / a, load<f32>(p + 4) / a, load<f32>(p + 8) / a);
    const m = smoothstep(threshold - (0.1 as f32), threshold + (0.14 as f32), y);
    const w = (1.0 as f32) + boost * m * ((1.5 as f32) + (y - threshold) * (2.5 as f32));
    store<f32>(weightBuf + ((i as usize) << 2), w);
  }

  // Pass 2: Precompute uniform sunflower/Fibonacci disc samples shaped into regular N-gon iris
  const sides: f32 = bladeMode === 1 ? 6.0 : bladeMode === 2 ? 8.0 : 0.0;
  const sectAng: f32 = sides > 0.0 ? (6.2831853 as f32) / sides : 1.0;
  const halfSect: f32 = sectAng * (0.5 as f32);
  const goldenAng: f32 = 2.3999632 as f32;
  const cosHalf: f32 = sides > 0.0 ? Mathf.cos(halfSect) : 1.0;

  for (let k = 0; k < TAPS; k++) {
    const frac = (((k as f32) + (0.5 as f32)) / (TAPS as f32));
    let r = Mathf.sqrt(frac);
    const th = (k as f32) * goldenAng + rotRad;
    if (sides > 0.0) {
      const localA = th - Mathf.floor(th / sectAng) * sectAng - halfSect;
      r *= cosHalf / Mathf.max(0.25, Mathf.cos(localA));
    }
    const tp = tapBuf + ((k as usize) << 3);
    store<f32>(tp, Mathf.cos(th) * r);
    store<f32>(tp + 4, Mathf.sin(th) * r);
  }

  const hF = Mathf.max(1.0, height as f32);

  // Pass 3: Tilt-shift modulated bokeh disc gather
  for (let y = 0; y < height; y++) {
    const ny = ((y as f32) + (0.5 as f32)) / hF;
    const distFocus = Mathf.abs(ny - focusY);
    const planeBlur = (0.18 as f32) + (0.82 as f32) * smoothstep(0.06, 0.34, distFocus);
    const localRad = radius * planeBlur;

    for (let x = 0; x < width; x++) {
      const dst = pxBase + (((y * width + x) as usize) << 4);
      const origR = load<f32>(srcCopy + (((y * width + x) as usize) << 4));
      const origG = load<f32>(srcCopy + (((y * width + x) as usize) << 4) + 4);
      const origB = load<f32>(srcCopy + (((y * width + x) as usize) << 4) + 8);
      const origA = load<f32>(srcCopy + (((y * width + x) as usize) << 4) + 12);

      let accR: f32 = 0.0;
      let accG: f32 = 0.0;
      let accB: f32 = 0.0;
      let accA: f32 = 0.0;
      let wSum: f32 = 0.0;

      for (let k = 0; k < TAPS; k++) {
        const tp = tapBuf + ((k as usize) << 3);
        const sx = clampCoord(Mathf.round((x as f32) + load<f32>(tp) * localRad) as i32, width);
        const sy = clampCoord(Mathf.round((y as f32) + load<f32>(tp + 4) * localRad) as i32, height);
        const si = sy * width + sx;
        const sp = srcCopy + ((si as usize) << 4);
        const sw = load<f32>(weightBuf + ((si as usize) << 2));
        accR += load<f32>(sp) * sw;
        accG += load<f32>(sp + 4) * sw;
        accB += load<f32>(sp + 8) * sw;
        accA += load<f32>(sp + 12);
        wSum += sw;
      }

      const invW = (1.0 as f32) / Mathf.max(0.0001, wSum);
      const outR = clampf(accR * invW, 0.0, 2.0);
      const outG = clampf(accG * invW, 0.0, 2.0);
      const outB = clampf(accB * invW, 0.0, 2.0);
      const outA = clampf(accA / (TAPS as f32), 0.0, 1.0);

      store<f32>(dst, lerpf(origR, outR, mix));
      store<f32>(dst + 4, lerpf(origG, outG, mix));
      store<f32>(dst + 8, lerpf(origB, outB, mix));
      store<f32>(dst + 12, clampf(lerpf(origA, outA, mix), 0.0, 1.0));
    }
  }
  return 0;
}
