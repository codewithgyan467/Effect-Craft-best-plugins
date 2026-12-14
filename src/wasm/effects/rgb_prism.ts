import {
  allocScratch,
  clampf,
  hash21,
  paramF32,
  sampleBilinear
} from "../common/ec_abi";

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

  const sc = scale as f32;
  const aberr = Mathf.max(0.0, paramF32(params, 0)) * sc;
  const radAngle = (paramF32(params, 1) * 3.1415927) / 180.0;
  const radial = clampf(paramF32(params, 2) / 100.0, 0.0, 1.0);
  const edgeGlow = clampf(paramF32(params, 3) / 100.0, 0.0, 1.0);
  const shake = Mathf.max(0.0, paramF32(params, 4)) * sc;
  const speed = Mathf.max(0.0, paramF32(params, 5));

  if (aberr <= 0.001 && shake <= 0.001) return 0;

  const pxBase = pixels as usize;
  const frameBytes = ((width as usize) * (height as usize)) << 4;
  const scratch = allocScratch(frameBytes + 48);
  memory.copy(scratch, pxBase, frameBytes);
  const sR = scratch + frameBytes;
  const sG = sR + 16;
  const sB = sR + 32;

  const dirX = Mathf.cos(radAngle);
  const dirY = Mathf.sin(radAngle);
  const fw = width as f32;
  const fh = height as f32;
  const cx: f32 = fw * (0.5 as f32);
  const cy: f32 = fh * (0.5 as f32);
  const invMaxR: f32 = (1.0 as f32) / Mathf.max(1.0, Mathf.sqrt(cx * cx + cy * cy));

  const tStep: f32 = Mathf.floor((time as f32) * speed);
  const jx: f32 = shake > 0.001 ? (hash21(tStep, 13.0, 1.0) - 0.5) * 2.0 * shake : 0.0;
  const jy: f32 = shake > 0.001 ? (hash21(tStep, 29.0, 2.0) - 0.5) * 2.0 * shake : 0.0;

  for (let y = 0; y < height; y++) {
    const fy = (y as f32) + jy;
    const dy = (y as f32) - cy;
    for (let x = 0; x < width; x++) {
      const fx = (x as f32) + jx;
      const dx = (x as f32) - cx;
      const rNorm = Mathf.sqrt(dx * dx + dy * dy) * invMaxR;
      const rx = dx * invMaxR;
      const ry = dy * invMaxR;

      const ox: f32 = (dirX * ((1.0 as f32) - radial) + rx * radial * 2.2) * aberr * ((0.35 as f32) + (0.65 as f32) * rNorm);
      const oy: f32 = (dirY * ((1.0 as f32) - radial) + ry * radial * 2.2) * aberr * ((0.35 as f32) + (0.65 as f32) * rNorm);

      sampleBilinear(scratch, width, height, fx + ox, fy + oy, sR);
      sampleBilinear(scratch, width, height, fx, fy, sG);
      sampleBilinear(scratch, width, height, fx - ox, fy - oy, sB);

      const rr = load<f32>(sR);
      const gg = load<f32>(sG + 4);
      const bb = load<f32>(sB + 8);
      const aa = Mathf.max(load<f32>(sG + 12), Mathf.max(load<f32>(sR + 12), load<f32>(sB + 12)));

      const prismBoost: f32 = edgeGlow * rNorm * (0.38 as f32);
      const dst = pxBase + (((y * width + x) as usize) << 4);
      store<f32>(dst, Mathf.max(0.0, rr + Mathf.max(0.0, rr - gg) * prismBoost));
      store<f32>(dst + 4, Mathf.max(0.0, gg));
      store<f32>(dst + 8, Mathf.max(0.0, bb + Mathf.max(0.0, bb - gg) * prismBoost));
      store<f32>(dst + 12, clampf(aa, 0.0, 1.0));
    }
  }
  return 0;
}
