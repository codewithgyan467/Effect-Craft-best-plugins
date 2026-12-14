import {
  allocScratch,
  clampf,
  expBlurRGB,
  lerpf,
  luma,
  paramF32,
  smoothstep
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
  if (nparams < 8 || width <= 0 || height <= 0) return 1;

  const threshold = clampf(paramF32(params, 0) / (100.0 as f32), 0.0, 1.0);
  const baseRadius = Mathf.max(1.0, paramF32(params, 1) * clampf(scale as f32, 0.25, 4.0));
  const exposure = Mathf.max(0.0, paramF32(params, 2) / (100.0 as f32));
  const falloff = clampf(paramF32(params, 3) / (100.0 as f32), 0.1, 1.0);
  const chroma = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 1.0);
  const aspect = clampf(paramF32(params, 5) / (100.0 as f32), 0.3, 2.0);
  const unmult = Mathf.round(paramF32(params, 6)) as i32;
  const mix = clampf(paramF32(params, 7) / (100.0 as f32), 0.0, 1.0);

  if (mix <= 0.0005 || exposure <= 0.0005) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const rgbBytes = (count as usize) * 12;
  const scratch = allocScratch(rgbBytes * 3);
  const seedBuf = scratch;
  const workBuf = scratch + rgbBytes;
  const accumBuf = scratch + rgbBytes * 2;

  // Pass 1: Extract luminance-thresholded HDR glow energy
  for (let i = 0; i < count; i++) {
    const src = pxBase + ((i as usize) << 4);
    const dst = seedBuf + (i as usize) * 12;
    const ac = accumBuf + (i as usize) * 12;
    store<f32>(ac, 0.0);
    store<f32>(ac + 4, 0.0);
    store<f32>(ac + 8, 0.0);

    const a = load<f32>(src + 12);
    if (a <= 1e-5) {
      store<f32>(dst, 0.0);
      store<f32>(dst + 4, 0.0);
      store<f32>(dst + 8, 0.0);
      continue;
    }
    const r = Mathf.max(0.0, load<f32>(src) / a);
    const g = Mathf.max(0.0, load<f32>(src + 4) / a);
    const b = Mathf.max(0.0, load<f32>(src + 8) / a);
    const y = luma(r, g, b);
    const mask = smoothstep(threshold - (0.14 as f32), threshold + (0.18 as f32), y) * a;
    const knee = mask * ((0.55 as f32) + Mathf.max(0.0, y - threshold * (0.6 as f32)));
    store<f32>(dst, r * knee);
    store<f32>(dst + 4, g * knee);
    store<f32>(dst + 8, b * knee);
  }

  // Pass 2: 4-octave multi-scale pyramid with inverse-square octave weighting
  const scales: f32[] = [0.16, 0.42, 0.90, 1.75];
  let totalWeight: f32 = 0.0;
  const invExp = (0.45 as f32) + falloff * (1.55 as f32);

  for (let oct = 0; oct < 4; oct++) {
    const mult = scales[oct];
    const rMain = Mathf.max(0.5, baseRadius * mult);
    const rx = Mathf.max(0.5, rMain * aspect);
    const ry = Mathf.max(0.5, rMain / aspect);
    const octWeight = (1.0 as f32) / Mathf.pow((oct as f32) + (1.0 as f32), invExp);
    totalWeight += octWeight;

    memory.copy(workBuf, seedBuf, rgbBytes);
    expBlurRGB(workBuf, width, height, rx, ry);

    // Chroma shift gently widens red halo and tightens blue core on upper octaves
    const rBoost = octWeight * ((1.0 as f32) + chroma * ((oct as f32) - (1.2 as f32)) * (0.28 as f32));
    const gBoost = octWeight;
    const bBoost = octWeight * ((1.0 as f32) - chroma * ((oct as f32) - (1.2 as f32)) * (0.25 as f32));

    for (let i = 0; i < count; i++) {
      const wp = workBuf + (i as usize) * 12;
      const ap = accumBuf + (i as usize) * 12;
      store<f32>(ap, load<f32>(ap) + load<f32>(wp) * Mathf.max(0.05, rBoost));
      store<f32>(ap + 4, load<f32>(ap + 4) + load<f32>(wp + 4) * gBoost);
      store<f32>(ap + 8, load<f32>(ap + 8) + load<f32>(wp + 8) * Mathf.max(0.05, bBoost));
    }
  }

  const normExp = exposure / Mathf.max(0.001, totalWeight);

  // Pass 3: Filmic soft-Reinhard additive glow composite (or unmult alpha output)
  for (let i = 0; i < count; i++) {
    const src = pxBase + ((i as usize) << 4);
    const ap = accumBuf + (i as usize) * 12;
    const origR = load<f32>(src);
    const origG = load<f32>(src + 4);
    const origB = load<f32>(src + 8);
    const origA = load<f32>(src + 12);

    const gr = load<f32>(ap) * normExp;
    const gg = load<f32>(ap + 4) * normExp;
    const gb = load<f32>(ap + 8) * normExp;

    // Filmic rolloff avoids flat white clipping at high exposures
    const fr = gr / ((1.0 as f32) + gr * (0.38 as f32));
    const fg = gg / ((1.0 as f32) + gg * (0.38 as f32));
    const fb = gb / ((1.0 as f32) + gb * (0.38 as f32));

    let outR: f32 = 0.0;
    let outG: f32 = 0.0;
    let outB: f32 = 0.0;
    let outA: f32 = 0.0;

    if (unmult === 1) {
      const glowA = clampf(Mathf.max(fr, Mathf.max(fg, fb)), 0.0, 1.0);
      outR = clampf(fr, 0.0, 1.0);
      outG = clampf(fg, 0.0, 1.0);
      outB = clampf(fb, 0.0, 1.0);
      outA = glowA;
    } else {
      outR = origR + fr * ((1.0 as f32) - clampf(origR, 0.0, 0.9) * (0.35 as f32));
      outG = origG + fg * ((1.0 as f32) - clampf(origG, 0.0, 0.9) * (0.35 as f32));
      outB = origB + fb * ((1.0 as f32) - clampf(origB, 0.0, 0.9) * (0.35 as f32));
      const glowA = clampf(luma(fr, fg, fb) * (0.85 as f32), 0.0, 1.0);
      outA = clampf(origA + glowA * ((1.0 as f32) - origA), 0.0, 1.0);
    }

    store<f32>(src, clampf(lerpf(origR, outR, mix), 0.0, 4.0));
    store<f32>(src + 4, clampf(lerpf(origG, outG, mix), 0.0, 4.0));
    store<f32>(src + 8, clampf(lerpf(origB, outB, mix), 0.0, 4.0));
    store<f32>(src + 12, clampf(lerpf(origA, outA, mix), 0.0, 1.0));
  }
  return 0;
}
