import {
  clampf,
  fractf,
  lerpf,
  luma,
  paramF32
} from "../common/ec_abi";

@inline
function skinWeight(r: f32, g: f32, b: f32): f32 {
  const mx = Mathf.max(r, Mathf.max(g, b));
  const mn = Mathf.min(r, Mathf.min(g, b));
  if (mx - mn < 0.06) return 0.0;
  // Warm peach/tan heuristic: R > G > B and controlled ratio
  if (r <= g || g <= b) return 0.0;
  const rgDiff = r - g;
  const gbDiff = g - b;
  const w1 = clampf((rgDiff - (0.02 as f32)) * (5.5 as f32), 0.0, 1.0);
  const w2 = clampf(gbDiff * (5.0 as f32), 0.0, 1.0);
  const w3 = clampf((1.0 as f32) - Mathf.abs(rgDiff - (0.14 as f32)) * (3.2 as f32), 0.0, 1.0);
  return w1 * w2 * w3;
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
  if (nparams < 20 || width <= 0 || height <= 0) return 1;

  const preset = Mathf.round(paramF32(params, 0)) as i32;
  let c0r = clampf(paramF32(params, 1), 0.0, 1.0);
  let c0g = clampf(paramF32(params, 2), 0.0, 1.0);
  let c0b = clampf(paramF32(params, 3), 0.0, 1.0);

  let c1r = clampf(paramF32(params, 5), 0.0, 1.0);
  let c1g = clampf(paramF32(params, 6), 0.0, 1.0);
  let c1b = clampf(paramF32(params, 7), 0.0, 1.0);

  let c2r = clampf(paramF32(params, 9), 0.0, 1.0);
  let c2g = clampf(paramF32(params, 10), 0.0, 1.0);
  let c2b = clampf(paramF32(params, 11), 0.0, 1.0);

  let c3r = clampf(paramF32(params, 13), 0.0, 1.0);
  let c3g = clampf(paramF32(params, 14), 0.0, 1.0);
  let c3b = clampf(paramF32(params, 15), 0.0, 1.0);

  if (preset == 1) {
    // Cyber Neon Duotone
    c0r = 0.03; c0g = 0.05; c0b = 0.16;
    c1r = 0.12; c1g = 0.36; c1b = 0.78;
    c2r = 0.88; c2g = 0.22; c2b = 0.62;
    c3r = 0.98; c3g = 0.94; c3b = 0.88;
  } else if (preset == 2) {
    // Vintage Chrome Split
    c0r = 0.04; c0g = 0.10; c0b = 0.12;
    c1r = 0.22; c1g = 0.42; c1b = 0.44;
    c2r = 0.90; c2g = 0.56; c2b = 0.28;
    c3r = 1.00; c3g = 0.95; c3b = 0.82;
  } else if (preset == 3) {
    // Thermal Infrared
    c0r = 0.05; c0g = 0.02; c0b = 0.24;
    c1r = 0.72; c1g = 0.06; c1b = 0.46;
    c2r = 0.98; c2g = 0.52; c2b = 0.06;
    c3r = 1.00; c3g = 0.98; c3b = 0.76;
  } else if (preset >= 4) {
    // Obsidian Gold
    c0r = 0.03; c0g = 0.03; c0b = 0.04;
    c1r = 0.32; c1g = 0.22; c1b = 0.10;
    c2r = 0.86; c2g = 0.66; c2b = 0.24;
    c3r = 1.00; c3g = 0.95; c3b = 0.74;
  }

  const phase = paramF32(params, 17) / (100.0 as f32);
  const skinProtect = clampf(paramF32(params, 18) / (100.0 as f32), 0.0, 1.0);
  const mix = clampf(paramF32(params, 19) / (100.0 as f32), 0.0, 1.0);

  if (mix <= 0.0005) return 0;

  const cyclic = Mathf.abs(phase) > 0.005;
  const count = width * height;
  const pxBase = pixels as usize;

  for (let i = 0; i < count; i++) {
    const dp = pxBase + ((i as usize) << 4);
    const origR = load<f32>(dp);
    const origG = load<f32>(dp + 4);
    const origB = load<f32>(dp + 8);
    const a = load<f32>(dp + 12);
    if (a <= 1e-5) continue;

    const invA = (1.0 as f32) / a;
    const r = Mathf.max(0.0, origR * invA);
    const g = Mathf.max(0.0, origG * invA);
    const b = Mathf.max(0.0, origB * invA);
    const y = clampf(luma(r, g, b), 0.0, 1.0);

    let mr: f32 = 0.0;
    let mg: f32 = 0.0;
    let mb: f32 = 0.0;

    if (!cyclic) {
      if (y < (0.35 as f32)) {
        const u = y / (0.35 as f32);
        mr = lerpf(c0r, c1r, u); mg = lerpf(c0g, c1g, u); mb = lerpf(c0b, c1b, u);
      } else if (y < (0.72 as f32)) {
        const u = (y - (0.35 as f32)) / (0.37 as f32);
        mr = lerpf(c1r, c2r, u); mg = lerpf(c1g, c2g, u); mb = lerpf(c1b, c2b, u);
      } else {
        const u = (y - (0.72 as f32)) / (0.28 as f32);
        mr = lerpf(c2r, c3r, u); mg = lerpf(c2g, c3g, u); mb = lerpf(c2b, c3b, u);
      }
    } else {
      const t = fractf(y + phase);
      if (t < (0.25 as f32)) {
        const u = t * (4.0 as f32);
        mr = lerpf(c0r, c1r, u); mg = lerpf(c0g, c1g, u); mb = lerpf(c0b, c1b, u);
      } else if (t < (0.50 as f32)) {
        const u = (t - (0.25 as f32)) * (4.0 as f32);
        mr = lerpf(c1r, c2r, u); mg = lerpf(c1g, c2g, u); mb = lerpf(c1b, c2b, u);
      } else if (t < (0.75 as f32)) {
        const u = (t - (0.50 as f32)) * (4.0 as f32);
        mr = lerpf(c2r, c3r, u); mg = lerpf(c2g, c3g, u); mb = lerpf(c2b, c3b, u);
      } else {
        const u = (t - (0.75 as f32)) * (4.0 as f32);
        mr = lerpf(c3r, c0r, u); mg = lerpf(c3g, c0g, u); mb = lerpf(c3b, c0b, u);
      }
    }

    const sW = skinProtect > 0.005 ? skinWeight(r, g, b) * skinProtect : 0.0;
    const effMix = mix * ((1.0 as f32) - sW);

    store<f32>(dp, lerpf(origR, mr * a, effMix));
    store<f32>(dp + 4, lerpf(origG, mg * a, effMix));
    store<f32>(dp + 8, lerpf(origB, mb * a, effMix));
  }

  return 0;
}
