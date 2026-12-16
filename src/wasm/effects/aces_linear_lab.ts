import { clampf, lerpf, luma, paramF32 } from "../common/ec_abi";

@inline
function toLinear(v: f32, transfer: i32): f32 {
  const c = Mathf.max(0.0, v);
  if (transfer === 1) {
    // Log-C EI 800 approx
    return c > 0.1496582
      ? (Mathf.pow(10.0 as f32, (c - 0.385537) / 0.2471896) - 0.052272) / 5.555556
      : (c - 0.092809) / 5.367655;
  }
  if (transfer === 2) {
    // S-Log3 approx
    return c >= 0.17121
      ? Mathf.pow(10.0 as f32, (c - 0.4106) / 0.255) * 0.19 - 0.01
      : (c - 0.0928) * 0.0125;
  }
  return Mathf.pow(c, 2.2 as f32);
}

@inline
function toneMapChannel(x: f32, mode: i32, rolloff: f32): f32 {
  const v = Mathf.max(0.0, x);
  if (mode === 2) {
    // Soft Neutral shoulder
    const shoulder: f32 = 1.0 + rolloff * (1.2 as f32);
    return clampf(v / (1.0 + v * (rolloff * (0.65 as f32))), 0.0, 1.0) * (1.0 + 0.04 * (1.0 - rolloff) / shoulder);
  }
  if (mode === 1) {
    // Filmic Hable-style toe + shoulder
    const a: f32 = 0.22, b: f32 = 0.30, c: f32 = 0.10, d: f32 = 0.20, e: f32 = 0.01, f: f32 = 0.30;
    const s = v * (1.65 as f32);
    const num = s * (a * s + c * b) + d * e;
    const den = s * (a * s + b) + d * f;
    const mapped = clampf(num / Mathf.max(1e-5, den) - e / f, 0.0, 1.0);
    return lerpf(clampf(v, 0.0, 1.0), clampf(mapped * (1.18 as f32), 0.0, 1.0), rolloff);
  }
  // ACES 2.0 Narkowicz RRT+ODT approximation with highlight compression
  const k = v * (0.98 as f32);
  const numA = k * ((2.51 as f32) * k + (0.03 as f32));
  const denA = k * ((2.43 as f32) * k + (0.59 as f32)) + (0.14 as f32);
  const aces = clampf(numA / Mathf.max(1e-5, denA), 0.0, 1.0);
  return lerpf(clampf(v, 0.0, 1.0), aces, (0.35 as f32) + (0.65 as f32) * rolloff);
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

  const transfer = Mathf.round(paramF32(params, 0)) as i32;
  const ev = clampf(paramF32(params, 1), -6.0, 6.0);
  const contrast = clampf(paramF32(params, 2), 0.25, 3.0);
  const rolloff = clampf(paramF32(params, 3) / (100.0 as f32), 0.0, 1.0);
  const satPres = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 1.0);
  const tonemap = Mathf.round(paramF32(params, 5)) as i32;
  const mix = clampf(paramF32(params, 6) / (100.0 as f32), 0.0, 1.0);

  if (mix <= 0.0005) return 0;

  const gain: f32 = Mathf.pow(2.0 as f32, ev);
  const pivotLin: f32 = 0.18;
  const invGamma: f32 = (1.0 as f32) / (2.2 as f32);
  const count = width * height;
  const pxBase = pixels as usize;

  for (let i = 0; i < count; i++) {
    const dp = pxBase + ((i as usize) << 4);
    const or = load<f32>(dp);
    const og = load<f32>(dp + 4);
    const ob = load<f32>(dp + 8);
    const oa = load<f32>(dp + 12);
    if (oa <= 1e-5) continue;

    const invA = (1.0 as f32) / oa;
    const r0 = Mathf.max(0.0, or * invA);
    const g0 = Mathf.max(0.0, og * invA);
    const b0 = Mathf.max(0.0, ob * invA);

    let lr = toLinear(r0, transfer) * gain;
    let lg = toLinear(g0, transfer) * gain;
    let lb = toLinear(b0, transfer) * gain;

    // Scene-referred contrast around 18% middle gray
    lr = pivotLin * Mathf.pow(Mathf.max(1e-5, lr / pivotLin), contrast);
    lg = pivotLin * Mathf.pow(Mathf.max(1e-5, lg / pivotLin), contrast);
    lb = pivotLin * Mathf.pow(Mathf.max(1e-5, lb / pivotLin), contrast);

    // Subtle AP1 crosstalk desaturation in bright highlights
    const ly = luma(lr, lg, lb);
    const hiDesat = clampf((ly - (0.8 as f32)) * (0.28 as f32) * rolloff * ((1.0 as f32) - satPres * (0.5 as f32)), 0.0, 0.55);
    lr = lerpf(lr, ly, hiDesat);
    lg = lerpf(lg, ly, hiDesat);
    lb = lerpf(lb, ly, hiDesat);

    // Gamut luminance preservation across tone map
    let mr = toneMapChannel(lr, tonemap, rolloff);
    let mg = toneMapChannel(lg, tonemap, rolloff);
    let mb = toneMapChannel(lb, tonemap, rolloff);

    const linY = toneMapChannel(ly, tonemap, rolloff);
    const mapY = Mathf.max(1e-5, luma(mr, mg, mb));
    const chromaRatio = lerpf(1.0, linY / mapY, satPres * (0.45 as f32));
    mr = clampf(Mathf.pow(clampf(mr * chromaRatio, 0.0, 1.0), invGamma), 0.0, 1.0);
    mg = clampf(Mathf.pow(clampf(mg * chromaRatio, 0.0, 1.0), invGamma), 0.0, 1.0);
    mb = clampf(Mathf.pow(clampf(mb * chromaRatio, 0.0, 1.0), invGamma), 0.0, 1.0);

    store<f32>(dp, lerpf(or, mr * oa, mix));
    store<f32>(dp + 4, lerpf(og, mg * oa, mix));
    store<f32>(dp + 8, lerpf(ob, mb * oa, mix));
  }
  return 0;
}
