import {
  allocScratch,
  clampf,
  expBlurRGB,
  fractf,
  hash21,
  lerpf,
  paramF32,
  sampleBilinear,
  smoothstep
} from "../common/ec_abi";

@inline
function valueNoise2D(px: f32, py: f32, seed: i32): f32 {
  const ix = Mathf.floor(px) as i32;
  const iy = Mathf.floor(py) as i32;
  const fx = px - (ix as f32);
  const fy = py - (iy as f32);
  const ux = fx * fx * ((3.0 as f32) - (2.0 as f32) * fx);
  const uy = fy * fy * ((3.0 as f32) - (2.0 as f32) * fy);
  const a = hash21(ix as f32, iy as f32, seed as f32);
  const b = hash21((ix + 1) as f32, iy as f32, seed as f32);
  const c = hash21(ix as f32, (iy + 1) as f32, seed as f32);
  const d = hash21((ix + 1) as f32, (iy + 1) as f32, seed as f32);
  return lerpf(lerpf(a, b, ux), lerpf(c, d, ux), uy);
}

@inline
function morphHeight(u: f32, v: f32, tShift: f32): f32 {
  const n1 = valueNoise2D(u * (5.2 as f32) + tShift * (0.22 as f32), v * (5.2 as f32) - tShift * (0.14 as f32), 11);
  const n2 = valueNoise2D(u * (11.5 as f32) - tShift * (0.31 as f32), v * (11.5 as f32) + tShift * (0.18 as f32), 29);
  return n1 * (0.68 as f32) + n2 * (0.32 as f32);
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
  if (nparams < 6 || width <= 0 || height <= 0) return 1;

  const pattern = Mathf.round(paramF32(params, 0)) as i32;
  const strength = Mathf.max(0.0, paramF32(params, 1));
  const frosted = Mathf.max(0.0, paramF32(params, 2));
  const dispersion = clampf(paramF32(params, 3) / (100.0 as f32), 0.0, 1.0);
  const specular = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 1.0);
  const mix = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.0);

  if (mix <= 0.0005) return 0;

  const scaleF = clampf(scale as f32, 0.25, 4.0);
  const count = width * height;
  const pxBase = pixels as usize;
  const rgbaBytes = (count as usize) << 4;
  const rgbBytes = (count as usize) * 12;
  const scratch = allocScratch(rgbaBytes + rgbBytes + rgbBytes + 48);
  const srcCopy = scratch;
  const refRgb = scratch + rgbaBytes;
  const refAux = refRgb + rgbBytes;
  const tmpR = refAux + rgbBytes;
  const tmpG = tmpR + 16;
  const tmpB = tmpG + 16;

  memory.copy(srcCopy, pxBase, rgbaBytes);

  const wF = Mathf.max(1.0, width as f32);
  const hF = Mathf.max(1.0, height as f32);
  const minDim = Mathf.min(wF, hF);
  const dispPx = strength * (0.45 as f32) * scaleF;
  const tShift = (time as f32);
  const eps: f32 = 0.006;

  // Pass 1: Evaluate glass heightfield gradient + refracted chroma-split sampling
  for (let y = 0; y < height; y++) {
    const v = ((y as f32) + (0.5 as f32)) / hF;
    for (let x = 0; x < width; x++) {
      const u = ((x as f32) + (0.5 as f32)) / wF;
      let nx: f32 = 0.0;
      let ny: f32 = 0.0;
      let specVal: f32 = 0.0;

      if (pattern <= 0) {
        // Frosted Morph organic liquid wave
        const hc = morphHeight(u, v, tShift);
        const hx = morphHeight(u + eps, v, tShift);
        const hy = morphHeight(u, v + eps, tShift);
        nx = (hx - hc) * (58.0 as f32);
        ny = (hy - hc) * (58.0 as f32);
        specVal = clampf(Mathf.sqrt(nx * nx + ny * ny) * (0.55 as f32), 0.0, 1.0);
      } else if (pattern == 1) {
        // Fluted vertical architectural acrylic ribs
        const ribFreq = Mathf.max(10.0, minDim / (16.0 as f32) / scaleF);
        const phase = u * ribFreq + tShift * (0.35 as f32);
        const f = fractf(phase) * (2.0 as f32) - (1.0 as f32);
        nx = f * (1.25 as f32) + Mathf.sin(phase * (6.2831853 as f32)) * (0.25 as f32);
        ny = Mathf.sin(v * (6.2831853 as f32) * (1.5 as f32) + tShift * (0.2 as f32)) * (0.12 as f32);
        specVal = Mathf.pow(Mathf.abs(f), 3.0) * (0.95 as f32);
      } else if (pattern == 2) {
        // Bubble Lenticular spherical array
        const grid = (9.0 as f32);
        const gx = u * grid * (wF / minDim) + tShift * (0.12 as f32);
        const gy = v * grid * (hF / minDim) - tShift * (0.08 as f32);
        const cx = Mathf.floor(gx) as i32;
        const cy = Mathf.floor(gy) as i32;
        let bestD2: f32 = 10.0;
        let bestDx: f32 = 0.0;
        let bestDy: f32 = 0.0;
        let secondD2: f32 = 10.0;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const jx = (ox as f32) + (0.22 as f32) + hash21((cx + ox) as f32, (cy + oy) as f32, 3.0) * (0.56 as f32);
            const jy = (oy as f32) + (0.22 as f32) + hash21((cx + ox) as f32, (cy + oy) as f32, 17.0) * (0.56 as f32);
            const dx = (gx - (cx as f32)) - jx;
            const dy = (gy - (cy as f32)) - jy;
            const d2 = dx * dx + dy * dy;
            if (d2 < bestD2) {
              secondD2 = bestD2;
              bestD2 = d2;
              bestDx = dx;
              bestDy = dy;
            } else if (d2 < secondD2) {
              secondD2 = d2;
            }
          }
        }
        const rad = Mathf.sqrt(bestD2);
        const dome = smoothstep(0.55, 0.05, rad);
        nx = -bestDx * (2.6 as f32) * dome;
        ny = -bestDy * (2.6 as f32) * dome;
        const ridge = smoothstep(0.08, 0.0, Mathf.sqrt(secondD2) - rad);
        specVal = clampf(ridge * (0.75 as f32) + Mathf.max(0.0, -(bestDx + bestDy)) * dome * (0.7 as f32), 0.0, 1.0);
      } else {
        // Crystal Facet Voronoi flat prism cells
        const grid = (7.5 as f32);
        const gx = u * grid * (wF / minDim) + (0.15 as f32);
        const gy = v * grid * (hF / minDim);
        const cx = Mathf.floor(gx) as i32;
        const cy = Mathf.floor(gy) as i32;
        let bestD2: f32 = 10.0;
        let secondD2: f32 = 10.0;
        let cellIdX: i32 = cx;
        let cellIdY: i32 = cy;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const jx = (ox as f32) + (0.18 as f32) + hash21((cx + ox) as f32, (cy + oy) as f32, 41.0) * (0.64 as f32);
            const jy = (oy as f32) + (0.18 as f32) + hash21((cx + ox) as f32, (cy + oy) as f32, 73.0) * (0.64 as f32);
            const dx = (gx - (cx as f32)) - jx;
            const dy = (gy - (cy as f32)) - jy;
            const d2 = dx * dx + dy * dy;
            if (d2 < bestD2) {
              secondD2 = bestD2;
              bestD2 = d2;
              cellIdX = cx + ox;
              cellIdY = cy + oy;
            } else if (d2 < secondD2) {
              secondD2 = d2;
            }
          }
        }
        nx = (hash21(cellIdX as f32, cellIdY as f32, 101.0) - (0.5 as f32)) * (2.4 as f32);
        ny = (hash21(cellIdX as f32, cellIdY as f32, 199.0) - (0.5 as f32)) * (2.4 as f32);
        specVal = smoothstep(0.06, 0.0, Mathf.sqrt(secondD2) - Mathf.sqrt(bestD2)) * (0.95 as f32);
      }

      const offX = nx * dispPx;
      const offY = ny * dispPx;
      const chromaShift = (1.0 as f32) + dispersion * (0.34 as f32);
      const chromaInv = (1.0 as f32) - dispersion * (0.34 as f32);
      const xf = x as f32;
      const yf = y as f32;

      sampleBilinear(srcCopy, width, height, xf + offX * chromaShift, yf + offY * chromaShift, tmpR);
      sampleBilinear(srcCopy, width, height, xf + offX, yf + offY, tmpG);
      sampleBilinear(srcCopy, width, height, xf + offX * chromaInv, yf + offY * chromaInv, tmpB);

      const idx = (y * width + x) as usize;
      const dstRgb = refRgb + idx * 12;
      const dstAux = refAux + idx * 12;
      const rOut = load<f32>(tmpR);
      const gOut = load<f32>(tmpG + 4);
      const bOut = load<f32>(tmpB + 8);
      const aOut = clampf(
        Mathf.max(load<f32>(tmpG + 12), (load<f32>(tmpR + 12) + load<f32>(tmpG + 12) + load<f32>(tmpB + 12)) * (0.333333 as f32)),
        0.0,
        1.0
      );

      store<f32>(dstRgb, rOut);
      store<f32>(dstRgb + 4, gOut);
      store<f32>(dstRgb + 8, bOut);
      store<f32>(dstAux, aOut);
      store<f32>(dstAux + 4, specVal * aOut);
      store<f32>(dstAux + 8, 0.0);
    }
  }

  // Pass 2: Frosted optical scatter blur on refracted lightfield
  if (frosted > 0.25) {
    const fRad = frosted * (0.55 as f32) * scaleF;
    expBlurRGB(refRgb, width, height, fRad, fRad);
    expBlurRGB(refAux, width, height, fRad * (0.45 as f32), fRad * (0.45 as f32));
  }

  // Pass 3: Add edge specular glint + composite blend
  for (let i = 0; i < count; i++) {
    const off4 = (i as usize) << 4;
    const off3 = (i as usize) * 12;
    const sp = srcCopy + off4;
    const dp = pxBase + off4;
    const rp = refRgb + off3;
    const ap = refAux + off3;

    const aOut = clampf(load<f32>(ap), 0.0, 1.0);
    const specBoost = specular * load<f32>(ap + 4) * (0.52 as f32);
    const outR = Mathf.max(0.0, load<f32>(rp) + specBoost * (0.94 as f32));
    const outG = Mathf.max(0.0, load<f32>(rp + 4) + specBoost * (0.98 as f32));
    const outB = Mathf.max(0.0, load<f32>(rp + 8) + specBoost);

    store<f32>(dp, lerpf(load<f32>(sp), outR, mix));
    store<f32>(dp + 4, lerpf(load<f32>(sp + 4), outG, mix));
    store<f32>(dp + 8, lerpf(load<f32>(sp + 8), outB, mix));
    store<f32>(dp + 12, lerpf(load<f32>(sp + 12), aOut, mix));
  }

  return 0;
}
