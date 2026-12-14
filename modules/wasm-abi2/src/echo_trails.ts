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
  if (nparams < 12 || width <= 0 || height <= 0 || pixels <= 0) return 1;

  const decay = clampf(paramF32(params, 0) / (100.0 as f32), 0.05, 0.95);
  const velThresh = clampf(paramF32(params, 1) / (100.0 as f32), 0.01, 1.0);

  const sR = clampf(paramF32(params, 2), 0.0, 1.0);
  const sG = clampf(paramF32(params, 3), 0.0, 1.0);
  const sB = clampf(paramF32(params, 4), 0.0, 1.0);
  const eR = clampf(paramF32(params, 6), 0.0, 1.0);
  const eG = clampf(paramF32(params, 7), 0.0, 1.0);
  const eB = clampf(paramF32(params, 8), 0.0, 1.0);

  const blendMode = Mathf.round(paramF32(params, 10)) as i32;
  const mix = clampf(paramF32(params, 11) / (100.0 as f32), 0.0, 1.0);

  if (mix <= 0.0005) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const frameBytes = (count as usize) << 4;
  const scratch = allocScratch(frameBytes + 16);
  const srcCopy = scratch;
  const sampleOut = scratch + frameBytes;
  memory.copy(srcCopy, pxBase, frameBytes);

  const prevPtr = getPrevFramePtr();
  const nextPtr = getNextFramePtr();
  const hasPrev = prevPtr != 0;
  const hasNext = nextPtr != 0;

  const taps = 5;
  const stepPx = (4.5 as f32) * clampf(scale as f32, 0.25, 4.0) * ((0.5 as f32) + decay);
  const phaseAngle = ((time as f32) * (0.4 as f32));
  const fallbackDx = Mathf.cos(phaseAngle) * (1.2 as f32);
  const fallbackDy = Mathf.sin(phaseAngle) * (0.5 as f32);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = ((y * width + x) as usize) << 4;
      const dst = pxBase + idx;
      const curP = srcCopy + idx;

      const cR = load<f32>(curP);
      const cG = load<f32>(curP + 4);
      const cB = load<f32>(curP + 8);
      const cA = load<f32>(curP + 12);
      const cY = luma(cR, cG, cB);

      let trailR: f32 = 0.0;
      let trailG: f32 = 0.0;
      let trailB: f32 = 0.0;
      let wNorm: f32 = 0.0;

      // Estimate local gradient direction for trail sweep offset
      const gx = loadLumaAt(srcCopy, width, height, x + 1, y) - loadLumaAt(srcCopy, width, height, x - 1, y);
      const gy = loadLumaAt(srcCopy, width, height, x, y + 1) - loadLumaAt(srcCopy, width, height, x, y - 1);

      for (let t = 1; t <= taps; t++) {
        const tf = (t as f32) / (taps as f32);
        const wDecay = Mathf.pow(decay, t as f32);
        const offX = (hasPrev || hasNext) ? -gx * stepPx * (t as f32) : -fallbackDx * stepPx * (t as f32);
        const offY = (hasPrev || hasNext) ? -gy * stepPx * (t as f32) : -fallbackDy * stepPx * (t as f32);

        const sx = (x as f32) + offX;
        const sy = (y as f32) + offY;
        const refBase = (hasPrev && (t & 1) == 1) ? prevPtr : (hasNext && (t & 1) == 0 ? nextPtr : srcCopy);

        sampleBilinear(refBase, width, height, sx, sy, sampleOut);
        const rR = load<f32>(sampleOut);
        const rG = load<f32>(sampleOut + 4);
        const rB = load<f32>(sampleOut + 8);
        const rY = luma(rR, rG, rB);

        // Velocity gate: compare sampled pixel vs current static pixel at same coordinate
        sampleBilinear(srcCopy, width, height, sx, sy, sampleOut);
        const staticY = luma(load<f32>(sampleOut), load<f32>(sampleOut + 4), load<f32>(sampleOut + 8));
        const velDiff = (hasPrev || hasNext) ? Mathf.abs(rY - staticY) : Mathf.abs(rY - cY);

        const gate = clampf((velDiff - velThresh * (0.45 as f32)) / Mathf.max(0.02, velThresh), 0.0, 1.0);
        const tintR = lerpf(sR, eR, tf);
        const tintG = lerpf(sG, eG, tf);
        const tintB = lerpf(sB, eB, tf);
        const energy = gate * wDecay;

        trailR += rR * tintR * energy;
        trailG += rG * tintG * energy;
        trailB += rB * tintB * energy;
        wNorm += energy;
      }

      if (wNorm <= 0.001) {
        store<f32>(dst, cR);
        store<f32>(dst + 4, cG);
        store<f32>(dst + 8, cB);
        store<f32>(dst + 12, cA);
        continue;
      }

      const scaleE = (1.15 as f32) / Mathf.max(1.0, (taps as f32) * (0.45 as f32));
      const eTrailR = clampf(trailR * scaleE, 0.0, 4.0);
      const eTrailG = clampf(trailG * scaleE, 0.0, 4.0);
      const eTrailB = clampf(trailB * scaleE, 0.0, 4.0);

      let outR: f32 = cR;
      let outG: f32 = cG;
      let outB: f32 = cB;
      if (blendMode == 0) {
        // Screen
        outR = (1.0 as f32) - ((1.0 as f32) - clampf(cR, 0.0, 1.0)) * ((1.0 as f32) - clampf(eTrailR, 0.0, 1.0));
        outG = (1.0 as f32) - ((1.0 as f32) - clampf(cG, 0.0, 1.0)) * ((1.0 as f32) - clampf(eTrailG, 0.0, 1.0));
        outB = (1.0 as f32) - ((1.0 as f32) - clampf(cB, 0.0, 1.0)) * ((1.0 as f32) - clampf(eTrailB, 0.0, 1.0));
      } else if (blendMode == 1) {
        // Additive
        outR = cR + eTrailR;
        outG = cG + eTrailG;
        outB = cB + eTrailB;
      } else {
        // Normal over trail
        const aMix = clampf(wNorm * (0.55 as f32), 0.0, 0.92);
        outR = lerpf(eTrailR, cR, (1.0 as f32) - aMix * (0.5 as f32));
        outG = lerpf(eTrailG, cG, (1.0 as f32) - aMix * (0.5 as f32));
        outB = lerpf(eTrailB, cB, (1.0 as f32) - aMix * (0.5 as f32));
      }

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
