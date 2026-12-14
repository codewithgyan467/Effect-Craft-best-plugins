import { clampf, lerpf, paramF32, smoothstep } from "../common/ec_abi";

@inline
function hash2i(ix: i32, iy: i32, seed: i32): f32 {
  let n: i32 = ix * 374761393 + iy * 668265263 + seed * 1442695041;
  n = (n ^ (n >>> 13)) * 1274126177;
  return (((n ^ (n >>> 16)) >>> 0) as f32) / (4294967295.0 as f32);
}

@inline
function capsuleDist(px: f32, py: f32, cx: f32, cy: f32, dirX: f32, dirY: f32, halfLen: f32): f32 {
  const vx = px - cx;
  const vy = py - cy;
  const proj = clampf(vx * dirX + vy * dirY, -halfLen, halfLen);
  return Mathf.hypot(vx - dirX * proj, vy - dirY * proj);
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
  if (nparams < 11 || width <= 0 || height <= 0) return 1;

  const preset = Mathf.round(paramF32(params, 0)) as i32;
  const density = clampf(paramF32(params, 1) / (100.0 as f32), 0.0, 1.0);
  const windRad = paramF32(params, 2) * ((3.14159265 as f32) / (180.0 as f32));
  const speed = Mathf.max(0.0, paramF32(params, 3) / (50.0 as f32));
  const streak = clampf(paramF32(params, 4) / (100.0 as f32), 0.0, 1.0);
  const bokehAmt = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.0);
  const tR = clampf(paramF32(params, 6), 0.0, 1.0);
  const tG = clampf(paramF32(params, 7), 0.0, 1.0);
  const tB = clampf(paramF32(params, 8), 0.0, 1.0);
  const mix = clampf(paramF32(params, 10) / (100.0 as f32), 0.0, 1.0);

  if (density <= 0.005 || mix <= 0.001) return 0;

  const pxBase = pixels as usize;
  const wF = width as f32;
  const hF = height as f32;
  const minD = Mathf.max(1.0, Mathf.min(wF, hF));
  const aspect = wF / minD;
  const hAspect = hF / minD;
  const tF = (time as f32) * speed + (1.0 as f32);

  // Direction of motion vector: Rain falls downward, Fire Sparks rise upward, Snow falls gently, Dust drifts
  const isRising = preset === 1;
  const isFloat = preset === 3;
  const baseAng: f32 = isRising ? (-1.5708 as f32) : isFloat ? (0.25 as f32) : (1.5708 as f32);
  const moveAng = baseAng + windRad * (isFloat ? (1.0 as f32) : (-0.65 as f32));
  const dirX = Mathf.cos(moveAng);
  const dirY = Mathf.sin(moveAng);

  // Preset specific velocity & shape defaults
  const baseVel: f32 = preset === 0 ? (1.85 as f32) : preset === 1 ? (0.75 as f32) : preset === 2 ? (0.42 as f32) : (0.14 as f32);
  const halfLenBase: f32 = preset === 0 ? (0.42 as f32) * streak : preset === 1 ? (0.26 as f32) * streak : (0.04 as f32) * streak;

  // Color profile blend for Sparks vs user Tint
  const pColR = preset === 1 ? (1.0 as f32) : tR;
  const pColG = preset === 1 ? (0.58 as f32) : tG;
  const pColB = preset === 1 ? (0.14 as f32) : tB;

  for (let y = 0; y < height; y++) {
    const uvY = (((y as f32) + (0.5 as f32)) / hF) * hAspect;
    for (let x = 0; x < width; x++) {
      const uvX = (((x as f32) + (0.5 as f32)) / wF) * aspect;

      let sumR: f32 = 0.0;
      let sumG: f32 = 0.0;
      let sumB: f32 = 0.0;
      let sumA: f32 = 0.0;

      // 3 depth parallax layers: far (0), mid (1), near foreground bokeh (2)
      for (let layer = 0; layer < 3; layer++) {
        const depth = (layer as f32);
        const gridFreq: f32 = layer === 0 ? (19.0 as f32) : layer === 1 ? (11.5 as f32) : (6.5 as f32);
        const layerSpeed = baseVel * ((0.55 as f32) + depth * (0.45 as f32));
        const shiftX = dirX * tF * layerSpeed;
        const shiftY = dirY * tF * layerSpeed;

        const gx = (uvX - shiftX) * gridFreq;
        const gy = (uvY - shiftY) * gridFreq;
        const ix = Mathf.floor(gx) as i32;
        const iy = Mathf.floor(gy) as i32;
        const seed = 100 + layer * 401 + preset * 71;

        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const cxIdx = ix + ox;
            const cyIdx = iy + oy;
            const spawnProb = hash2i(cxIdx, cyIdx, seed);
            if (spawnProb > density * (0.72 as f32)) continue;

            const sway = (preset === 2 || preset === 3 || preset === 1)
              ? Mathf.sin(tF * (2.6 as f32) + spawnProb * (19.0 as f32)) * (0.18 as f32)
              : 0.0;
            const px = (cxIdx as f32) + (0.20 as f32) + hash2i(cxIdx, cyIdx, seed + 13) * (0.60 as f32) + sway;
            const py = (cyIdx as f32) + (0.20 as f32) + hash2i(cxIdx, cyIdx, seed + 29) * (0.60 as f32);

            const radBase: f32 = preset === 0 ? (0.042 as f32) : preset === 1 ? (0.068 as f32) : (0.115 as f32);
            const blurExpand = (layer === 2 ? bokehAmt * (0.14 as f32) : layer === 1 ? bokehAmt * (0.03 as f32) : 0.0);
            const rad = radBase + blurExpand;

            const d = capsuleDist(gx, gy, px, py, dirX, dirY, halfLenBase);
            if (d >= rad) continue;

            const edge: f32 = (1.0 as f32) - smoothstep(rad * (0.15 as f32), rad, d);
            const depthDim: f32 = ((0.35 as f32) + depth * (0.30 as f32)) * ((1.0 as f32) - blurExpand * (2.6 as f32));
            const flicker: f32 = preset === 1
              ? ((0.55 as f32) + (0.65 as f32) * Mathf.abs(Mathf.sin(tF * (9.0 as f32) + spawnProb * (42.0 as f32))))
              : ((0.75 as f32) + (0.25 as f32) * hash2i(cxIdx, cyIdx, seed + 53));
            const br = edge * clampf(depthDim, 0.12, 1.1) * flicker;

            sumR += pColR * br;
            sumG += pColG * br;
            sumB += pColB * br;
            sumA = Mathf.max(sumA, clampf(br, 0.0, 1.0));
          }
        }
      }

      if (sumA <= 0.001) continue;
      const dst = pxBase + (((y * width + x) as usize) << 4);
      const origR = load<f32>(dst);
      const origG = load<f32>(dst + 4);
      const origB = load<f32>(dst + 8);
      const origA = load<f32>(dst + 12);

      const addMul = mix * (preset === 1 ? (1.35 as f32) : (0.95 as f32));
      store<f32>(dst, Mathf.max(0.0, origR + sumR * addMul));
      store<f32>(dst + 4, Mathf.max(0.0, origG + sumG * addMul));
      store<f32>(dst + 8, Mathf.max(0.0, origB + sumB * addMul));
      store<f32>(dst + 12, clampf(Mathf.max(origA, sumA * mix), 0.0, 1.0));
    }
  }
  return 0;
}
