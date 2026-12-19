import { allocScratch, clampf, hash21, paramF32, sampleBilinear } from "../common/ec_abi";

@inline
function finiteOr(v: f32, fallback: f32): f32 {
  return isFinite(v) ? v : fallback;
}

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  _time: f64,
  scale: f64
): i32 {
  if (nparams < 8 || width <= 0 || height <= 0) return 1;

  const progress = clampf(finiteOr(paramF32(params, 0), 0.0) / (100.0 as f32), 0.0, 1.0);
  const cols = Mathf.max(2.0, Mathf.min(8.0, Mathf.round(finiteOr(paramF32(params, 1), 4.0)))) as i32;
  const rows = Mathf.max(2.0, Mathf.min(8.0, Mathf.round(finiteOr(paramF32(params, 2), 4.0)))) as i32;
  const pattern = Mathf.round(finiteOr(paramF32(params, 3), 0.0)) as i32;
  const stagger = Mathf.round(finiteOr(paramF32(params, 4), 0.0)) as i32;
  const sc = clampf(scale as f32, 0.25, 4.0);
  const gapPx = Mathf.max(0.0, finiteOr(paramF32(params, 5), 0.0) * sc);
  const bgOutput = Mathf.round(finiteOr(paramF32(params, 6), 0.0)) as i32;
  const seed = finiteOr(paramF32(params, 7), 42.0);

  if (progress <= 0.0005 && gapPx <= 0.05) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const copyBytes = (count as usize) << 4;
  const scratch = allocScratch(copyBytes + 16);
  const copyBase = scratch;
  const tap = scratch + copyBytes;
  memory.copy(copyBase, pxBase, copyBytes);

  const wF = width as f32;
  const hF = height as f32;
  const tileW = wF / (cols as f32);
  const tileH = hF / (rows as f32);
  const halfGap = gapPx * (0.5 as f32);

  let bgR: f32 = 0.0;
  let bgG: f32 = 0.0;
  let bgB: f32 = 0.0;
  let bgA: f32 = 0.0;
  if (bgOutput == 1) {
    bgR = 0.0;
    bgG = 1.0;
    bgB = 0.0;
    bgA = 1.0;
  } else if (bgOutput == 2) {
    bgA = 1.0;
  }

  const maxDiag = Mathf.max(1.0, ((cols - 1) + (rows - 1)) as f32);
  const centerCol = ((cols - 1) as f32) * (0.5 as f32);
  const centerRow = ((rows - 1) as f32) * (0.5 as f32);
  const maxRad = Mathf.max(0.5, Mathf.sqrt(centerCol * centerCol + centerRow * centerRow));
  const halfWindow: f32 = 0.56;

  for (let y = 0; y < height; y++) {
    const py = (y as f32) + (0.5 as f32);
    let rIdx = Mathf.floor(py / tileH) as i32;
    if (rIdx < 0) rIdx = 0;
    if (rIdx >= rows) rIdx = rows - 1;
    const tTop = (rIdx as f32) * tileH;
    const cy = tTop + tileH * (0.5 as f32);

    for (let x = 0; x < width; x++) {
      const px = (x as f32) + (0.5 as f32);
      let cIdx = Mathf.floor(px / tileW) as i32;
      if (cIdx < 0) cIdx = 0;
      if (cIdx >= cols) cIdx = cols - 1;
      const tLeft = (cIdx as f32) * tileW;
      const cx = tLeft + tileW * (0.5 as f32);

      const dp = pxBase + (((y * width + x) as usize) << 4);

      let order: f32 = 0.0;
      if (stagger <= 0) {
        order = ((cIdx + rIdx) as f32) / maxDiag;
      } else if (stagger == 1) {
        const dc = (cIdx as f32) - centerCol;
        const dr = (rIdx as f32) - centerRow;
        order = clampf(Mathf.sqrt(dc * dc + dr * dr) / maxRad, 0.0, 1.0);
      } else {
        order = hash21(cIdx as f32, rIdx as f32, seed);
      }

      const startT = order * ((1.0 as f32) - halfWindow);
      const localP = clampf((progress - startT) / halfWindow, 0.0, 1.0);
      // Smooth ease-in-out
      const easeP = localP * localP * ((3.0 as f32) - (2.0 as f32) * localP);

      const innerL = tLeft + halfGap;
      const innerR = tLeft + tileW - halfGap;
      const innerT = tTop + halfGap;
      const innerB = tTop + tileH - halfGap;

      let outR = bgR;
      let outG = bgG;
      let outB = bgB;
      let outA = bgA;

      if (easeP < (0.992 as f32) && px >= innerL && px <= innerR && py >= innerT && py <= innerB) {
        let sx = px;
        let sy = py;
        let valid = true;
        let shade: f32 = 1.0;

        if (pattern <= 0) {
          // 3D-style horizontal flip collapse
          const cosAng = Mathf.max(0.0, Mathf.cos(easeP * (1.5707963 as f32)));
          if (cosAng < (0.04 as f32)) {
            valid = false;
          } else {
            const dx = (px - cx) / cosAng;
            const dy = py - cy;
            sx = cx + dx;
            sy = cy + dy;
            shade = 0.35 + (0.65 as f32) * cosAng;
            if (sx < innerL || sx > innerR) valid = false;
          }
        } else if (pattern == 1) {
          // Zoom-collapse per tile
          const z = Mathf.max(0.001, (1.0 as f32) - easeP);
          sx = cx + (px - cx) / z;
          sy = cy + (py - cy) / z;
          if (sx < innerL || sx > innerR || sy < innerT || sy > innerB) valid = false;
        } else if (pattern == 2) {
          // Alternating slide shift out of tile cell
          const dir: f32 = ((cIdx + rIdx) & 1) == 0 ? 1.0 : -1.0;
          sx = px + dir * easeP * tileW;
          if (sx < innerL || sx > innerR) valid = false;
        } else {
          // Spiral twist + scale collapse
          const z = Mathf.max(0.001, (1.0 as f32) - easeP);
          const ang = easeP * (2.6 as f32) * (((cIdx + rIdx) & 1) == 0 ? 1.0 : -1.0);
          const ca = Mathf.cos(ang);
          const sa = Mathf.sin(ang);
          const dx = (px - cx) / z;
          const dy = (py - cy) / z;
          sx = cx + dx * ca - dy * sa;
          sy = cy + dx * sa + dy * ca;
          if (sx < innerL || sx > innerR || sy < innerT || sy > innerB) valid = false;
        }

        if (valid) {
          sampleBilinear(copyBase, width, height, sx - (0.5 as f32), sy - (0.5 as f32), tap);
          const sr = clampf(finiteOr(load<f32>(tap), 0.0) * shade, 0.0, 16.0);
          const sg = clampf(finiteOr(load<f32>(tap + 4), 0.0) * shade, 0.0, 16.0);
          const sb = clampf(finiteOr(load<f32>(tap + 8), 0.0) * shade, 0.0, 16.0);
          const sa = clampf(finiteOr(load<f32>(tap + 12), 0.0), 0.0, 1.0);
          // Composite premultiplied tile over chosen bg output
          const invA = (1.0 as f32) - sa;
          outR = sr + bgR * invA;
          outG = sg + bgG * invA;
          outB = sb + bgB * invA;
          outA = sa + bgA * invA;
        }
      }

      store<f32>(dp, finiteOr(outR, bgR));
      store<f32>(dp + 4, finiteOr(outG, bgG));
      store<f32>(dp + 8, finiteOr(outB, bgB));
      store<f32>(dp + 12, clampf(finiteOr(outA, bgA), 0.0, 1.0));
    }
  }

  return 0;
}
