import { allocScratch, clampf, hash21, lerpf, luma, paramF32, smoothstep } from "../common/ec_abi";

@inline
function lumAt(pxBase: usize, w: i32, h: i32, x: i32, y: i32): f32 {
  const cx = x < 0 ? 0 : x >= w ? w - 1 : x;
  const cy = y < 0 ? 0 : y >= h ? h - 1 : y;
  const p = pxBase + (((cy * w + cx) as usize) << 4);
  return luma(load<f32>(p), load<f32>(p + 4), load<f32>(p + 8));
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
  if (nparams < 6 || width <= 0 || height <= 0) return 1;

  const mode = Mathf.round(paramF32(params, 0)) as i32;
  const inkStr = clampf(paramF32(params, 1) / (100.0 as f32), 0.0, 1.0);
  const thresh = clampf(paramF32(params, 2) / (100.0 as f32), 0.01, 0.8);
  const wash = clampf(paramF32(params, 3) / (100.0 as f32), 0.0, 1.0);
  const hatch = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 1.0);
  const mix = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.0);
  if (mix <= 0.0005) return 0;

  let paperR: f32 = 0.96, paperG: f32 = 0.94, paperB: f32 = 0.89;
  let inkR: f32 = 0.09, inkG: f32 = 0.10, inkB: f32 = 0.13;
  if (mode === 1) {
    paperR = 0.08; paperG = 0.08; paperB = 0.10;
    inkR = 0.94; inkG = 0.92; inkB = 0.88;
  } else if (mode === 2) {
    paperR = 0.99; paperG = 0.99; paperB = 1.0;
    inkR = 0.03; inkG = 0.03; inkB = 0.04;
  } else if (mode === 3) {
    paperR = 0.04; paperG = 0.16; paperB = 0.36;
    inkR = 0.68; inkG = 0.93; inkB = 1.0;
  }

  const count = width * height;
  const pxBase = pixels as usize;
  const lumBuf = allocScratch((count as usize) * 4);
  for (let i = 0; i < count; i++) {
    const p = pxBase + ((i as usize) << 4);
    store<f32>(lumBuf + ((i as usize) << 2), luma(load<f32>(p), load<f32>(p + 4), load<f32>(p + 8)));
  }

  const scF: f32 = Mathf.max(0.4, scale as f32);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const gx =
        lumAt(pxBase, width, height, x + 1, y - 1) +
        (2.0 as f32) * lumAt(pxBase, width, height, x + 1, y) +
        lumAt(pxBase, width, height, x + 1, y + 1) -
        lumAt(pxBase, width, height, x - 1, y - 1) -
        (2.0 as f32) * lumAt(pxBase, width, height, x - 1, y) -
        lumAt(pxBase, width, height, x - 1, y + 1);
      const gy =
        lumAt(pxBase, width, height, x - 1, y + 1) +
        (2.0 as f32) * lumAt(pxBase, width, height, x, y + 1) +
        lumAt(pxBase, width, height, x + 1, y + 1) -
        lumAt(pxBase, width, height, x - 1, y - 1) -
        (2.0 as f32) * lumAt(pxBase, width, height, x, y - 1) -
        lumAt(pxBase, width, height, x + 1, y - 1);

      const idx = y * width + x;
      const lum = load<f32>(lumBuf + ((idx as usize) << 2));
      const mag = Mathf.sqrt(gx * gx + gy * gy);
      const edge = smoothstep(thresh * (0.45 as f32), thresh * (1.85 as f32), mag) * inkStr;

      let shade: f32 = 0.0;
      if (hatch > 0.01 && lum < (0.58 as f32)) {
        const diag = ((x + y) as f32) / Mathf.max(1.0, (4.5 as f32) * scF);
        const line = smoothstep(0.65, 0.92, Mathf.abs(Mathf.sin(diag * (3.14159 as f32))));
        const darkW = ((0.58 as f32) - lum) / (0.58 as f32);
        shade = line * darkW * hatch * (0.72 as f32);
      }

      const paperGrain = (hash21(x as f32, y as f32, 3.0) - (0.5 as f32)) * (0.045 as f32);
      const inkMask = clampf(edge + shade, 0.0, 1.0);

      const src = pxBase + ((idx as usize) << 4);
      const sr = load<f32>(src);
      const sg = load<f32>(src + 4);
      const sb = load<f32>(src + 8);
      const sa = load<f32>(src + 12);

      const baseR = clampf(lerpf(paperR + paperGrain, sr, wash * (0.85 as f32)), 0.0, 1.0);
      const baseG = clampf(lerpf(paperG + paperGrain, sg, wash * (0.85 as f32)), 0.0, 1.0);
      const baseB = clampf(lerpf(paperB + paperGrain, sb, wash * (0.85 as f32)), 0.0, 1.0);

      const outR = lerpf(baseR, inkR, inkMask);
      const outG = lerpf(baseG, inkG, inkMask);
      const outB = lerpf(baseB, inkB, inkMask);

      store<f32>(src, clampf(lerpf(sr, outR, mix), 0.0, 1.0));
      store<f32>(src + 4, clampf(lerpf(sg, outG, mix), 0.0, 1.0));
      store<f32>(src + 8, clampf(lerpf(sb, outB, mix), 0.0, 1.0));
      store<f32>(src + 12, sa);
    }
  }
  return 0;
}
