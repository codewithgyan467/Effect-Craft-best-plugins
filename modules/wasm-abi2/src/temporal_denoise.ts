import {
  allocScratch,
  clampCoord,
  clampf,
  ec_set_temporal_frames,
  getNextFramePtr,
  getPrevFramePtr,
  lerpf,
  luma,
  paramF32
} from "../common/ec_abi2";

function computeMeanLuma(ptr: usize, width: i32, height: i32): f32 {
  if (ptr == 0 || width <= 0 || height <= 0) return 0.0;
  let sum: f32 = 0.0;
  let hits: i32 = 0;
  const stepX = width > 64 ? 4 : 1;
  const stepY = height > 64 ? 4 : 1;
  for (let y = 0; y < height; y += stepY) {
    const row = (y * width) as usize;
    for (let x = 0; x < width; x += stepX) {
      const p = ptr + ((row + (x as usize)) << 4);
      sum += luma(load<f32>(p), load<f32>(p + 4), load<f32>(p + 8));
      hits++;
    }
  }
  return hits > 0 ? sum / (hits as f32) : 0.0;
}

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  _time: f64,
  _scale: f64
): i32 {
  if (nparams < 6 || width <= 0 || height <= 0 || pixels <= 0) return 1;

  const strength = clampf(paramF32(params, 0) / (100.0 as f32), 0.0, 1.0);
  const motionThresh = clampf(paramF32(params, 1) / (100.0 as f32), 0.01, 1.0);
  const edgePreserve = clampf(paramF32(params, 2) / (100.0 as f32), 0.0, 1.0);
  const deflickerAmt = clampf(paramF32(params, 3) / (100.0 as f32), 0.0, 1.0);
  const chromaAmt = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 1.0);
  const mix = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.0);

  if (mix <= 0.0005 || (strength <= 0.0005 && deflickerAmt <= 0.0005)) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const frameBytes = (count as usize) << 4;
  const srcCopy = allocScratch(frameBytes);
  memory.copy(srcCopy, pxBase, frameBytes);

  const prevPtr = getPrevFramePtr();
  const nextPtr = getNextFramePtr();

  // Compute exposure deflicker gain factor comparing t against mean of (t-1, t, t+1)
  let deflickerGain: f32 = 1.0;
  if (deflickerAmt > 0.001 && (prevPtr != 0 || nextPtr != 0)) {
    const mCur = computeMeanLuma(srcCopy, width, height);
    let refSum = mCur;
    let refCount: f32 = 1.0;
    if (prevPtr != 0) {
      refSum += computeMeanLuma(prevPtr, width, height);
      refCount += 1.0;
    }
    if (nextPtr != 0) {
      refSum += computeMeanLuma(nextPtr, width, height);
      refCount += 1.0;
    }
    const targetM = refSum / refCount;
    if (mCur > 0.01) {
      const ratio = clampf(targetM / mCur, 0.72, 1.38);
      deflickerGain = lerpf(1.0, ratio, deflickerAmt);
    }
  }

  const invMotionDenom = (1.0 as f32) / Mathf.max(0.0002, motionThresh * motionThresh);
  const edgeSigmaSq = Mathf.max(0.0008, ((1.0 as f32) - edgePreserve * (0.9 as f32)) * (0.14 as f32));
  const invEdgeDenom = (1.0 as f32) / edgeSigmaSq;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = ((y * width + x) as usize) << 4;
      const dst = pxBase + idx;
      const curP = srcCopy + idx;

      const cR = load<f32>(curP) * deflickerGain;
      const cG = load<f32>(curP + 4) * deflickerGain;
      const cB = load<f32>(curP + 8) * deflickerGain;
      const cA = load<f32>(curP + 12);
      const cY = luma(cR, cG, cB);

      let accR = cR;
      let accG = cG;
      let accB = cB;
      let wSum: f32 = 1.0;

      // Temporal contribution from t-1 and t+1 gated by motion similarity
      if (prevPtr != 0 && strength > 0.001) {
        const pp = prevPtr + idx;
        const pR = load<f32>(pp);
        const pG = load<f32>(pp + 4);
        const pB = load<f32>(pp + 8);
        const dr = pR - cR;
        const dg = pG - cG;
        const db = pB - cB;
        const dSq = dr * dr + dg * dg + db * db;
        const w = strength * (1.25 as f32) * Mathf.exp(-dSq * invMotionDenom);
        accR += pR * w;
        accG += pG * w;
        accB += pB * w;
        wSum += w;
      }

      if (nextPtr != 0 && strength > 0.001) {
        const np = nextPtr + idx;
        const nR = load<f32>(np);
        const nG = load<f32>(np + 4);
        const nB = load<f32>(np + 8);
        const dr = nR - cR;
        const dg = nG - cG;
        const db = nB - cB;
        const dSq = dr * dr + dg * dg + db * db;
        const w = strength * (1.25 as f32) * Mathf.exp(-dSq * invMotionDenom);
        accR += nR * w;
        accG += nG * w;
        accB += nB * w;
        wSum += w;
      }

      // Spatial 3x3 bilateral pass removes remaining sensor grain while protecting sharp edges
      if (strength > 0.001) {
        const spWeightBase = strength * ((prevPtr == 0 && nextPtr == 0) ? (0.85 as f32) : (0.35 as f32));
        for (let oy = -1; oy <= 1; oy++) {
          const sy = clampCoord(y + oy, height);
          for (let ox = -1; ox <= 1; ox++) {
            if (ox == 0 && oy == 0) continue;
            const sx = clampCoord(x + ox, width);
            const sp = srcCopy + (((sy * width + sx) as usize) << 4);
            const sR = load<f32>(sp) * deflickerGain;
            const sG = load<f32>(sp + 4) * deflickerGain;
            const sB = load<f32>(sp + 8) * deflickerGain;
            const sY = luma(sR, sG, sB);
            const dy = sY - cY;
            const w = spWeightBase * Mathf.exp(-dy * dy * invEdgeDenom);
            accR += sR * w;
            accG += sG * w;
            accB += sB * w;
            wSum += w;
          }
        }
      }

      const invW = wSum > 1e-5 ? (1.0 as f32) / wSum : (1.0 as f32);
      const denR = accR * invW;
      const denG = accG * invW;
      const denB = accB * invW;

      // Separate luma & chroma weighting so chroma speckle cleans strongly even on detail edges
      const denY = luma(denR, denG, denB);
      const outY = lerpf(cY, denY, strength);
      const cCr = cR - cY;
      const cCb = cB - cY;
      const cCg = cG - cY;
      const dCr = denR - denY;
      const dCb = denB - denY;
      const dCg = denG - denY;

      const finalR = clampf(outY + lerpf(cCr, dCr, chromaAmt), 0.0, 64.0);
      const finalG = clampf(outY + lerpf(cCg, dCg, chromaAmt), 0.0, 64.0);
      const finalB = clampf(outY + lerpf(cCb, dCb, chromaAmt), 0.0, 64.0);

      store<f32>(dst, lerpf(load<f32>(curP), finalR, mix));
      store<f32>(dst + 4, lerpf(load<f32>(curP + 4), finalG, mix));
      store<f32>(dst + 8, lerpf(load<f32>(curP + 8), finalB, mix));
      store<f32>(dst + 12, cA);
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
