import { allocScratch, clampf, lerpf, luma, paramF32, smoothstep } from "../common/ec_abi";

@inline
function scurve(x: f32, c: f32, pivot: f32, toe: f32, ceil: f32): f32 {
  const k: f32 = c * (4.2 as f32);
  const sig: f32 = (1.0 as f32) / ((1.0 as f32) + Mathf.exp(-(x - pivot) * k));
  const lo: f32 = (1.0 as f32) / ((1.0 as f32) + Mathf.exp(pivot * k));
  const hi: f32 = (1.0 as f32) / ((1.0 as f32) + Mathf.exp(-((1.0 as f32) - pivot) * k));
  const norm: f32 = clampf((sig - lo) / Mathf.max(1e-5, hi - lo), 0.0, 1.0);
  return clampf(toe + norm * (ceil - toe), 0.0, 1.0);
}

function evalStock(
  stock: i32,
  r: f32,
  g: f32,
  b: f32,
  pivot: f32,
  shDens: f32,
  hlSoft: f32,
  outPtr: usize
): void {
  const y: f32 = luma(r, g, b);
  const sat: f32 = Mathf.max(r, Mathf.max(g, b)) - Mathf.min(r, Mathf.min(g, b));

  // Subtractive density deepens saturated hues cleanly
  const densAmt: f32 = stock === 3 ? (0.48 as f32) : stock === 0 ? (0.38 as f32) : stock === 2 ? (0.20 as f32) : stock === 4 ? (0.14 as f32) : (0.24 as f32);
  const darkMul: f32 = (1.0 as f32) - densAmt * (0.4 + shDens * (0.8 as f32)) * sat * (0.24 as f32);
  let rr: f32 = clampf(lerpf(y, r, (1.0 as f32) + densAmt * (0.30 as f32)) * darkMul, 0.0, 1.0);
  let gg: f32 = clampf(lerpf(y, g, (1.0 as f32) + densAmt * (0.28 as f32)) * darkMul, 0.0, 1.0);
  let bb: f32 = clampf(lerpf(y, b, (1.0 as f32) + densAmt * (0.26 as f32)) * darkMul, 0.0, 1.0);

  let contrast: f32 = 1.15;
  let toe: f32 = 0.012;
  let ceil: f32 = (1.0 as f32) - hlSoft * (0.045 as f32);
  let shR: f32 = 0.42, shG: f32 = 0.51, shB: f32 = 0.56, shAmt: f32 = 0.24;
  let hiR: f32 = 0.57, hiG: f32 = 0.52, hiB: f32 = 0.44, hiAmt: f32 = 0.22;

  if (stock === 1) {
    // CineStill 800T Night Tungsten
    contrast = 1.10; toe = 0.018;
    shR = 0.32; shG = 0.50; shB = 0.66; shAmt = 0.34;
    hiR = 0.62; hiG = 0.50; hiB = 0.38; hiAmt = 0.28;
  } else if (stock === 2) {
    // Portra 400 Natural
    contrast = 0.98; toe = 0.024;
    shR = 0.49; shG = 0.51; shB = 0.48; shAmt = 0.16;
    hiR = 0.57; hiG = 0.52; hiB = 0.44; hiAmt = 0.22;
  } else if (stock === 3) {
    // Kodachrome 64 Vintage
    contrast = 1.24; toe = 0.008;
    shR = 0.46; shG = 0.44; shB = 0.38; shAmt = 0.22;
    hiR = 0.59; hiG = 0.53; hiB = 0.41; hiAmt = 0.25;
  } else if (stock === 4) {
    // Fuji Eterna 250D
    contrast = 0.88; toe = 0.032;
    shR = 0.42; shG = 0.52; shB = 0.50; shAmt = 0.18;
    hiR = 0.52; hiG = 0.52; hiB = 0.47; hiAmt = 0.14;
  } else if (stock === 5) {
    // 35mm Matte Fade
    contrast = 0.92; toe = 0.065; ceil = (0.94 as f32) - hlSoft * (0.03 as f32);
    shR = 0.50; shG = 0.50; shB = 0.48; shAmt = 0.12;
    hiR = 0.54; hiG = 0.52; hiB = 0.46; hiAmt = 0.14;
  } else if (stock === 6) {
    // Noir Silver Print
    const monoY: f32 = clampf((0.28 as f32) * r + (0.62 as f32) * g + (0.10 as f32) * b, 0.0, 1.0);
    const tCurve: f32 = scurve(monoY, 1.32, pivot, 0.014, ceil);
    store<f32>(outPtr, clampf(tCurve * (1.015 as f32), 0.0, 1.0));
    store<f32>(outPtr + 4, clampf(tCurve * (1.002 as f32), 0.0, 1.0));
    store<f32>(outPtr + 8, clampf(tCurve * (0.972 as f32), 0.0, 1.0));
    return;
  }

  rr = scurve(rr, contrast, pivot, toe, ceil);
  gg = scurve(gg, contrast * (0.98 as f32), pivot, toe, ceil);
  bb = scurve(bb, contrast * (0.96 as f32), pivot, toe, ceil * (0.985 as f32));

  const ty: f32 = luma(rr, gg, bb);
  const shMask: f32 = ((1.0 as f32) - smoothstep(0.05, 0.52, ty)) * shAmt * ((0.5 as f32) + shDens * (0.8 as f32));
  const hiMask: f32 = smoothstep(0.48, 0.95, ty) * hiAmt;
  store<f32>(outPtr, clampf(rr + (shR - (0.5 as f32)) * shMask + (hiR - (0.5 as f32)) * hiMask, 0.0, 1.0));
  store<f32>(outPtr + 4, clampf(gg + (shG - (0.5 as f32)) * shMask + (hiG - (0.5 as f32)) * hiMask, 0.0, 1.0));
  store<f32>(outPtr + 8, clampf(bb + (shB - (0.5 as f32)) * shMask + (hiB - (0.5 as f32)) * hiMask, 0.0, 1.0));
}

