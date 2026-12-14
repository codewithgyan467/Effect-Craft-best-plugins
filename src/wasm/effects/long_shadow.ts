import {
  allocScratch,
  clampCoord,
  clampf,
  expBlurRGB,
  lerpf,
  paramF32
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
  if (nparams < 14 || width <= 0 || height <= 0) return 1;

  const mode = Mathf.round(paramF32(params, 0)) as i32;
  const angleRad = paramF32(params, 1) * (3.1415927 as f32) / (180.0 as f32);
  const maxLen = Mathf.max(0.0, Mathf.min(240.0, paramF32(params, 2) * clampf(scale as f32, 0.25, 4.0)));
  const softness = clampf(paramF32(params, 3) / (100.0 as f32), 0.0, 1.0);

  const sR = clampf(paramF32(params, 4), 0.0, 1.0);
  const sG = clampf(paramF32(params, 5), 0.0, 1.0);
  const sB = clampf(paramF32(params, 6), 0.0, 1.0);
  const eR = clampf(paramF32(params, 8), 0.0, 1.0);
  const eG = clampf(paramF32(params, 9), 0.0, 1.0);
  const eB = clampf(paramF32(params, 10), 0.0, 1.0);

  const decay = clampf(paramF32(params, 12) / (100.0 as f32), 0.0, 1.0);
  const mix = clampf(paramF32(params, 13) / (100.0 as f32), 0.0, 1.0);

  if (maxLen <= 0.5 || mix <= 0.0005) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const frameBytes = (count as usize) << 4;
  const shadowRgbBytes = (count as usize) * 12;
  const scratch = allocScratch(frameBytes + shadowRgbBytes);
  const srcCopy = scratch;
  const shadowBuf = scratch + frameBytes;
  memory.copy(srcCopy, pxBase, frameBytes);

  // March backward toward cast light source to collect occluded shadow gradient
  const stepSize: f32 = 1.0;
  const numSteps = Mathf.max(1.0, Mathf.ceil(maxLen / stepSize)) as i32;
  const dirX = -Mathf.cos(angleRad);
  const dirY = -Mathf.sin(angleRad);
  const originX = (width as f32) * ((0.5 as f32) + (0.28 as f32) * Mathf.cos(angleRad));
  const originY = (height as f32) * ((0.5 as f32) + (0.28 as f32) * Mathf.sin(angleRad));

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const shPtr = shadowBuf + (i as usize) * 12;
      const srcPtr = srcCopy + ((i as usize) << 4);
      const origA = load<f32>(srcPtr + 12);
      if (origA >= 0.992) {
        store<f32>(shPtr, 0.0);
        store<f32>(shPtr + 4, 0.0);
        store<f32>(shPtr + 8, 0.0);
        continue;
      }

      let sxDir = dirX;
      let syDir = dirY;
      if (mode === 1) {
        const vx = originX - (x as f32);
        const vy = originY - (y as f32);
        const vLen = Mathf.sqrt(vx * vx + vy * vy);
        if (vLen > 0.5) {
          sxDir = vx / vLen;
          syDir = vy / vLen;
        }
      }

      let hitFrac: f32 = -1.0;
      let hitA: f32 = 0.0;
      for (let s = 1; s <= numSteps; s++) {
        const d = (s as f32) * stepSize;
        const tx = Mathf.round((x as f32) + sxDir * d) as i32;
        const ty = Mathf.round((y as f32) + syDir * d) as i32;
        if (tx < 0 || tx >= width || ty < 0 || ty >= height) break;
        const ta = load<f32>(srcCopy + (((clampCoord(ty, height) * width + clampCoord(tx, width)) as usize) << 4) + 12);
        if (ta > 0.14) {
          hitFrac = (s as f32) / (numSteps as f32);
          hitA = ta;
          break;
        }
      }

      if (hitFrac < 0.0) {
        store<f32>(shPtr, 0.0);
        store<f32>(shPtr + 4, 0.0);
        store<f32>(shPtr + 8, 0.0);
      } else {
        const fade = hitA * clampf((1.0 as f32) - hitFrac * decay, 0.0, 1.0);
        const colR = lerpf(sR, eR, hitFrac);
        const colG = lerpf(sG, eG, hitFrac);
        const colB = lerpf(sB, eB, hitFrac);
        store<f32>(shPtr, colR * fade);
        store<f32>(shPtr + 4, colG * fade);
        store<f32>(shPtr + 8, fade);
        // Pack blue cleanly? Oops: shadowBuf is RGB f32 (only 3 channels), so keep fade in luminance!
        store<f32>(shPtr + 4, colG * fade);
        store<f32>(shPtr + 8, colB * fade);
      }
    }
  }

  if (softness > 0.01) {
    const rad = softness * (0.22 as f32) * maxLen;
    expBlurRGB(shadowBuf, width, height, rad, rad);
  }

  // Composite original foreground premultiplied cleanly over long shadow
  for (let i = 0; i < count; i++) {
    const dst = pxBase + ((i as usize) << 4);
    const sp = srcCopy + ((i as usize) << 4);
    const shPtr = shadowBuf + (i as usize) * 12;

    const srcR = load<f32>(sp);
    const srcG = load<f32>(sp + 4);
    const srcB = load<f32>(sp + 8);
    const srcA = load<f32>(sp + 12);

    const sr = clampf(load<f32>(shPtr), 0.0, 1.0);
    const sg = clampf(load<f32>(shPtr + 4), 0.0, 1.0);
    const sb = clampf(load<f32>(shPtr + 8), 0.0, 1.0);
    const sa = clampf(Mathf.max(sr, Mathf.max(sg, sb)), 0.0, 1.0);

    const invSrcA = (1.0 as f32) - srcA;
    const outR = clampf(srcR + sr * invSrcA, 0.0, 1.0);
    const outG = clampf(srcG + sg * invSrcA, 0.0, 1.0);
    const outB = clampf(srcB + sb * invSrcA, 0.0, 1.0);
    const outA = clampf(srcA + sa * invSrcA, 0.0, 1.0);

    store<f32>(dst, lerpf(srcR, outR, mix));
    store<f32>(dst + 4, lerpf(srcG, outG, mix));
    store<f32>(dst + 8, lerpf(srcB, outB, mix));
    store<f32>(dst + 12, clampf(lerpf(srcA, outA, mix), 0.0, 1.0));
  }
  return 0;
}
