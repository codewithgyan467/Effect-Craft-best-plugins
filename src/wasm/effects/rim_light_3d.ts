import {
  allocScratch,
  clampCoord,
  clampf,
  expBlurRGB,
  lerpf,
  luma,
  paramF32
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
  if (nparams < 11 || width <= 0 || height <= 0) return 1;

  const lxPct = clampf(paramF32(params, 0) / (100.0 as f32), 0.0, 1.0);
  const lyPct = clampf(paramF32(params, 1) / (100.0 as f32), 0.0, 1.0);
  const lz = Mathf.max(0.1, paramF32(params, 2) / (100.0 as f32));
  const bevel = clampf(paramF32(params, 3) / (100.0 as f32), 0.02, 1.0);
  const shininess = Mathf.max(4.0, paramF32(params, 4));
  const rColR = clampf(paramF32(params, 5), 0.0, 1.0);
  const rColG = clampf(paramF32(params, 6), 0.0, 1.0);
  const rColB = clampf(paramF32(params, 7), 0.0, 1.0);
  const ambient = Mathf.max(0.0, paramF32(params, 9) / (100.0 as f32));
  const mix = clampf(paramF32(params, 10) / (100.0 as f32), 0.0, 1.0);

  if (mix <= 0.0005) return 0;

  const count = width * height;
  const pxBase = pixels as usize;
  const rgbBytes = (count as usize) * 12;
  const scratch = allocScratch(rgbBytes);

  // Build heightfield blending alpha silhouette (for cutouts/text) + subtle luminance contour (for plates)
  for (let i = 0; i < count; i++) {
    const sp = pxBase + ((i as usize) << 4);
    const hp = scratch + (i as usize) * 12;
    const a = load<f32>(sp + 12);
    const y = a > 1e-4 ? luma(load<f32>(sp) / a, load<f32>(sp + 4) / a, load<f32>(sp + 8) / a) : 0.0;
    const h = a * (0.82 as f32) + y * a * (0.18 as f32);
    store<f32>(hp, h);
    store<f32>(hp + 4, a);
    store<f32>(hp + 8, y);
  }

  const blurRad = Mathf.max(1.5, bevel * (14.0 as f32) * clampf(scale as f32, 0.25, 4.0));
  expBlurRGB(scratch, width, height, blurRad, blurRad);

  const wF = Mathf.max(1.0, width as f32);
  const hF = Mathf.max(1.0, height as f32);
  const lightX = lxPct * wF;
  const lightY = lyPct * hF;
  const lightZ = lz * Mathf.min(wF, hF) * (0.45 as f32);
  const normalAmp = bevel * (9.5 as f32);

  for (let y = 0; y < height; y++) {
    const ym1 = clampCoord(y - 1, height);
    const yp1 = clampCoord(y + 1, height);
    for (let x = 0; x < width; x++) {
      const dst = pxBase + (((y * width + x) as usize) << 4);
      const origR = load<f32>(dst);
      const origG = load<f32>(dst + 4);
      const origB = load<f32>(dst + 8);
      const origA = load<f32>(dst + 12);
      if (origA <= 1e-5) continue;

      const xm1 = clampCoord(x - 1, width);
      const xp1 = clampCoord(x + 1, width);

      const hTL = load<f32>(scratch + ((ym1 * width + xm1) as usize) * 12);
      const hT = load<f32>(scratch + ((ym1 * width + x) as usize) * 12);
      const hTR = load<f32>(scratch + ((ym1 * width + xp1) as usize) * 12);
      const hL = load<f32>(scratch + ((y * width + xm1) as usize) * 12);
      const hR = load<f32>(scratch + ((y * width + xp1) as usize) * 12);
      const hBL = load<f32>(scratch + ((yp1 * width + xm1) as usize) * 12);
      const hB = load<f32>(scratch + ((yp1 * width + x) as usize) * 12);
      const hBR = load<f32>(scratch + ((yp1 * width + xp1) as usize) * 12);

      const gx = (hTR + (2.0 as f32) * hR + hBR) - (hTL + (2.0 as f32) * hL + hBL);
      const gy = (hBL + (2.0 as f32) * hB + hBR) - (hTL + (2.0 as f32) * hT + hTR);

      let nx = -gx * normalAmp;
      let ny = -gy * normalAmp;
      let nz: f32 = 1.0;
      const nInv = (1.0 as f32) / Mathf.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= nInv;
      ny *= nInv;
      nz *= nInv;

      let vx = lightX - (x as f32);
      let vy = lightY - (y as f32);
      let vz = lightZ;
      const lInv = (1.0 as f32) / Mathf.max(0.001, Mathf.sqrt(vx * vx + vy * vy + vz * vz));
      vx *= lInv;
      vy *= lInv;
      vz *= lInv;

      const ndl = Mathf.max(0.0, nx * vx + ny * vy + nz * vz);
      // View vector = (0, 0, 1) -> half vector is normalize(L + (0,0,1))
      let hx = vx;
      let hy = vy;
      let hz = vz + (1.0 as f32);
      const hInv = (1.0 as f32) / Mathf.max(0.001, Mathf.sqrt(hx * hx + hy * hy + hz * hz));
      hx *= hInv;
      hy *= hInv;
      hz *= hInv;

      const ndh = Mathf.max(0.0, nx * hx + ny * hy + nz * hz);
      const spec = Mathf.pow(ndh, shininess);
      const fresnel = Mathf.pow(clampf((1.0 as f32) - nz, 0.0, 1.0), 1.6) * ((0.35 as f32) + (0.65 as f32) * ndl);

      const litFactor = ambient + ndl * (0.45 as f32);
      const rimEnergy = (spec * (0.95 as f32) + fresnel * (1.15 as f32)) * origA;

      const outR = clampf(origR * litFactor + rColR * rimEnergy, 0.0, 1.5);
      const outG = clampf(origG * litFactor + rColG * rimEnergy, 0.0, 1.5);
      const outB = clampf(origB * litFactor + rColB * rimEnergy, 0.0, 1.5);

      store<f32>(dst, lerpf(origR, outR, mix));
      store<f32>(dst + 4, lerpf(origG, outG, mix));
      store<f32>(dst + 8, lerpf(origB, outB, mix));
    }
  }
  return 0;
}
