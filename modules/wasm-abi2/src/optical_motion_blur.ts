import {
  allocScratch,
  clampf,
  ec_set_temporal_frames,
  getNextFramePtr,
  getPrevFramePtr,
  lerpf,
  loadLumaAt,
  luma,
  paramF32,
  sampleBilinear
} from "../common/ec_abi2";

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  time: f64,
  scale: f64
): i32 {
  if (nparams < 6 || width <= 0 || height <= 0 || pixels <= 0) return 1;

  const shutterScale = clampf(paramF32(params, 0) / (180.0 as f32), 0.0, 2.0);
  const sensitivity = clampf(paramF32(params, 1) / (100.0 as f32), 0.1, 3.0);
  const maxBlurPx = clampf(paramF32(params, 2) * clampf(scale as f32, 0.25, 4.0), 1.0, 120.0);
  const edgePreserve = clampf(paramF32(params, 3) / (100.0 as f32), 0.0, 1.0);
  const samples = Mathf.max(4.0, Mathf.min(24.0, Mathf.round(paramF32(params, 4)))) as i32;
  const mix = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.0);

  if (mix <= 0.0005 || shutterScale <= 0.0005) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const frameBytes = (count as usize) << 4;
  const scratch = allocScratch(frameBytes + 16);
  const srcCopy = scratch;
  const sampleOut = scratch + frameBytes;
  memory.copy(srcCopy, pxBase, frameBytes);

  const prevPtr = getPrevFramePtr();
  const nextPtr = getNextFramePtr();
  const hasTemporal = prevPtr != 0 || nextPtr != 0;

  const invSamples = (1.0 as f32) / (samples as f32);
  const halfSpan = ((samples - 1) as f32) * (0.5 as f32);
  const flowScale = (14.0 as f32) * sensitivity * shutterScale;
  const cxMid = (width as f32) * (0.5 as f32);
  const cyMid = (height as f32) * (0.5 as f32);
  const timeSeed = (time as f32) * (0.37 as f32);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const dstPtr = pxBase + ((idx as usize) << 4);
      const centerPtr = srcCopy + ((idx as usize) << 4);
      const cR = load<f32>(centerPtr);
      const cG = load<f32>(centerPtr + 4);
      const cB = load<f32>(centerPtr + 8);
      const cA = load<f32>(centerPtr + 12);
      const cY = luma(cR, cG, cB);

      let vx: f32 = 0.0;
      let vy: f32 = 0.0;

      if (hasTemporal) {
        // Multi-scale 3x3 Lucas-Kanade gradient flow solver across (t-1 .. t .. t+1)
        let sumIx2: f32 = 0.0;
        let sumIy2: f32 = 0.0;
        let sumIxy: f32 = 0.0;
        let sumIxt: f32 = 0.0;
        let sumIyt: f32 = 0.0;

        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const sx = x + ox * 2;
            const sy = y + oy * 2;
            const ix = (loadLumaAt(srcCopy, width, height, sx + 1, sy) - loadLumaAt(srcCopy, width, height, sx - 1, sy)) * (0.5 as f32);
            const iy = (loadLumaAt(srcCopy, width, height, sx, sy + 1) - loadLumaAt(srcCopy, width, height, sx, sy - 1)) * (0.5 as f32);

            const curY = loadLumaAt(srcCopy, width, height, sx, sy);
            const pY = prevPtr != 0 ? loadLumaAt(prevPtr, width, height, sx, sy) : curY;
            const nY = nextPtr != 0 ? loadLumaAt(nextPtr, width, height, sx, sy) : curY;
            const it = (prevPtr != 0 && nextPtr != 0)
              ? (nY - pY) * (0.5 as f32)
              : (nextPtr != 0 ? (nY - curY) : (curY - pY));

            sumIx2 += ix * ix;
            sumIy2 += iy * iy;
            sumIxy += ix * iy;
            sumIxt += ix * it;
            sumIyt += iy * it;
          }
        }

        const reg: f32 = 0.0025;
        const a11 = sumIx2 + reg;
        const a22 = sumIy2 + reg;
        const det = a11 * a22 - sumIxy * sumIxy;
        if (Mathf.abs(det) > 1e-6) {
          vx = (-sumIxt * a22 + sumIyt * sumIxy) / det;
          vy = (sumIxt * sumIxy - sumIyt * a11) / det;
        }
        vx *= flowScale;
        vy *= flowScale;
      } else {
        // Graceful single-frame edge-tangent fallback when no neighboring frames exist
        const ix = (loadLumaAt(srcCopy, width, height, x + 1, y) - loadLumaAt(srcCopy, width, height, x - 1, y)) * (0.5 as f32);
        const iy = (loadLumaAt(srcCopy, width, height, x, y + 1) - loadLumaAt(srcCopy, width, height, x, y - 1)) * (0.5 as f32);
        const dx = ((x as f32) - cxMid) / Mathf.max(1.0, cxMid);
        const dy = ((y as f32) - cyMid) / Mathf.max(1.0, cyMid);
        vx = (-iy * (6.0 as f32) + dx * (3.5 as f32) * (0.6 as f32 + 0.4 as f32 * Mathf.sin(timeSeed))) * sensitivity * shutterScale;
        vy = (ix * (6.0 as f32) + dy * (3.5 as f32) * (0.6 as f32 + 0.4 as f32 * Mathf.cos(timeSeed))) * sensitivity * shutterScale;
      }

      const mag = Mathf.sqrt(vx * vx + vy * vy);
      if (mag > maxBlurPx && mag > 1e-5) {
        const s = maxBlurPx / mag;
        vx *= s;
        vy *= s;
      }

      if (mag < 0.15) {
        store<f32>(dstPtr, cR);
        store<f32>(dstPtr + 4, cG);
        store<f32>(dstPtr + 8, cB);
        store<f32>(dstPtr + 12, cA);
        continue;
      }

      let accR: f32 = 0.0;
      let accG: f32 = 0.0;
      let accB: f32 = 0.0;
      let accA: f32 = 0.0;
      let wSum: f32 = 0.0;
      const edgeTightness = (4.0 as f32) + edgePreserve * (22.0 as f32);

      for (let s = 0; s < samples; s++) {
        const tNorm = ((s as f32) - halfSpan) * invSamples;
        sampleBilinear(srcCopy, width, height, (x as f32) + vx * tNorm, (y as f32) + vy * tNorm, sampleOut);
        const sR = load<f32>(sampleOut);
        const sG = load<f32>(sampleOut + 4);
        const sB = load<f32>(sampleOut + 8);
        const sA = load<f32>(sampleOut + 12);
        const sY = luma(sR, sG, sB);
        const diffY = Mathf.abs(sY - cY);
        const w = edgePreserve > 0.01 ? Mathf.exp(-diffY * diffY * edgeTightness) : (1.0 as f32);
        accR += sR * w;
        accG += sG * w;
        accB += sB * w;
        accA += sA * w;
        wSum += w;
      }

      const normW = wSum > 1e-5 ? (1.0 as f32) / wSum : (1.0 as f32);
      const bR = accR * normW;
      const bG = accG * normW;
      const bB = accB * normW;
      const bA = accA * normW;

      store<f32>(dstPtr, lerpf(cR, bR, mix));
      store<f32>(dstPtr + 4, lerpf(cG, bG, mix));
      store<f32>(dstPtr + 8, lerpf(cB, bB, mix));
      store<f32>(dstPtr + 12, lerpf(cA, bA, mix));
    }
  }

  return 0;
}

export function ec_render_temporal(
  prevPixels: i32,
  curPixels: i32,
  nextPixels: i32,
  outPixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  time: f64,
  scale: f64
): i32 {
  if (width <= 0 || height <= 0 || curPixels <= 0) return 1;
  const targetPtr = outPixels > 0 ? outPixels : curPixels;
  if (targetPtr != curPixels) {
    memory.copy(targetPtr as usize, curPixels as usize, ((width * height) as usize) << 4);
  }
  ec_set_temporal_frames(prevPixels, nextPixels, 1.0 / 30.0);
  const rc = ec_render(targetPtr, width, height, params, nparams, time, scale);
  ec_set_temporal_frames(0, 0, 1.0 / 30.0);
  return rc;
}
