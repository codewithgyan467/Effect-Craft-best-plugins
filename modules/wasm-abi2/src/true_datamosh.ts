import {
  allocScratch,
  clampCoord,
  clampf,
  ec_set_temporal_frames,
  getPrevFramePtr,
  hash21,
  lerpf,
  loadLumaAt,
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

  const intensity = clampf(paramF32(params, 0) / (100.0 as f32), 0.0, 1.0);
  const blockSize = Mathf.max(4.0, Mathf.min(64.0, Mathf.round(paramF32(params, 1) * clampf(scale as f32, 0.25, 4.0)))) as i32;
  const vecScale = clampf(paramF32(params, 2) / (100.0 as f32), 0.1, 4.0);
  const freezeHold = clampf(paramF32(params, 3) / (100.0 as f32), 0.0, 1.0);
  const chromaDrift = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 1.0);
  const mix = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.0);

  if (mix <= 0.0005 || intensity <= 0.0005) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const frameBytes = (count as usize) << 4;
  const cols = Mathf.max(1.0, Mathf.ceil((width as f32) / (blockSize as f32))) as i32;
  const rows = Mathf.max(1.0, Mathf.ceil((height as f32) / (blockSize as f32))) as i32;
  const vecBytes = ((cols * rows) as usize) << 3; // f32 dx, dy per macroblock

  const scratch = allocScratch(frameBytes + vecBytes + 32);
  const srcCopy = scratch;
  const vecBuf = scratch + frameBytes;
  const sampMain = vecBuf + vecBytes;
  const sampChroma = sampMain + 16;
  memory.copy(srcCopy, pxBase, frameBytes);

  const prevPtr = getPrevFramePtr();
  const refFrame = prevPtr != 0 ? prevPtr : srcCopy;
  const frameSeed = Mathf.floor((time as f32) * (30.0 as f32));

  // Step 1: Block matching motion estimation between t-1 and t (deterministic seeded fallback if prev absent)
  for (let by = 0; by < rows; by++) {
    const cy = clampCoord(by * blockSize + (blockSize >> 1), height);
    for (let bx = 0; bx < cols; bx++) {
      const cx = clampCoord(bx * blockSize + (blockSize >> 1), width);
      const vp = vecBuf + (((by * cols + bx) as usize) << 3);

      let bestDx: f32 = 0.0;
      let bestDy: f32 = 0.0;

      if (prevPtr != 0) {
        const curY0 = loadLumaAt(srcCopy, width, height, cx, cy);
        const curY1 = loadLumaAt(srcCopy, width, height, cx + 2, cy);
        const curY2 = loadLumaAt(srcCopy, width, height, cx, cy + 2);
        let bestErr: f32 = 99999.0;

        for (let sy = -6; sy <= 6; sy += 2) {
          for (let sx = -6; sx <= 6; sx += 2) {
            const e0 = Mathf.abs(loadLumaAt(prevPtr, width, height, cx + sx, cy + sy) - curY0);
            const e1 = Mathf.abs(loadLumaAt(prevPtr, width, height, cx + sx + 2, cy + sy) - curY1);
            const e2 = Mathf.abs(loadLumaAt(prevPtr, width, height, cx + sx, cy + sy + 2) - curY2);
            const err = e0 + e1 + e2;
            if (err < bestErr) {
              bestErr = err;
              bestDx = sx as f32;
              bestDy = sy as f32;
            }
          }
        }
      } else {
        const h1 = hash21(bx as f32, by as f32, frameSeed);
        const h2 = hash21((bx + 17) as f32, (by + 31) as f32, frameSeed);
        bestDx = (h1 - (0.5 as f32)) * (14.0 as f32);
        bestDy = (h2 - (0.5 as f32)) * (10.0 as f32);
      }

      store<f32>(vp, bestDx * vecScale);
      store<f32>(vp + 4, bestDy * vecScale);
    }
  }

  // Step 2: Macroblock advection with P-frame freeze hold & chroma drift
  const driftPx = chromaDrift * ((blockSize as f32) * (0.65 as f32));
  for (let y = 0; y < height; y++) {
    const by = clampCoord(y / blockSize, rows);
    for (let x = 0; x < width; x++) {
      const bx = clampCoord(x / blockSize, cols);
      const vp = vecBuf + (((by * cols + bx) as usize) << 3);
      const dx = load<f32>(vp);
      const dy = load<f32>(vp + 4);

      const hBlock = hash21((bx * 3) as f32, (by * 5) as f32, frameSeed);
      const curIdx = ((y * width + x) as usize) << 4;
      const dst = pxBase + curIdx;
      const curP = srcCopy + curIdx;
      const cR = load<f32>(curP);
      const cG = load<f32>(curP + 4);
      const cB = load<f32>(curP + 8);
      const cA = load<f32>(curP + 12);

      const motionMag = Mathf.sqrt(dx * dx + dy * dy);
      const isMoshBlock = hBlock < intensity || motionMag > (3.5 as f32) * vecScale;

      if (!isMoshBlock) {
        store<f32>(dst, cR);
        store<f32>(dst + 4, cG);
        store<f32>(dst + 8, cB);
        store<f32>(dst + 12, cA);
        continue;
      }

      const advX = (x as f32) + dx * intensity;
      const advY = (y as f32) + dy * intensity;
      sampleBilinear(refFrame, width, height, advX, advY, sampMain);
      sampleBilinear(refFrame, width, height, advX + driftPx, advY - driftPx * (0.5 as f32), sampChroma);

      const mR = load<f32>(sampMain);
      const mG = load<f32>(sampChroma + 4);
      const mB = load<f32>(sampChroma + 8);

      const holdBlend = clampf(freezeHold * intensity, 0.0, 1.0);
      const outR = lerpf(cR, mR, holdBlend);
      const outG = lerpf(cG, lerpf(load<f32>(sampMain + 4), mG, chromaDrift), holdBlend);
      const outB = lerpf(cB, lerpf(load<f32>(sampMain + 8), mB, chromaDrift), holdBlend);

      store<f32>(dst, lerpf(cR, outR, mix));
      store<f32>(dst + 4, lerpf(cG, outG, mix));
      store<f32>(dst + 8, lerpf(cB, outB, mix));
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