@inline
function sampleCubeAt(cube: usize, ir: i32, ig: i32, ib: i32, ch: i32): f32 {
  const N: usize = 17;
  const idx = ((ib as usize) * N * N + (ig as usize) * N + (ir as usize)) * 12 + ((ch as usize) << 2);
  return load<f32>(cube + idx);
}

@inline
function lutTetrahedral(cube: usize, rIn: f32, gIn: f32, bIn: f32, outPtr: usize): void {
  const NMax: f32 = 16.0;
  const rf: f32 = clampf(rIn, 0.0, 1.0) * NMax;
  const gf: f32 = clampf(gIn, 0.0, 1.0) * NMax;
  const bf: f32 = clampf(bIn, 0.0, 1.0) * NMax;

  const r0: i32 = Mathf.floor(rf) as i32;
  const g0: i32 = Mathf.floor(gf) as i32;
  const b0: i32 = Mathf.floor(bf) as i32;
  const r1: i32 = r0 < 16 ? r0 + 1 : 16;
  const g1: i32 = g0 < 16 ? g0 + 1 : 16;
  const b1: i32 = b0 < 16 ? b0 + 1 : 16;

  const dr: f32 = rf - (r0 as f32);
  const dg: f32 = gf - (g0 as f32);
  const db: f32 = bf - (b0 as f32);

  for (let ch = 0; ch < 3; ch++) {
    const c000 = sampleCubeAt(cube, r0, g0, b0, ch);
    const c111 = sampleCubeAt(cube, r1, g1, b1, ch);
    let val: f32 = 0.0;
    if (dr > dg) {
      if (dg > db) {
        val = c000 + dr * (sampleCubeAt(cube, r1, g0, b0, ch) - c000) + dg * (sampleCubeAt(cube, r1, g1, b0, ch) - sampleCubeAt(cube, r1, g0, b0, ch)) + db * (c111 - sampleCubeAt(cube, r1, g1, b0, ch));
      } else if (dr > db) {
        val = c000 + dr * (sampleCubeAt(cube, r1, g0, b0, ch) - c000) + db * (sampleCubeAt(cube, r1, g0, b1, ch) - sampleCubeAt(cube, r1, g0, b0, ch)) + dg * (c111 - sampleCubeAt(cube, r1, g0, b1, ch));
      } else {
        val = c000 + db * (sampleCubeAt(cube, r0, g0, b1, ch) - c000) + dr * (sampleCubeAt(cube, r1, g0, b1, ch) - sampleCubeAt(cube, r0, g0, b1, ch)) + dg * (c111 - sampleCubeAt(cube, r1, g0, b1, ch));
      }
    } else {
      if (db > dg) {
        val = c000 + db * (sampleCubeAt(cube, r0, g0, b1, ch) - c000) + dg * (sampleCubeAt(cube, r0, g1, b1, ch) - sampleCubeAt(cube, r0, g0, b1, ch)) + dr * (c111 - sampleCubeAt(cube, r0, g1, b1, ch));
      } else if (db > dr) {
        val = c000 + dg * (sampleCubeAt(cube, r0, g1, b0, ch) - c000) + db * (sampleCubeAt(cube, r0, g1, b1, ch) - sampleCubeAt(cube, r0, g1, b0, ch)) + dr * (c111 - sampleCubeAt(cube, r0, g1, b1, ch));
      } else {
        val = c000 + dg * (sampleCubeAt(cube, r0, g1, b0, ch) - c000) + dr * (sampleCubeAt(cube, r1, g1, b0, ch) - sampleCubeAt(cube, r0, g1, b0, ch)) + db * (c111 - sampleCubeAt(cube, r1, g1, b0, ch));
      }
    }
    store<f32>(outPtr + ((ch as usize) << 2), clampf(val, 0.0, 1.0));
  }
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
  if (nparams < 7 || width <= 0 || height <= 0) return 1;

  const stock = Mathf.round(paramF32(params, 0)) as i32;
  const intensity: f32 = clampf(paramF32(params, 1) / (100.0 as f32), 0.0, 1.5);
  const pivot: f32 = clampf(paramF32(params, 2) / (100.0 as f32), 0.2, 0.8);
  const shDens: f32 = clampf(paramF32(params, 3) / (100.0 as f32), 0.0, 1.0);
  const hlSoft: f32 = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 1.0);
  const skinProt: f32 = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.0);
  const mix: f32 = clampf(paramF32(params, 6) / (100.0 as f32), 0.0, 1.0);

  const strength: f32 = intensity * mix;
  if (strength <= 0.001) return 0;

  // Build 17x17x17 3D LUT cube in scratch (4913 * 12 = 58956 bytes + 16 out slot)
  const N: i32 = 17;
  const cube = allocScratch((N * N * N * 12 + 16) as usize);
  const outSlot = cube + ((N * N * N * 12) as usize);

  for (let b = 0; b < N; b++) {
    const fb: f32 = (b as f32) / (16.0 as f32);
    for (let g = 0; g < N; g++) {
      const fg: f32 = (g as f32) / (16.0 as f32);
      for (let r = 0; r < N; r++) {
        const fr: f32 = (r as f32) / (16.0 as f32);
        const dst = cube + ((b * N * N + g * N + r) as usize) * 12;
        evalStock(stock, fr, fg, fb, pivot, shDens, hlSoft, dst);
      }
    }
  }

  const count = width * height;
  const pxBase = pixels as usize;
  for (let i = 0; i < count; i++) {
    const src = pxBase + ((i as usize) << 4);
    const a = load<f32>(src + 12);
    if (a <= 1e-4) continue;
    const invA: f32 = (1.0 as f32) / a;
    const r: f32 = clampf(load<f32>(src) * invA, 0.0, 1.0);
    const g: f32 = clampf(load<f32>(src + 4) * invA, 0.0, 1.0);
    const b: f32 = clampf(load<f32>(src + 8) * invA, 0.0, 1.0);

    lutTetrahedral(cube, r, g, b, outSlot);
    const lr = load<f32>(outSlot);
    const lg = load<f32>(outSlot + 4);
    const lb = load<f32>(outSlot + 8);

    let localMix: f32 = strength;
    if (skinProt > 0.01 && stock !== 6) {
      // Smooth warm-skin hue detector: r > g > b & moderate warmth
      const warm: f32 = smoothstep(0.02, 0.16, r - g) * smoothstep(0.03, 0.22, g - b) * ((1.0 as f32) - smoothstep(0.45, 0.78, r - b));
      localMix *= ((1.0 as f32) - warm * skinProt * (0.65 as f32));
    }

    const outR: f32 = lerpf(r, lr, clampf(localMix, 0.0, 1.5)) * a;
    const outG: f32 = lerpf(g, lg, clampf(localMix, 0.0, 1.5)) * a;
    const outB: f32 = lerpf(b, lb, clampf(localMix, 0.0, 1.5)) * a;
    store<f32>(src, Mathf.max(0.0, outR));
    store<f32>(src + 4, Mathf.max(0.0, outG));
    store<f32>(src + 8, Mathf.max(0.0, outB));
  }
  return 0;
}
