import { clampf, hash21, lerpf, luma, paramF32 } from "../common/ec_abi";

@inline
function mapPalette(t: f32, pal: i32, outIdx: i32): f32 {
  // 4-stop thermal color ramp
  let r0: f32 = 0.04, g0: f32 = 0.02, b0: f32 = 0.22;
  let r1: f32 = 0.56, g1: f32 = 0.06, b1: f32 = 0.72;
  let r2: f32 = 0.98, g2: f32 = 0.42, b2: f32 = 0.05;
  let r3: f32 = 1.00, g3: f32 = 0.96, b3: f32 = 0.72;

  if (pal === 1) {
    r0 = 0.03; g0 = 0.03; b0 = 0.14;
    r1 = 0.14; g1 = 0.45; b1 = 0.98;
    r2 = 0.92; g2 = 0.18; b2 = 0.88;
    r3 = 0.98; g3 = 0.92; b3 = 1.00;
  } else if (pal === 2) {
    r0 = 0.02; g0 = 0.08; b0 = 0.06;
    r1 = 0.08; g1 = 0.62; b1 = 0.45;
    r2 = 0.74; g2 = 0.96; b2 = 0.12;
    r3 = 0.98; g3 = 1.00; b3 = 0.85;
  } else if (pal === 3) {
    r0 = 0.02; g0 = 0.05; b0 = 0.16;
    r1 = 0.06; g1 = 0.54; b1 = 0.92;
    r2 = 0.34; g2 = 0.94; b2 = 0.98;
    r3 = 1.00; g3 = 1.00; b3 = 1.00;
  }

  let seg: f32;
  let aR: f32, aG: f32, aB: f32, bR: f32, bG: f32, bB: f32;
  if (t < 0.34) {
    seg = t / 0.34;
    aR = r0; aG = g0; aB = b0; bR = r1; bG = g1; bB = b1;
  } else if (t < 0.72) {
    seg = (t - 0.34) / 0.38;
    aR = r1; aG = g1; aB = b1; bR = r2; bG = g2; bB = b2;
  } else {
    seg = (t - 0.72) / 0.28;
    aR = r2; aG = g2; aB = b2; bR = r3; bG = g3; bB = b3;
  }
  if (outIdx === 0) return lerpf(aR, bR, seg);
  if (outIdx === 1) return lerpf(aG, bG, seg);
  return lerpf(aB, bB, seg);
}

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  time: f64,
  _scale: f64
): i32 {
  if (nparams < 5 || width <= 0 || height <= 0) return 1;

  const pal = Mathf.round(paramF32(params, 0)) as i32;
  const contrast: f32 = Mathf.max(0.1, paramF32(params, 1) / (100.0 as f32));
  const shift: f32 = paramF32(params, 2) / (100.0 as f32);
  const noiseAmt: f32 = clampf(paramF32(params, 3) / (100.0 as f32), 0.0, 0.6);
  const mix: f32 = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 1.0);
  if (mix <= 0.0005) return 0;

  const pxBase = pixels as usize;
  const tSeed = (time * 24.0) as f32;

  for (let y = 0; y < height; y++) {
    const scan: f32 = ((y & 1) === 0 ? (0.02 as f32) : (-0.02 as f32)) * noiseAmt;
    for (let x = 0; x < width; x++) {
      const ptr = pxBase + (((y * width + x) as usize) << 4);
      const a = load<f32>(ptr + 12);
      if (a <= 1e-5) continue;

      const or = load<f32>(ptr) / a;
      const og = load<f32>(ptr + 4) / a;
      const ob = load<f32>(ptr + 8) / a;

      let yVal: f32 = (luma(or, og, ob) - (0.5 as f32)) * contrast + (0.5 as f32) + shift;
      if (noiseAmt > 0.001) {
        yVal += (hash21(x as f32, y as f32, tSeed) - (0.5 as f32)) * noiseAmt * (0.25 as f32) + scan;
      }
      const heat = clampf(yVal, 0.0, 1.0);

      const tr = mapPalette(heat, pal, 0);
      const tg = mapPalette(heat, pal, 1);
      const tb = mapPalette(heat, pal, 2);

      store<f32>(ptr, Mathf.max(0.0, lerpf(or, tr, mix)) * a);
      store<f32>(ptr + 4, Mathf.max(0.0, lerpf(og, tg, mix)) * a);
      store<f32>(ptr + 8, Mathf.max(0.0, lerpf(ob, tb, mix)) * a);
    }
  }
  return 0;
}
