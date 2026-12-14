import {
  allocScratch,
  clampf,
  hash21,
  lerpf,
  luma,
  paramF32
} from "../common/ec_abi";

@inline
function computeSortKey(r: f32, g: f32, b: f32, a: f32, mode: i32): f32 {
  if (a <= 1e-4) return -1.0;
  const invA = (1.0 as f32) / a;
  const cr = clampf(r * invA, 0.0, 4.0);
  const cg = clampf(g * invA, 0.0, 4.0);
  const cb = clampf(b * invA, 0.0, 4.0);
  if (mode <= 0) {
    return luma(cr, cg, cb);
  }
  const cMax = Mathf.max(cr, Mathf.max(cg, cb));
  const cMin = Mathf.min(cr, Mathf.min(cg, cb));
  const delta = cMax - cMin;
  if (mode == 2) {
    // Saturation
    return cMax > 1e-5 ? (delta / cMax) : 0.0;
  }
  if (mode >= 3) {
    return cr;
  }
  // Hue [0..1]
  if (delta <= 1e-5) return 0.0;
  let h: f32 = 0.0;
  if (cMax == cr) {
    h = ((cg - cb) / delta) % (6.0 as f32);
  } else if (cMax == cg) {
    h = ((cb - cr) / delta) + (2.0 as f32);
  } else {
    h = ((cr - cg) / delta) + (4.0 as f32);
  }
  h = h / (6.0 as f32);
  if (h < 0.0) h += (1.0 as f32);
  return h;
}

