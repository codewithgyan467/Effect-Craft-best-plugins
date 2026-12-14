import {
  allocScratch,
  clampCoord,
  clampf,
  hash21,
  lerpf,
  luma,
  paramF32
} from "../common/ec_abi";

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  time: f64,
  scale: f64
): i32 {
  if (nparams < 6 || width <= 0 || height <= 0) return 1;

  const sc = scale as f32;
  const amount = clampf(paramF32(params, 0) / 100.0, 0.0, 1.0);
  const blockH = Mathf.max(2.0, paramF32(params, 1) * sc) as i32;
  const smearAmt = clampf(paramF32(params, 2) / 100.0, 0.0, 1.0);
  const rgbSplit = Mathf.max(0.0, paramF32(params, 3) * sc);
  const speed = Mathf.max(0.0, paramF32(params, 4));
  const seed = paramF32(params, 5);

  if (amount <= 0.001 && smearAmt <= 0.001) return 0;

  const pxBase = pixels as usize;
  const frameBytes = ((width as usize) * (height as usize)) << 4;
  const scratch = allocScratch(frameBytes);
  memory.copy(scratch, pxBase, frameBytes);

  const tick = Mathf.floor((time as f32) * speed) + seed * 1.37;
  const maxShift = (width as f32) * 0.16 * amount;
  const sliceW = Math.max(8, width >> 3);

  // Pass 1: Horizontal block displacement + channel split
  for (let y = 0; y < height; y++) {
    const rowBand = (y / blockH) as i32;
    const bandProb = hash21(rowBand as f32, 3.0, tick);
    const activeBand = bandProb > 1.0 - amount * 0.65;
    const bandShift = activeBand ? (hash21(rowBand as f32, 9.0, tick) - 0.5) * 2.0 * maxShift : 0.0;
    const fineLine = hash21(y as f32, 17.0, tick) > 0.92 ? (hash21(y as f32, 31.0, tick) - 0.5) * maxShift * 0.6 : 0.0;

    const srcRow = scratch + ((y * width) as usize) * 16;
    const dstRow = pxBase + ((y * width) as usize) * 16;

    for (let x = 0; x < width; x++) {
      const colBand = (x / sliceW) as i32;
      const cellGate = hash21(colBand as f32, rowBand as f32, tick + 5.0);
      const cellShift = cellGate > 1.0 - amount * 0.35 ? (cellGate - 0.5) * maxShift * 0.5 : 0.0;

      const shift = Mathf.round(bandShift + fineLine + cellShift) as i32;
      const splitPx = activeBand ? (Mathf.round(rgbSplit * (0.4 + 0.6 * bandProb)) as i32) : (Mathf.round(rgbSplit * 0.25) as i32);

      const xr = clampCoord(x + shift + splitPx, width);
      const xg = clampCoord(x + shift, width);
      const xb = clampCoord(x + shift - splitPx, width);

      const pr = srcRow + ((xr as usize) << 4);
      const pg = srcRow + ((xg as usize) << 4);
      const pb = srcRow + ((xb as usize) << 4);
      const pd = dstRow + ((x as usize) << 4);

      let rr = load<f32>(pr);
      let gg = load<f32>(pg + 4);
      let bb = load<f32>(pb + 8);
      const aa = load<f32>(pg + 12);

      // Subtle quantized bit-crush inside glitched bands
      if (activeBand && amount > 0.25) {
        const levels: f32 = 8.0 + (1.0 - amount) * 16.0;
        rr = Mathf.floor(rr * levels) / levels;
        gg = Mathf.floor(gg * levels) / levels;
        bb = Mathf.floor(bb * levels) / levels;
      }

      store<f32>(pd, rr);
      store<f32>(pd + 4, gg);
      store<f32>(pd + 8, bb);
      store<f32>(pd + 12, aa);
    }
  }

  // Pass 2: Directional horizontal pixel-sort smear on bright pixels
  if (smearAmt > 0.01) {
    const decay = lerpf(0.65, 0.96, smearAmt);
    const thresh: f32 = 0.52 - smearAmt * 0.22;
    for (let y = 0; y < height; y++) {
      const row = pxBase + ((y * width) as usize) * 16;
      const rowNoise = hash21(y as f32, 41.0, tick);
      if (rowNoise < 0.35) continue;

      let ar: f32 = load<f32>(row);
      let ag: f32 = load<f32>(row + 4);
      let ab: f32 = load<f32>(row + 8);
      for (let x = 0; x < width; x++) {
        const p = row + ((x as usize) << 4);
        const r = load<f32>(p);
        const g = load<f32>(p + 4);
        const b = load<f32>(p + 8);
        const a = load<f32>(p + 12);
        const lum = a > 1e-4 ? luma(r, g, b) / a : 0.0;
        if (lum > thresh) {
          ar = lerpf(r, ar, decay);
          ag = lerpf(g, ag, decay);
          ab = lerpf(b, ab, decay);
          store<f32>(p, ar);
          store<f32>(p + 4, ag);
          store<f32>(p + 8, ab);
        } else {
          ar *= 0.72;
          ag *= 0.72;
          ab *= 0.72;
        }
      }
    }
  }
  return 0;
}
