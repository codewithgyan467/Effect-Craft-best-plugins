import { allocScratch, clampf, expBlurRGB, lerpf, luma, paramF32, smoothstep } from "../common/ec_abi";

@inline
function sampleLum(pxBase: usize, width: i32, height: i32, x: i32, y: i32): f32 {
  const cx = x < 0 ? 0 : x >= width ? width - 1 : x;
  const cy = y < 0 ? 0 : y >= height ? height - 1 : y;
  const ptr = pxBase + (((cy * width + cx) as usize) << 4);
  const a = load<f32>(ptr + 12);
  if (a <= 1e-5) return 0.0;
  return luma(load<f32>(ptr), load<f32>(ptr + 4), load<f32>(ptr + 8));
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

  const pal = Mathf.round(paramF32(params, 0)) as i32;
  const thresh = clampf(paramF32(params, 1) / 100.0, 0.0, 0.9);
  const radius = Mathf.max(0.5, paramF32(params, 2) * (scale as f32));
  const boost = Mathf.max(0.0, paramF32(params, 3) / 100.0);
  const bgKeep = clampf(paramF32(params, 4) / 100.0, 0.0, 1.0);
  const mix = clampf(paramF32(params, 5) / 100.0, 0.0, 1.0);
  if (mix <= 0.0005) return 0;

  let c1r: f32 = 0.08, c1g: f32 = 0.88, c1b: f32 = 1.0;
  let c2r: f32 = 1.0, c2g: f32 = 0.22, c2b: f32 = 0.68;
  if (pal === 1) {
    c1r = 0.98; c1g = 0.84; c1b = 0.14;
    c2r = 0.20; c2g = 0.96; c2b = 0.45;
  } else if (pal === 2) {
    c1r = 1.0; c1g = 0.48; c1b = 0.10;
    c2r = 0.18; c2g = 0.72; c2b = 1.0;
  } else if (pal === 3) {
    c1r = 1.0; c1g = 1.0; c1b = 1.0;
    c2r = 0.85; c2g = 0.94; c2b = 1.0;
  }

  const count = width * height;
  const pxBase = pixels as usize;
  const edgeBuf = allocScratch((count as usize) * 24);
  const glowBuf = edgeBuf + (count as usize) * 12;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const gx =
        sampleLum(pxBase, width, height, x + 1, y - 1) +
        2.0 * sampleLum(pxBase, width, height, x + 1, y) +
        sampleLum(pxBase, width, height, x + 1, y + 1) -
        sampleLum(pxBase, width, height, x - 1, y - 1) -
        2.0 * sampleLum(pxBase, width, height, x - 1, y) -
        sampleLum(pxBase, width, height, x - 1, y + 1);
      const gy =
        sampleLum(pxBase, width, height, x - 1, y + 1) +
        2.0 * sampleLum(pxBase, width, height, x, y + 1) +
        sampleLum(pxBase, width, height, x + 1, y + 1) -
        sampleLum(pxBase, width, height, x - 1, y - 1) -
        2.0 * sampleLum(pxBase, width, height, x, y - 1) -
        sampleLum(pxBase, width, height, x + 1, y - 1);

      const mag: f32 = Mathf.sqrt(gx * gx + gy * gy);
      const e: f32 = smoothstep(thresh * (0.45 as f32), thresh * (0.45 as f32) + (0.45 as f32), mag);
      const blend: f32 = (0.5 as f32) + (0.5 as f32) * (gx / (mag + (1e-4 as f32)));

      const er = e * lerpf(c1r, c2r, blend);
      const eg = e * lerpf(c1g, c2g, blend);
      const eb = e * lerpf(c1b, c2b, blend);

      const off = ((y * width + x) as usize) * 12;
      store<f32>(edgeBuf + off, er);
      store<f32>(edgeBuf + off + 4, eg);
      store<f32>(edgeBuf + off + 8, eb);
      store<f32>(glowBuf + off, er);
      store<f32>(glowBuf + off + 4, eg);
      store<f32>(glowBuf + off + 8, eb);
    }
  }

  expBlurRGB(glowBuf, width, height, radius, radius);

  for (let i = 0; i < count; i++) {
    const src = pxBase + ((i as usize) << 4);
    const off = (i as usize) * 12;
    const or = load<f32>(src);
    const og = load<f32>(src + 4);
    const ob = load<f32>(src + 8);
    const oa = load<f32>(src + 12);

    const nr = or * bgKeep + load<f32>(edgeBuf + off) * 0.9 + load<f32>(glowBuf + off) * boost;
    const ng = og * bgKeep + load<f32>(edgeBuf + off + 4) * 0.9 + load<f32>(glowBuf + off + 4) * boost;
    const nb = ob * bgKeep + load<f32>(edgeBuf + off + 8) * 0.9 + load<f32>(glowBuf + off + 8) * boost;

    store<f32>(src, Mathf.max(0.0, lerpf(or, nr, mix)));
    store<f32>(src + 4, Mathf.max(0.0, lerpf(og, ng, mix)));
    store<f32>(src + 8, Mathf.max(0.0, lerpf(ob, nb, mix)));
    store<f32>(src + 12, oa);
  }
  return 0;
}