function sortSpan(keysBase: usize, idxBase: usize, start: i32, end: i32, reverse: i32): void {
  const len = end - start;
  if (len <= 1) return;
  let gap = len >> 1;
  while (gap > 0) {
    for (let i = start + gap; i < end; i++) {
      const tk = load<f32>(keysBase + ((i as usize) << 2));
      const ti = load<i32>(idxBase + ((i as usize) << 2));
      let j = i;
      if (reverse == 0) {
        while (j >= start + gap && load<f32>(keysBase + (((j - gap) as usize) << 2)) > tk) {
          store<f32>(keysBase + ((j as usize) << 2), load<f32>(keysBase + (((j - gap) as usize) << 2)));
          store<i32>(idxBase + ((j as usize) << 2), load<i32>(idxBase + (((j - gap) as usize) << 2)));
          j -= gap;
        }
      } else {
        while (j >= start + gap && load<f32>(keysBase + (((j - gap) as usize) << 2)) < tk) {
          store<f32>(keysBase + ((j as usize) << 2), load<f32>(keysBase + (((j - gap) as usize) << 2)));
          store<i32>(idxBase + ((j as usize) << 2), load<i32>(idxBase + (((j - gap) as usize) << 2)));
          j -= gap;
        }
      }
      store<f32>(keysBase + ((j as usize) << 2), tk);
      store<i32>(idxBase + ((j as usize) << 2), ti);
    }
    gap >>= 1;
  }
}

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  time: f64,
  scale: f64
): i32 {
  if (nparams < 8 || width <= 0 || height <= 0) return 1;

  const sortKeyMode = Mathf.round(paramF32(params, 0)) as i32;
  const tLowIn = clampf(paramF32(params, 1) / (100.0 as f32), 0.0, 1.0);
  const tHighIn = clampf(paramF32(params, 2) / (100.0 as f32), 0.0, 1.0);
  const tLowBase = Mathf.min(tLowIn, tHighIn);
  const tHighBase = Mathf.max(tLowIn, tHighIn);
  const angleRad = paramF32(params, 3) * (0.017453292519943295 as f32);
  const scaleF = clampf(scale as f32, 0.25, 4.0);
  const maxSpan = Mathf.max(2.0, Mathf.round(paramF32(params, 4) * scaleF)) as i32;
  const reverse = Mathf.round(paramF32(params, 5)) as i32;
  const jitter = clampf(paramF32(params, 6) / (100.0 as f32), 0.0, 1.0);
  const mix = clampf(paramF32(params, 7) / (100.0 as f32), 0.0, 1.0);

  if (mix <= 0.0005) return 0;

  const count = width * height;
  const maxLine = width > height ? width : height;
  const pxBase = pixels as usize;
  const rgbaBytes = (count as usize) << 4;
  const lineBytes = (maxLine as usize) << 2;
  const scratch = allocScratch(rgbaBytes + lineBytes * 2);
  const srcCopy = scratch;
  const keysBuf = scratch + rgbaBytes;
  const idxBuf = keysBuf + lineBytes;

  memory.copy(srcCopy, pxBase, rgbaBytes);

  const dx = Mathf.cos(angleRad);
  const dy = Mathf.sin(angleRad);
  const absDx = Mathf.abs(dx);
  const absDy = Mathf.abs(dy);
  const frameSeed = ((Math.round(time * 30.0) as i32) & 65535) + 17;

  if (absDx >= absDy) {
    // Major axis X: exact bijective parallel sheared lines covering every pixel
    const slope = dy / Mathf.max(1e-5, absDx) * (dx >= 0.0 ? (1.0 as f32) : (-1.0 as f32));
    const stepX = dx >= 0.0 ? 1 : -1;
    const minOff = Mathf.floor(Mathf.min(0.0, ((width - 1) as f32) * slope)) as i32;
    const maxOff = Mathf.ceil(Mathf.max(0.0, ((width - 1) as f32) * slope)) as i32;
    const yStart = -maxOff - 1;
    const yEnd = height - minOff + 1;

    for (let y0 = yStart; y0 <= yEnd; y0++) {
      const hLine = hash21(y0 as f32, frameSeed as f32, 13.0);
      const tLow = clampf(tLowBase + (hLine - (0.5 as f32)) * jitter * (0.22 as f32), 0.0, 1.0);
      const tHigh = clampf(tHighBase + (hash21(y0 as f32, frameSeed as f32, 59.0) - (0.5 as f32)) * jitter * (0.22 as f32), tLow, 1.0);

      let lineLen: i32 = 0;
      let spanIdx: i32 = 0;
      let x = stepX > 0 ? 0 : (width - 1);
      for (let step = 0; step < width; step++) {
        const y = y0 + (Mathf.round((x as f32) * slope) as i32);
        if (y >= 0 && y < height) {
          const pIdx = y * width + x;
          const sp = srcCopy + ((pIdx as usize) << 4);
          const a = load<f32>(sp + 12);
          const key = computeSortKey(load<f32>(sp), load<f32>(sp + 4), load<f32>(sp + 8), a, sortKeyMode);
          store<f32>(keysBuf + ((lineLen as usize) << 2), key);
          store<i32>(idxBuf + ((lineLen as usize) << 2), pIdx);
          lineLen++;
        } else if (lineLen > 0) {
          break;
        }
        x += stepX;
      }

      if (lineLen <= 1) continue;

      // Scan contiguous in-threshold spans, sort & write back
      let pos = 0;
      while (pos < lineLen) {
        const k = load<f32>(keysBuf + ((pos as usize) << 2));
        if (k < tLow || k > tHigh) {
          pos++;
          continue;
        }
        const spanHash = hash21(y0 as f32, (pos + spanIdx * 31) as f32, frameSeed as f32);
        const spanCap = Mathf.max(2.0, Mathf.round((maxSpan as f32) * lerpf(1.0, (0.32 as f32) + spanHash * (1.18 as f32), jitter))) as i32;
        let end = pos + 1;
        while (end < lineLen && (end - pos) < spanCap) {
          const ke = load<f32>(keysBuf + ((end as usize) << 2));
          if (ke < tLow || ke > tHigh) break;
          end++;
        }
        if (end - pos > 1) {
          sortSpan(keysBuf, idxBuf, pos, end, reverse);
        }
        spanIdx++;
        pos = end;
      }

      // Walk line once more only when spans sorted? Better: store original slot offsets OR write directly using step!
      let wPos = 0;
      let wx = stepX > 0 ? 0 : (width - 1);
      for (let step = 0; step < width && wPos < lineLen; step++) {
        const y = y0 + (Mathf.round((wx as f32) * slope) as i32);
        if (y >= 0 && y < height) {
          const origIdx = y * width + wx;
          const sortedSrcIdx = load<i32>(idxBuf + ((wPos as usize) << 2));
          if (sortedSrcIdx != origIdx) {
            const spOrig = srcCopy + ((origIdx as usize) << 4);
            const spSort = srcCopy + ((sortedSrcIdx as usize) << 4);
            const dp = pxBase + ((origIdx as usize) << 4);
            store<f32>(dp, lerpf(load<f32>(spOrig), load<f32>(spSort), mix));
            store<f32>(dp + 4, lerpf(load<f32>(spOrig + 4), load<f32>(spSort + 4), mix));
            store<f32>(dp + 8, lerpf(load<f32>(spOrig + 8), load<f32>(spSort + 8), mix));
            store<f32>(dp + 12, lerpf(load<f32>(spOrig + 12), load<f32>(spSort + 12), mix));
          }
          wPos++;
        }
        wx += stepX;
      }
    }
  } else {
    // Major axis Y: exact bijective parallel sheared columns covering every pixel
    const slope = dx / Mathf.max(1e-5, absDy) * (dy >= 0.0 ? (1.0 as f32) : (-1.0 as f32));
    const stepY = dy >= 0.0 ? 1 : -1;
    const minOff = Mathf.floor(Mathf.min(0.0, ((height - 1) as f32) * slope)) as i32;
    const maxOff = Mathf.ceil(Mathf.max(0.0, ((height - 1) as f32) * slope)) as i32;
    const xStart = -maxOff - 1;
    const xEnd = width - minOff + 1;

    for (let x0 = xStart; x0 <= xEnd; x0++) {
      const hLine = hash21(x0 as f32, frameSeed as f32, 13.0);
      const tLow = clampf(tLowBase + (hLine - (0.5 as f32)) * jitter * (0.22 as f32), 0.0, 1.0);
      const tHigh = clampf(tHighBase + (hash21(x0 as f32, frameSeed as f32, 59.0) - (0.5 as f32)) * jitter * (0.22 as f32), tLow, 1.0);

      let lineLen: i32 = 0;
      let spanIdx: i32 = 0;
      let y = stepY > 0 ? 0 : (height - 1);
      for (let step = 0; step < height; step++) {
        const x = x0 + (Mathf.round((y as f32) * slope) as i32);
        if (x >= 0 && x < width) {
          const pIdx = y * width + x;
          const sp = srcCopy + ((pIdx as usize) << 4);
          const a = load<f32>(sp + 12);
          const key = computeSortKey(load<f32>(sp), load<f32>(sp + 4), load<f32>(sp + 8), a, sortKeyMode);
          store<f32>(keysBuf + ((lineLen as usize) << 2), key);
          store<i32>(idxBuf + ((lineLen as usize) << 2), pIdx);
          lineLen++;
        } else if (lineLen > 0) {
          break;
        }
        y += stepY;
      }

      if (lineLen <= 1) continue;

      let pos = 0;
      while (pos < lineLen) {
        const k = load<f32>(keysBuf + ((pos as usize) << 2));
        if (k < tLow || k > tHigh) {
          pos++;
          continue;
        }
        const spanHash = hash21(x0 as f32, (pos + spanIdx * 31) as f32, frameSeed as f32);
        const spanCap = Mathf.max(2.0, Mathf.round((maxSpan as f32) * lerpf(1.0, (0.32 as f32) + spanHash * (1.18 as f32), jitter))) as i32;
        let end = pos + 1;
        while (end < lineLen && (end - pos) < spanCap) {
          const ke = load<f32>(keysBuf + ((end as usize) << 2));
          if (ke < tLow || ke > tHigh) break;
          end++;
        }
        if (end - pos > 1) {
          sortSpan(keysBuf, idxBuf, pos, end, reverse);
        }
        spanIdx++;
        pos = end;
      }

      let wPos = 0;
      let wy = stepY > 0 ? 0 : (height - 1);
      for (let step = 0; step < height && wPos < lineLen; step++) {
        const x = x0 + (Mathf.round((wy as f32) * slope) as i32);
        if (x >= 0 && x < width) {
          const origIdx = wy * width + x;
          const sortedSrcIdx = load<i32>(idxBuf + ((wPos as usize) << 2));
          if (sortedSrcIdx != origIdx) {
            const spOrig = srcCopy + ((origIdx as usize) << 4);
            const spSort = srcCopy + ((sortedSrcIdx as usize) << 4);
            const dp = pxBase + ((origIdx as usize) << 4);
            store<f32>(dp, lerpf(load<f32>(spOrig), load<f32>(spSort), mix));
            store<f32>(dp + 4, lerpf(load<f32>(spOrig + 4), load<f32>(spSort + 4), mix));
            store<f32>(dp + 8, lerpf(load<f32>(spOrig + 8), load<f32>(spSort + 8), mix));
            store<f32>(dp + 12, lerpf(load<f32>(spOrig + 12), load<f32>(spSort + 12), mix));
          }
          wPos++;
        }
        wy += stepY;
      }
    }
  }

  return 0;
}
