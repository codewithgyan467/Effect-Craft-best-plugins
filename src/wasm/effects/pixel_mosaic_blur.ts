import { allocScratch, clampCoord, clampf, lerpf, paramF32 } from "../common/ec_abi";

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  _time: f64,
  scale: f64
): i32 {
  if (nparams < 5 || width <= 0 || height <= 0) return 1;

  const blk: f32 = Mathf.max(1.0, paramF32(params, 0) * (scale as f32));
  const asp: f32 = Mathf.max(0.3, paramF32(params, 1));
  const gridAmt: f32 = clampf(paramF32(params, 2) / (100.0 as f32), 0.0, 1.0);
  const levels: f32 = Mathf.max(2.0, Mathf.round(paramF32(params, 3)));
  const mix: f32 = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 1.0);
  if (mix <= 0.0005 || blk <= 1.05) return 0;

  const bw: f32 = Mathf.max(1.0, blk * asp);
  const bh: f32 = Mathf.max(1.0, blk);

  const count = width * height;
  const pxBase = pixels as usize;
  const scratch = allocScratch((count as usize) << 4);
  memory.copy(scratch, pxBase, (count as usize) << 4);

  for (let y = 0; y < height; y++) {
    const cy = Math.floor(((Math.floor((y as f32) / bh) + (0.5 as f32)) * bh)) as i32;
    const sy = clampCoord(cy, height);
    const edgeY = (y as f32) - Math.floor((y as f32) / bh) * bh < (1.0 as f32);

    for (let x = 0; x < width; x++) {
      const cx = Math.floor(((Math.floor((x as f32) / bw) + (0.5 as f32)) * bw)) as i32;
      const sx = clampCoord(cx, width);
      const edgeX = (x as f32) - Math.floor((x as f32) / bw) * bw < (1.0 as f32);

      const src = scratch + (((sy * width + sx) as usize) << 4);
      const dst = pxBase + (((y * width + x) as usize) << 4);

      const or = load<f32>(dst);
      const og = load<f32>(dst + 4);
      const ob = load<f32>(dst + 8);
      const oa = load<f32>(dst + 12);

      const sa = load<f32>(src + 12);
      let mr: f32 = load<f32>(src);
      let mg: f32 = load<f32>(src + 4);
      let mb: f32 = load<f32>(src + 8);

      if (sa > 1e-5 && levels < 64.0) {
        mr = (Mathf.floor(clampf(mr / sa, 0.0, 1.0) * levels) / levels) * sa;
        mg = (Mathf.floor(clampf(mg / sa, 0.0, 1.0) * levels) / levels) * sa;
        mb = (Mathf.floor(clampf(mb / sa, 0.0, 1.0) * levels) / levels) * sa;
      }

      if (gridAmt > 0.001 && (edgeX || edgeY)) {
        const dim: f32 = (1.0 as f32) - gridAmt * (0.42 as f32);
        mr *= dim;
        mg *= dim;
        mb *= dim;
      }

      store<f32>(dst, lerpf(or, mr, mix));
      store<f32>(dst + 4, lerpf(og, mg, mix));
      store<f32>(dst + 8, lerpf(ob, mb, mix));
      store<f32>(dst + 12, lerpf(oa, sa, mix));
    }
  }
  return 0;
}
