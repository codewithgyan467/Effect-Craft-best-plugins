import {
  allocScratch,
  clampf,
  lerpf,
  paramF32,
  sampleBilinear
} from "../common/ec_abi";

@inline
function foldUV(v: f32, mirror: i32): f32 {
  if (mirror <= 0) return clampf(v, 0.0, 1.0);
  let m = v % (2.0 as f32);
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
  time: f64,
  _scale: f64
): i32 {
  if (nparams < 6 || width <= 0 || height <= 0) return 1;

  const mode = Mathf.round(paramF32(params, 0)) as i32;
  const splitPct = clampf(paramF32(params, 1) / (100.0 as f32), 0.0, 1.0);
  const stretch = clampf(paramF32(params, 2) / (100.0 as f32), 0.0, 1.5);
  const wave = clampf(paramF32(params, 3) / (100.0 as f32), 0.0, 1.0);
  const mirror = Mathf.round(paramF32(params, 4)) as i32;
  const mix = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.0);

  if (mix <= 0.0005 || (stretch <= 0.001 && wave <= 0.001)) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const rgbaBytes = (count as usize) << 4;
  const scratch = allocScratch(rgbaBytes + 16);
  const srcCopy = scratch;
  const sampleTmp = scratch + rgbaBytes;

  memory.copy(srcCopy, pxBase, rgbaBytes);

  const wMax = (width - 1) as f32;
  const hMax = (height - 1) as f32;
  const invW = (1.0 as f32) / Mathf.max(1.0, width as f32);
  const invH = (1.0 as f32) / Mathf.max(1.0, height as f32);
  const tPhase = (time as f32) * (1.8 as f32);
  const compress = clampf((1.0 as f32) - stretch * (0.72 as f32), 0.015, 1.0);

  for (let y = 0; y < height; y++) {
    const v = ((y as f32) + (0.5 as f32)) * invH;
    for (let x = 0; x < width; x++) {
      const u = ((x as f32) + (0.5 as f32)) * invW;
      let su = u;
      let sv = v;

      if (mode <= 0) {
        // Horizontal Curtain: slit line bends smoothly with v
        const slitU = splitPct + Mathf.sin(v * (6.2831853 as f32) + tPhase) * wave * (0.14 as f32);
        if (u > slitU) {
          const dist = u - slitU;
          su = slitU + dist * compress;
          sv = v + Mathf.sin(dist * (10.0 as f32) + tPhase) * wave * (0.045 as f32) * stretch;
        } else if (wave > 0.01) {
          su = u + Mathf.sin(v * (6.2831853 as f32) + tPhase) * wave * (0.025 as f32) * stretch;
        }
      } else if (mode == 1) {
        // Vertical Waterfall: slit line bends with u
        const slitV = splitPct + Mathf.sin(u * (6.2831853 as f32) + tPhase) * wave * (0.14 as f32);
        if (v > slitV) {
          const dist = v - slitV;
          sv = slitV + dist * compress;
          su = u + Mathf.sin(dist * (10.0 as f32) + tPhase) * wave * (0.045 as f32) * stretch;
        } else if (wave > 0.01) {
          sv = v + Mathf.sin(u * (6.2831853 as f32) + tPhase) * wave * (0.025 as f32) * stretch;
        }
      } else if (mode == 2) {
        // Diagonal Prism slit
        const diag = (u + v) * (0.5 as f32);
        const slitD = splitPct + Mathf.sin((u - v) * (6.2831853 as f32) + tPhase) * wave * (0.11 as f32);
        if (diag > slitD) {
          const d = diag - slitD;
          const pull = d * ((1.0 as f32) - compress);
          su = u - pull * (0.7071 as f32);
          sv = v - pull * (0.7071 as f32);
        }
      } else {
        // Radial Tunnel slit smear outward from center ring
        const dx = u - (0.5 as f32);
        const dy = v - (0.5 as f32);
        const r = Mathf.sqrt(dx * dx + dy * dy);
        const theta = Mathf.atan2(dy, dx);
        const rSplit = splitPct * (0.65 as f32) + Mathf.sin(theta * (3.0 as f32) + tPhase) * wave * (0.08 as f32);
        if (r > rSplit && r > 1e-4) {
          const rSrc = rSplit + (r - rSplit) * compress;
          const twist = wave * stretch * (r - rSplit) * (2.4 as f32);
          su = (0.5 as f32) + Mathf.cos(theta + twist) * rSrc;
          sv = (0.5 as f32) + Mathf.sin(theta + twist) * rSrc;
        }
      }

      const fx = foldUV(su, mirror) * wMax;
      const fy = foldUV(sv, mirror) * hMax;
      sampleBilinear(srcCopy, width, height, fx, fy, sampleTmp);

      const off = ((y * width + x) as usize) << 4;
      const spOrig = srcCopy + off;
      const dp = pxBase + off;

      store<f32>(dp, lerpf(load<f32>(spOrig), load<f32>(sampleTmp), mix));
      store<f32>(dp + 4, lerpf(load<f32>(spOrig + 4), load<f32>(sampleTmp + 4), mix));
      store<f32>(dp + 8, lerpf(load<f32>(spOrig + 8), load<f32>(sampleTmp + 8), mix));
      store<f32>(dp + 12, clampf(lerpf(load<f32>(spOrig + 12), load<f32>(sampleTmp + 12), mix), 0.0, 1.0));
    }
  }

  return 0;
}
