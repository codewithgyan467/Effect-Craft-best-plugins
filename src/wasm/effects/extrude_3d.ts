import { allocScratch, clampf, clampCoord, lerpf, paramF32 } from "../common/ec_abi";

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  _time: f64,
  scale: f64
): i32 {
  if (nparams < 9 || width <= 0 || height <= 0) return 1;

  const style = Mathf.round(paramF32(params, 0)) as i32;
  const depthRaw = paramF32(params, 1) * clampf(scale as f32, 0.2, 4.0);
  const steps = Mathf.max(0.0, Mathf.min(64.0, Mathf.round(depthRaw))) as i32;
  const angleRad = paramF32(params, 2) * (3.1415927 as f32) / (180.0 as f32);
  const extR = clampf(paramF32(params, 3), 0.0, 1.0);
  const extG = clampf(paramF32(params, 4), 0.0, 1.0);
  const extB = clampf(paramF32(params, 5), 0.0, 1.0);
  const falloff = clampf(paramF32(params, 7) / (100.0 as f32), 0.0, 1.0);
  const mix = clampf(paramF32(params, 8) / (100.0 as f32), 0.0, 1.0);

  if (steps <= 0 || mix <= 0.001) return 0;

  const count = width * height;
  const byteLen = (count as usize) << 4;
  const pxBase = pixels as usize;
  const scratch = allocScratch(byteLen);
  memory.copy(scratch, pxBase, byteLen);

  // March backward against extrude direction in 0.5px sub-steps so diagonal extrusion stays gap-free
  const dirX = -Mathf.cos(angleRad);
  const dirY = -Mathf.sin(angleRad);
  const subSteps = steps * 2;
  const invSteps: f32 = (1.0 as f32) / (subSteps as f32);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const srcPtr = scratch + (((y * width + x) as usize) << 4);
      const srcR = load<f32>(srcPtr);
      const srcG = load<f32>(srcPtr + 4);
      const srcB = load<f32>(srcPtr + 8);
      const srcA = load<f32>(srcPtr + 12);

      if (srcA >= 0.992) continue;

      let hitT: f32 = -1.0;
      let hitR: f32 = extR;
      let hitG: f32 = extG;
      let hitB: f32 = extB;
      let hitA: f32 = 0.0;

      for (let s = 1; s <= subSteps; s++) {
        const dist = (s as f32) * (0.5 as f32);
        const sx = Mathf.round((x as f32) + dirX * dist) as i32;
        const sy = Mathf.round((y as f32) + dirY * dist) as i32;
        if (sx < 0 || sx >= width || sy < 0 || sy >= height) continue;
        const sp = scratch + (((clampCoord(sy, height) * width + clampCoord(sx, width)) as usize) << 4);
        const sa = load<f32>(sp + 12);
        if (sa > 0.12) {
          hitT = (s as f32) * invSteps;
          hitR = load<f32>(sp);
          hitG = load<f32>(sp + 4);
          hitB = load<f32>(sp + 8);
          hitA = sa;
          break;
        }
      }

      if (hitT < 0.0) continue;

      let sideR: f32 = extR;
      let sideG: f32 = extG;
      let sideB: f32 = extB;

      if (style === 1) {
        // Studio Metallic: tint blended with face highlight + gradient step
        const shade = (1.0 as f32) - hitT * ((0.35 as f32) + falloff * (0.45 as f32));
        const bevel = hitT < 0.14 ? (1.22 as f32) : shade;
        sideR = clampf(lerpf(extR, hitR / Mathf.max(0.15, hitA), 0.35) * bevel, 0.0, 1.0);
        sideG = clampf(lerpf(extG, hitG / Mathf.max(0.15, hitA), 0.35) * bevel, 0.0, 1.0);
        sideB = clampf(lerpf(extB, hitB / Mathf.max(0.15, hitA), 0.35) * bevel, 0.0, 1.0);
      } else if (style === 2) {
        // Cyber Chrome: striped metallic band
        const band = (0.55 as f32) + (0.45 as f32) * Mathf.cos(hitT * (9.42 as f32));
        const shade = band * ((1.0 as f32) - hitT * falloff * (0.55 as f32));
        sideR = clampf(extR * shade, 0.0, 1.0);
        sideG = clampf(extG * shade, 0.0, 1.0);
        sideB = clampf(extB * shade, 0.0, 1.0);
      } else if (style === 3) {
        // Neon Rim Extrude: glowing rim right near edge fading darker behind
        const rimBoost = hitT > 0.82 ? (1.35 as f32) : ((0.65 as f32) - hitT * falloff * (0.35 as f32));
        sideR = clampf(extR * rimBoost, 0.0, 1.0);
        sideG = clampf(extG * rimBoost, 0.0, 1.0);
        sideB = clampf(extB * rimBoost, 0.0, 1.0);
      } else {
        // Solid Color Block
        const shade = (1.0 as f32) - hitT * falloff * (0.65 as f32);
        sideR = clampf(extR * shade, 0.0, 1.0);
        sideG = clampf(extG * shade, 0.0, 1.0);
        sideB = clampf(extB * shade, 0.0, 1.0);
      }

      const sideA = clampf(hitA, 0.0, 1.0);
      // Composite foreground over shaded extruded side wall (premultiplied)
      const invSrcA = (1.0 as f32) - srcA;
      const outR = clampf(srcR + sideR * sideA * invSrcA, 0.0, 1.0);
      const outG = clampf(srcG + sideG * sideA * invSrcA, 0.0, 1.0);
      const outB = clampf(srcB + sideB * sideA * invSrcA, 0.0, 1.0);
      const outA = clampf(srcA + sideA * invSrcA, 0.0, 1.0);

      const dstPtr = pxBase + (((y * width + x) as usize) << 4);
      store<f32>(dstPtr, lerpf(srcR, outR, mix));
      store<f32>(dstPtr + 4, lerpf(srcG, outG, mix));
      store<f32>(dstPtr + 8, lerpf(srcB, outB, mix));
      store<f32>(dstPtr + 12, clampf(lerpf(srcA, outA, mix), 0.0, 1.0));
    }
  }
  return 0;
}
