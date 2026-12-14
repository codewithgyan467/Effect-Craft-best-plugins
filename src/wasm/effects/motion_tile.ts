import {
  allocScratch,
  clampf,
  lerpf,
  paramF32,
  sampleBilinear,
  smoothstep
} from "../common/ec_abi";

@inline
function mapTileUV(uv: f32, mode: i32): f32 {
  if (mode == 2) {
    return clampf(uv, 0.0, 1.0);
  }
  if (mode == 1) {
    let w = uv % (1.0 as f32);
    if (w < 0.0) w += (1.0 as f32);
    return w;
  }
  // Mirror fold in [0, 1]
  let m = uv % (2.0 as f32);
  if (m < 0.0) m += (2.0 as f32);
  if (m > 1.0) m = (2.0 as f32) - m;
  return clampf(m, 0.0, 1.0);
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
  if (nparams < 6 || width <= 0 || height <= 0) return 1;

  const mode = Mathf.round(paramF32(params, 0)) as i32;
  const tileX = Mathf.max(0.25, paramF32(params, 1) / (100.0 as f32));
  const tileY = Mathf.max(0.25, paramF32(params, 2) / (100.0 as f32));
  const phaseX = paramF32(params, 3) / (100.0 as f32);
  const phaseY = paramF32(params, 4) / (100.0 as f32);
  const featherPct = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 0.5);

  const count = width * height;
  const pxBase = pixels as usize;
  const rgbaBytes = (count as usize) << 4;
  const scratch = allocScratch(rgbaBytes + 32);
  const srcCopy = scratch;
  const tmpMain = scratch + rgbaBytes;
  const tmpSeam = tmpMain + 16;

  memory.copy(srcCopy, pxBase, rgbaBytes);

  const wMax = (width - 1) as f32;
  const hMax = (height - 1) as f32;
  const invW = (1.0 as f32) / Mathf.max(1.0, width as f32);
  const invH = (1.0 as f32) / Mathf.max(1.0, height as f32);

  for (let y = 0; y < height; y++) {
    const rawV = (((y as f32) + (0.5 as f32)) * invH - (0.5 as f32)) * tileY + (0.5 as f32) + phaseY;
    const mv = mapTileUV(rawV, mode);
    const fy = mv * hMax;

    for (let x = 0; x < width; x++) {
      const rawU = (((x as f32) + (0.5 as f32)) * invW - (0.5 as f32)) * tileX + (0.5 as f32) + phaseX;
      const mu = mapTileUV(rawU, mode);
      const fx = mu * wMax;

      sampleBilinear(srcCopy, width, height, fx, fy, tmpMain);
      let r = load<f32>(tmpMain);
      let g = load<f32>(tmpMain + 4);
      let b = load<f32>(tmpMain + 8);
      let a = load<f32>(tmpMain + 12);

      // Soften seam boundaries on Mirror/Wrap when feather > 0
      if (featherPct > 0.002 && mode < 2) {
        const edgeX = Mathf.min(mu, (1.0 as f32) - mu);
        const edgeY = Mathf.min(mv, (1.0 as f32) - mv);
        const minEdge = Mathf.min(edgeX, edgeY);
        if (minEdge < featherPct) {
          const seamBlend = smoothstep(0.0, featherPct, minEdge) * (0.5 as f32) + (0.5 as f32);
          const oppU = edgeX < edgeY ? ((1.0 as f32) - mu) : mu;
          const oppV = edgeY <= edgeX ? ((1.0 as f32) - mv) : mv;
          sampleBilinear(srcCopy, width, height, oppU * wMax, oppV * hMax, tmpSeam);
          r = lerpf(load<f32>(tmpSeam), r, seamBlend);
          g = lerpf(load<f32>(tmpSeam + 4), g, seamBlend);
          b = lerpf(load<f32>(tmpSeam + 8), b, seamBlend);
          a = lerpf(load<f32>(tmpSeam + 12), a, seamBlend);
        }
      }

      const dp = pxBase + (((y * width + x) as usize) << 4);
      store<f32>(dp, r);
      store<f32>(dp + 4, g);
      store<f32>(dp + 8, b);
      store<f32>(dp + 12, clampf(a, 0.0, 1.0));
    }
  }

  return 0;
}
