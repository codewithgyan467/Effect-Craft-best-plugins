import { clampf, hash21, lerpf, paramF32, smoothstep } from "../common/ec_abi";

export function ec_render(
  pixels: i32,
  width: i32,
  height: i32,
  params: i32,
  nparams: i32,
  time: f64,
  scale: f64
): i32 {
  if (nparams < 11 || width <= 0 || height <= 0) return 1;

  const trigger = clampf(paramF32(params, 0) / (100.0 as f32), 0.0, 1.0);
  const ox = clampf(paramF32(params, 1) / (100.0 as f32), 0.0, 1.0) * (width as f32);
  const oy = clampf(paramF32(params, 2) / (100.0 as f32), 0.0, 1.0) * (height as f32);
  const angDeg = paramF32(params, 3);
  const flashScale = clampf(paramF32(params, 4) / (100.0 as f32), 0.1, 3.0);
  const lightSpill = clampf(paramF32(params, 5) / (100.0 as f32), 0.0, 1.5);
  const smokeAmt = clampf(paramF32(params, 6) / (100.0 as f32), 0.0, 1.0);
  const fR = clampf(paramF32(params, 7), 0.0, 1.0);
  const fG = clampf(paramF32(params, 8), 0.0, 1.0);
  const fB = clampf(paramF32(params, 9), 0.0, 1.0);

  if (trigger <= 0.005) return 0;

  const pxBase = pixels as usize;
  const wF = width as f32;
  const hF = height as f32;
  const minD = Mathf.max(1.0, Mathf.min(wF, hF));
  const rad = angDeg * (0.017453292 as f32);
  const cosA = Mathf.cos(rad);
  const sinA = Mathf.sin(rad);
  const sc = clampf(scale as f32, 0.25, 4.0);
  const reach = minD * (0.28 as f32) * flashScale * sc;
  const spillRad = minD * (0.62 as f32) * flashScale;
  const seed = Mathf.floor((time as f32) * 30.0);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dp = pxBase + (((y * width + x) as usize) << 4);
      const or = load<f32>(dp);
      const og = load<f32>(dp + 4);
      const ob = load<f32>(dp + 8);
      const oa = load<f32>(dp + 12);

      const dx = (x as f32) - ox;
      const dy = (y as f32) - oy;
      // Rotate into barrel local space (fwd > 0 in front of muzzle, perp = vertical)
      const fwd = dx * cosA + dy * sinA;
      const perp = -dx * sinA + dy * cosA;
      const r = Mathf.hypot(dx, dy);

      // 1. Directional multi-lobe star + forward jet cone
      const forwardCone: f32 = fwd > -reach * (0.12 as f32)
        ? Mathf.exp(-Mathf.pow(perp / Mathf.max((2.0 as f32), reach * (0.12 as f32) + Mathf.max((0.0 as f32), fwd) * (0.24 as f32)), (2.0 as f32))) *
          ((1.0 as f32) - smoothstep(reach * (0.15 as f32), reach * (1.05 as f32), Mathf.max((0.0 as f32), fwd)))
        : (0.0 as f32);
      const coneVal: f32 = Mathf.max((0.0 as f32), forwardCone);

      // Side compensator spikes at +/- 75 deg
      const sideSpike: f32 = Mathf.exp(-Mathf.pow(fwd / Mathf.max((2.0 as f32), reach * (0.11 as f32)), (2.0 as f32))) *
                        ((1.0 as f32) - smoothstep(reach * (0.08 as f32), reach * (0.58 as f32), Mathf.abs(perp)));

      // Hot core fireball sphere right at barrel tip
      const coreGlow: f32 = Mathf.exp(-Mathf.pow(r / Mathf.max((2.0 as f32), reach * (0.16 as f32)), (2.0 as f32))) * (1.35 as f32);

      const noiseMod: f32 = (0.72 as f32) + (0.28 as f32) * hash21(Mathf.floor((x as f32) * (0.25 as f32)), Mathf.floor((y as f32) * (0.25 as f32)), seed);
      const flashEnergy: f32 = clampf((coreGlow + coneVal * (1.05 as f32) + sideSpike * (0.75 as f32)) * noiseMod * trigger, (0.0 as f32), (1.8 as f32));

      // 2. Interactive room light spill bounce illuminating nearby scene pixels
      const spillFalloff: f32 = Mathf.exp(-r / Mathf.max((12.0 as f32), spillRad)) * lightSpill * trigger * (0.55 as f32);

      // 3. Soft propellant smoke puff forward of barrel
      let smokeAlpha: f32 = 0.0;
      if (smokeAmt > (0.01 as f32) && r < reach * (1.35 as f32)) {
        const smDist: f32 = Mathf.hypot(fwd - reach * (0.45 as f32), perp);
        smokeAlpha = Mathf.exp(-Mathf.pow(smDist / Mathf.max((4.0 as f32), reach * (0.42 as f32)), (2.0 as f32))) *
                     smokeAmt * trigger * (0.28 as f32) * ((0.65 as f32) + (0.35 as f32) * noiseMod);
      }

      const hot = smoothstep(0.55, 1.35, flashEnergy);
      const mR = lerpf(fR, 1.0, hot) * flashEnergy;
      const mG = lerpf(fG, 0.97, hot) * flashEnergy;
      const mB = lerpf(fB, 0.88, hot) * flashEnergy;

      // Apply multiplicative/additive bounce spill to existing scene + Screen blend flash + soft smoke
      let rOut = or * ((1.0 as f32) + spillFalloff * (1.4 as f32) * fR) + spillFalloff * (0.18 as f32) * fR;
      let gOut = og * ((1.0 as f32) + spillFalloff * (1.1 as f32) * fG) + spillFalloff * (0.12 as f32) * fG;
      let bOut = ob * ((1.0 as f32) + spillFalloff * (0.8 as f32) * fB) + spillFalloff * (0.06 as f32) * fB;

      rOut = lerpf(rOut, 0.55 * oa, smokeAlpha);
      gOut = lerpf(gOut, 0.54 * oa, smokeAlpha);
      bOut = lerpf(bOut, 0.56 * oa, smokeAlpha);

      rOut = clampf(1.0 - (1.0 - clampf(rOut, 0.0, 1.0)) * (1.0 - clampf(mR, 0.0, 1.0)), 0.0, 1.0);
      gOut = clampf(1.0 - (1.0 - clampf(gOut, 0.0, 1.0)) * (1.0 - clampf(mG, 0.0, 1.0)), 0.0, 1.0);
      bOut = clampf(1.0 - (1.0 - clampf(bOut, 0.0, 1.0)) * (1.0 - clampf(mB, 0.0, 1.0)), 0.0, 1.0);

      store<f32>(dp, rOut);
      store<f32>(dp + 4, gOut);
      store<f32>(dp + 8, bOut);
      store<f32>(dp + 12, Mathf.max(oa, clampf(flashEnergy + smokeAlpha, 0.0, 1.0)));
    }
  }
  return 0;
}
