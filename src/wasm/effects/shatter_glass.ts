import { allocScratch, clampf, paramF32, sampleBilinear, smoothstep } from "../common/ec_abi";

@inline
function hash2i(ix: i32, iy: i32, seed: i32): f32 {
  let n: i32 = ix * 374761393 + iy * 668265263 + seed * 1442695041;
  n = (n ^ (n >>> 13)) * 1274126177;
  return (((n ^ (n >>> 16)) >>> 0) as f32) / (4294967295.0 as f32);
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
  if (nparams < 8 || width <= 0 || height <= 0) return 1;

  const progress = clampf(paramF32(params, 0) / (100.0 as f32), 0.0, 1.0);
  const impX = clampf(paramF32(params, 1) / (100.0 as f32), 0.0, 1.0);
  const impY = clampf(paramF32(params, 2) / (100.0 as f32), 0.0, 1.0);
  const gridN = clampf(Mathf.round(paramF32(params, 3)), 4.0, 32.0);
  const force = Mathf.max(0.0, paramF32(params, 4) / (100.0 as f32));
  const gravity = Mathf.max(0.0, paramF32(params, 5) / (100.0 as f32));
  const glintAmt = clampf(paramF32(params, 6) / (100.0 as f32), 0.0, 2.0);
  const seed = Mathf.round(paramF32(params, 7)) as i32;

  if (progress <= 0.0005) return 0;

  const count = width * height;
  const byteLen = (count as usize) << 4;
  const pxBase = pixels as usize;
  const scratch = allocScratch(byteLen + 16);
  memory.copy(scratch, pxBase, byteLen);
  const tmp = scratch + byteLen;

  const wF = width as f32;
  const hF = height as f32;
  const aspect = wF / Mathf.max(1.0, hF);
  const crackReveal = smoothstep(0.0, 0.14, progress);
  const flyP: f32 = Mathf.max(0.0, progress - (0.04 as f32));

  // Clear destination first so shards fly cleanly over transparent gaps
  memory.fill(pxBase, 0, byteLen);

  // Search radius in cells guarantees finding moved shard cells cleanly without artifacts
  const cellSearch = flyP > 0.01 ? 2 : 1;

  for (let y = 0; y < height; y++) {
    const uvY = ((y as f32) + (0.5 as f32)) / hF;
    const ny = uvY * gridN;
    for (let x = 0; x < width; x++) {
      const uvX = ((x as f32) + (0.5 as f32)) / wF;
      const nx = uvX * gridN * aspect;
      const baseCx = Mathf.floor(nx) as i32;
      const baseCy = Mathf.floor(ny) as i32;

      // Test candidate source Voronoi shards near (nx, ny) under inverse shard flight
      let hit = false;
      let hitDepth: f32 = -1e9;
      let hitSrcU: f32 = uvX;
      let hitSrcV: f32 = uvY;
      let hitBorder: f32 = 1e9;
      let hitGlintTint: f32 = 0.0;

      for (let dy = -cellSearch; dy <= cellSearch; dy++) {
        for (let dx = -cellSearch; dx <= cellSearch; dx++) {
          const cx = baseCx + dx;
          const cy = baseCy + dy;
          const jx = (cx as f32) + (0.16 as f32) + hash2i(cx, cy, seed) * (0.68 as f32);
          const jy = (cy as f32) + (0.16 as f32) + hash2i(cx, cy, seed + 53) * (0.68 as f32);

          // Shard center in normalized screen coords
          const cUvX = jx / (gridN * aspect);
          const cUvY = jy / gridN;
          const rx = cUvX - impX;
          const ry = cUvY - impY;
          const rDist = Mathf.hypot(rx * aspect, ry);

          // Inner blast ring hits early; outer edges shatter smoothly right behind it
          const localP = clampf(flyP * (1.28 as f32) - rDist * (0.42 as f32), 0.0, 1.5);
          if (localP <= 0.0001) {
            // Unmoved shard check
            let dMin: f32 = 1e9;
            let d2: f32 = 1e9;
            let owner = false;
            for (let oy = -1; oy <= 1; oy++) {
              for (let ox = -1; ox <= 1; ox++) {
                const scx = baseCx + ox;
                const scy = baseCy + oy;
                const sjx = (scx as f32) + (0.16 as f32) + hash2i(scx, scy, seed) * (0.68 as f32);
                const sjy = (scy as f32) + (0.16 as f32) + hash2i(scx, scy, seed + 53) * (0.68 as f32);
                const dd = (nx - sjx) * (nx - sjx) + (ny - sjy) * (ny - sjy);
                if (dd < dMin) {
                  d2 = dMin;
                  dMin = dd;
                  owner = (scx === cx && scy === cy);
                } else if (dd < d2) {
                  d2 = dd;
                }
              }
            }
            if (owner) {
              hit = true;
              hitDepth = 0.0;
              hitSrcU = uvX;
              hitSrcV = uvY;
              hitBorder = (Mathf.sqrt(d2) - Mathf.sqrt(dMin)) * (0.5 as f32);
              hitGlintTint = hash2i(cx, cy, seed + 97);
            }
            continue;
          }

          const rndZ: f32 = hash2i(cx, cy, seed + 17);
          const dirX: f32 = rx / Mathf.max(0.04, rDist * aspect);
          const dirY: f32 = ry / Mathf.max(0.04, rDist);
          const speed: f32 = ((0.35 as f32) + rndZ * (0.85 as f32)) * force / ((1.0 as f32) + rDist * (1.1 as f32));
          const offX: f32 = dirX * speed * localP + (hash2i(cx, cy, seed + 31) - (0.5 as f32)) * (0.14 as f32) * force * localP;
          const offY: f32 = dirY * speed * localP + gravity * localP * localP * (0.42 as f32);
          const rot: f32 = (hash2i(cx, cy, seed + 47) - (0.5 as f32)) * (6.28 as f32) * localP * ((0.65 as f32) + force * (0.35 as f32));
          const shScale: f32 = Mathf.max(0.15, (1.0 as f32) - localP * ((0.28 as f32) + rndZ * (0.25 as f32)));

          // Inverse transform pixel back to pre-explosion cell space
          const pxShiftedX: f32 = uvX - cUvX - offX;
          const pxShiftedY: f32 = uvY - cUvY - offY;
          const cosR: f32 = Mathf.cos(-rot);
          const sinR: f32 = Mathf.sin(-rot);
          const invDx: f32 = (pxShiftedX * aspect * cosR - pxShiftedY * sinR) / (shScale * aspect);
          const invDy: f32 = (pxShiftedX * aspect * sinR + pxShiftedY * cosR) / shScale;
          const srcU: f32 = cUvX + invDx;
          const srcV: f32 = cUvY + invDy;
          if (srcU < 0.0 || srcU > 1.0 || srcV < 0.0 || srcV > 1.0) continue;

          const sNx: f32 = srcU * gridN * aspect;
          const sNy: f32 = srcV * gridN;
          let dSelf: f32 = (sNx - jx) * (sNx - jx) + (sNy - jy) * (sNy - jy);
          let dOther: f32 = 1e9;
          let validCell = true;
          for (let oy = -1; oy <= 1; oy++) {
            for (let ox = -1; ox <= 1; ox++) {
              if (ox === 0 && oy === 0) continue;
              const ncx = cx + ox;
              const ncy = cy + oy;
              const njx = (ncx as f32) + (0.16 as f32) + hash2i(ncx, ncy, seed) * (0.68 as f32);
              const njy = (ncy as f32) + (0.16 as f32) + hash2i(ncx, ncy, seed + 53) * (0.68 as f32);
              const dd = (sNx - njx) * (sNx - njx) + (sNy - njy) * (sNy - njy);
              if (dd < dSelf) {
                validCell = false;
                break;
              }
              if (dd < dOther) dOther = dd;
            }
            if (!validCell) break;
          }
          if (!validCell) continue;

          if (rndZ > hitDepth) {
            hit = true;
            hitDepth = rndZ;
            hitSrcU = srcU;
            hitSrcV = srcV;
            hitBorder = (Mathf.sqrt(dOther) - Mathf.sqrt(dSelf)) * (0.5 as f32);
            hitGlintTint = hash2i(cx, cy, seed + 97);
          }
        }
      }

      if (!hit) continue;

      sampleBilinear(scratch, width, height, hitSrcU * wF - (0.5 as f32), hitSrcV * hF - (0.5 as f32), tmp);
      let r = load<f32>(tmp);
      let g = load<f32>(tmp + 4);
      let b = load<f32>(tmp + 8);
      let a = load<f32>(tmp + 12);

      // Sharp specular bevel glint along Voronoi glass edges
      const edgeMask: f32 = crackReveal * ((1.0 as f32) - smoothstep(0.0, 0.08, hitBorder));
      const spec: f32 = edgeMask * glintAmt * ((0.45 as f32) + (0.55 as f32) * hitGlintTint) * a;
      r += spec * (0.85 as f32);
      g += spec * (0.94 as f32);
      b += spec * (1.0 as f32);

      const fadeEnd: f32 = (1.0 as f32) - smoothstep(0.75, 1.0, progress);
      const dst = pxBase + (((y * width + x) as usize) << 4);
      store<f32>(dst, Mathf.max(0.0, r * fadeEnd));
      store<f32>(dst + 4, Mathf.max(0.0, g * fadeEnd));
      store<f32>(dst + 8, Mathf.max(0.0, b * fadeEnd));
      store<f32>(dst + 12, clampf(a * fadeEnd, 0.0, 1.0));
    }
  }
  const _sc = scale;
  return 0;
}
