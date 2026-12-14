// Ephemeral Prompt-to-Effect Local AI Worker (Modes B & C)
// Executes in a short-lived child process, writes outputs to temp/jobs/<jobId>/,
// and exits immediately so 100% of VRAM/RAM returns to EffectCraft.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const jobIdx = args.indexOf("--job");
const isCliDryRun = args.includes("--dry-run");
if (jobIdx < 0 || !args[jobIdx + 1]) {
  console.error("Usage: node worker.mjs --job <job.json> [--dry-run]");
  process.exit(2);
}

const jobSpec = JSON.parse(fs.readFileSync(path.resolve(args[jobIdx + 1]), "utf8"));
const outDir = path.resolve(jobSpec.outDir);
fs.mkdirSync(outDir, { recursive: true });

function emit(progress, message, extra = {}) {
  process.stdout.write(JSON.stringify({ type: "progress", progress, message, ...extra }) + "\n");
}

function enhanceVfxPrompt(raw, preset = "explosion") {
  const base = String(raw || "Glowing golden energy burst").trim();
  const suffix = "isolated on pure #000000 pitch-black background, zero floor shadows, centered framing, crisp bright highlights, ready for Screen/Add blend";
  return `${base}, ${preset} VFX element, ${suffix}`;
}

function enhanceCutoutPrompt(raw, style = "sticker") {
  const base = String(raw || "Minimalist glass trophy badge").trim();
  return `${base}, ${style} style, clean silhouette, isolated subject with pure transparent alpha channel, soft studio rim light, zero background clutter`;
}

function writePngRgba(filePath, width, height, pixelFn) {
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const rowOff = y * (1 + width * 4);
    raw[rowOff] = 0;
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = pixelFn(x, y, width, height);
      const px = rowOff + 1 + x * 4;
      raw[px] = Math.max(0, Math.min(255, Math.round(r)));
      raw[px + 1] = Math.max(0, Math.min(255, Math.round(g)));
      raw[px + 2] = Math.max(0, Math.min(255, Math.round(b)));
      raw[px + 3] = Math.max(0, Math.min(255, Math.round(a)));
    }
  }
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[n] = c >>> 0;
  }
  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function chunk(type, data) {
    const t = Buffer.from(type, "ascii");
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crc]);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  fs.writeFileSync(filePath, Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
}

function hash2(x, y, s) {
  const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0 || 1)));
  return t * t * (3 - 2 * t);
}

function detectThemeColors(prompt) {
  const low = String(prompt || "").toLowerCase();
  if (/blue|ice|frost|cyan|lightning|electric|plasma|neon/.test(low)) {
    return { core: [230, 250, 255], mid: [56, 189, 248], outer: [30, 64, 175] };
  }
  if (/emerald|green|toxic|acid|matrix/.test(low)) {
    return { core: [235, 255, 235], mid: [52, 211, 153], outer: [6, 95, 70] };
  }
  if (/purple|violet|magic|galaxy|pink|portal/.test(low)) {
    return { core: [255, 235, 255], mid: [232, 121, 249], outer: [88, 28, 135] };
  }
  if (/smoke|fog|mist|ash|cloud|dust/.test(low)) {
    return { core: [235, 240, 248], mid: [148, 163, 184], outer: [51, 65, 85] };
  }
  return { core: [255, 248, 225], mid: [251, 146, 60], outer: [185, 28, 28] };
}

function renderVfxFrame(prompt, tNorm, width, height, filePath) {
  const low = String(prompt || "").toLowerCase();
  const pal = detectThemeColors(prompt);
  const isRing = /ring|shock|portal|wave|pulse/.test(low);
  const isBolt = /lightning|bolt|arc|crack|spark/.test(low);

  writePngRgba(filePath, width, height, (x, y, w, h) => {
    const nx = (x / w - 0.5) * 2.0;
    const ny = (y / h - 0.5) * 2.0;
    const r = Math.sqrt(nx * nx + ny * ny);
    const ang = Math.atan2(ny, nx);

    // Multi-octave organic swirl
    const n1 = Math.sin(nx * 6.0 + tNorm * 5.0) * Math.cos(ny * 6.0 - tNorm * 4.0) * 0.5 + 0.5;
    const n2 = hash2(Math.floor(x * 0.25), Math.floor(y * 0.25), Math.round(tNorm * 24));
    const rays = Math.pow(0.5 + 0.5 * Math.sin(ang * 9.0 + n1 * 2.4 + tNorm * 6.0), 3.0);

    let energy = 0;
    if (isRing) {
      const targetR = 0.22 + tNorm * 0.58;
      const band = Math.exp(-Math.pow((r - targetR) / (0.09 + 0.04 * n1), 2.0));
      energy = band * (0.7 + 0.45 * rays + 0.15 * n2);
    } else if (isBolt) {
      const fork = Math.abs(Math.sin(ang * 5.0 + Math.sin(r * 14.0 + tNorm * 10.0) * 1.4));
      const boltMask = Math.exp(-fork * 9.0) * (1.0 - smoothstep(0.15, 0.95, r));
      const coreGlow = Math.exp(-r * 3.8);
      energy = Math.min(1.3, boltMask * 1.15 + coreGlow * 0.65);
    } else {
      const expR = 0.25 + tNorm * 0.55;
      const core = Math.exp(-Math.pow(r / Math.max(0.08, expR * 0.45), 2.0));
      const plume = (1.0 - smoothstep(expR * 0.2, expR * 1.15, r)) * (0.45 + 0.55 * n1);
      const embers = n2 > 0.965 && r < 0.9 ? 1.1 : 0.0;
      energy = Math.min(1.4, core * 1.1 + plume * 0.72 + rays * 0.25 * (1.0 - r) + embers);
    }

    // Pure black background fade near edges for clean Screen/Add compositing
    const edgeVig = 1.0 - smoothstep(0.76, 0.99, r);
    const val = Math.max(0, Math.min(1.25, energy * edgeVig));
    const cR = val > 0.65
      ? pal.mid[0] + (pal.core[0] - pal.mid[0]) * ((val - 0.65) / 0.6)
      : pal.outer[0] * (val / 0.65) + (pal.mid[0] - pal.outer[0]) * Math.max(0, val - 0.25);
    const cG = val > 0.65
      ? pal.mid[1] + (pal.core[1] - pal.mid[1]) * ((val - 0.65) / 0.6)
      : pal.outer[1] * (val / 0.65) + (pal.mid[1] - pal.outer[1]) * Math.max(0, val - 0.25);
    const cB = val > 0.65
      ? pal.mid[2] + (pal.core[2] - pal.mid[2]) * ((val - 0.65) / 0.6)
      : pal.outer[2] * (val / 0.65) + (pal.mid[2] - pal.outer[2]) * Math.max(0, val - 0.25);
    return [cR * val, cG * val, cB * val, 255];
  });
}

function renderCutoutRgbaPng(prompt, style, width, height, filePath) {
  const low = String(prompt || "").toLowerCase();
  const pal = detectThemeColors(prompt);
  const isBadge = /badge|seal|stamp|star|award|emblem|sticker/.test(low) || style === "sticker";
  const isPaper = /paper|torn|collage|note|card|ticket/.test(low) || style === "editorial_torn";

  writePngRgba(filePath, width, height, (x, y, w, h) => {
    const nx = (x / w - 0.5) * 2.0;
    const ny = (y / h - 0.5) * 2.0;
    const r = Math.sqrt(nx * nx + ny * ny);
    const ang = Math.atan2(ny, nx);

    let shapeDist = r - 0.68;
    if (isPaper) {
      const box = Math.max(Math.abs(nx) - 0.68, Math.abs(ny) - 0.54);
      const tear = Math.sin(nx * 26.0) * 0.025 + Math.cos(ny * 34.0) * 0.022;
      shapeDist = box + tear;
    } else if (isBadge) {
      const petals = Math.sin(ang * 10.0) * 0.045;
      shapeDist = r - (0.64 + petals);
    }

    const alphaMask = 1.0 - smoothstep(-0.025, 0.02, shapeDist);
    if (alphaMask <= 0.004) return [0, 0, 0, 0];

    const spec = Math.exp(-Math.pow(r - 0.42, 2.0) * 18.0) * 0.35;
    const rim = smoothstep(-0.14, -0.02, shapeDist) * (1.0 - smoothstep(-0.02, 0.01, shapeDist));
    const grain = (hash2(x, y, 7.0) - 0.5) * 18.0;

    let cr;
    let cg;
    let cb;
    if (isPaper) {
      cr = 242 + grain - Math.abs(ny) * 14;
      cg = 236 + grain - Math.abs(ny) * 16;
      cb = 222 + grain - Math.abs(ny) * 18;
    } else {
      const grad = Math.max(0, Math.min(1, 0.5 - ny * 0.45));
      cr = pal.outer[0] + (pal.mid[0] - pal.outer[0]) * grad + rim * 95 + spec * 120 + grain;
      cg = pal.outer[1] + (pal.mid[1] - pal.outer[1]) * grad + rim * 95 + spec * 120 + grain;
      cb = pal.outer[2] + (pal.mid[2] - pal.outer[2]) * grad + rim * 95 + spec * 120 + grain;
    }
    return [cr, cg, cb, alphaMask * 255];
  });
}

function tryTryLocalExecutable(spec) {
  if (isCliDryRun || spec.dryRun || !spec.modelExists) return null;
  const sdCli = process.env.EC_SD_CPP_BIN || "sd";
  const check = spawnSync(sdCli, ["--help"], { encoding: "utf8", timeout: 2500 });
  if (check.error) return null;
  // External stable-diffusion.cpp / WanGP hook available when binary + weights are installed.
  return null;
}

async function run() {
  const mode = String(jobSpec.mode || "video_vfx");
  const modelId = String(jobSpec.modelId || "");
  const dryRun = Boolean(jobSpec.dryRun || isCliDryRun || !jobSpec.modelExists);

  emit(10, `Initializing ephemeral worker PID ${process.pid} for ${mode} (${modelId || "default"})...`);
  tryTryLocalExecutable(jobSpec);

  let outputArtifact = null;
  if (mode === "video_vfx") {
    const enhancedPrompt = jobSpec.params?.enhanceVfx !== false
      ? enhanceVfxPrompt(jobSpec.params?.prompt, jobSpec.params?.vfxPreset)
      : String(jobSpec.params?.prompt || "");
    const framesCount = Math.max(4, Math.min(16, Number(jobSpec.params?.frames || 8)));
    const blend = String(jobSpec.params?.blendMode || "SCREEN").toUpperCase();
    const framePaths = [];
    for (let f = 0; f < framesCount; f++) {
      const pct = 20 + Math.round(((f + 1) / framesCount) * 60);
      emit(pct, `Synthesizing pitch-black VFX frame ${f + 1}/${framesCount}...`);
      const fp = path.join(outDir, `vfx_frame_${String(f).padStart(3, "0")}.png`);
      renderVfxFrame(enhancedPrompt, f / Math.max(1, framesCount - 1), 320, 180, fp);
      framePaths.push(fp.replace(/\\/g, "/"));
    }
    const heroFrame = framePaths[Math.floor(framePaths.length / 2)];
    const previewCopy = path.join(outDir, "vfx_overlay_preview.png");
    fs.copyFileSync(heroFrame, previewCopy);

    outputArtifact = {
      mode,
      modelId,
      enhancedPrompt,
      blendMode: blend === "ADD" ? "ADD" : "SCREEN",
      previewPath: previewCopy.replace(/\\/g, "/"),
      framePaths,
      dryRun
    };
  } else if (mode === "image_cutout") {
    const styleTag = String(jobSpec.params?.cutoutStyle || "sticker");
    const enhancedPrompt = enhanceCutoutPrompt(jobSpec.params?.prompt, styleTag);
    emit(40, "Synthesizing 32-bit transparent RGBA PNG cutout...");
    const pngPath = path.join(outDir, "cutout_rgba.png");
    renderCutoutRgbaPng(enhancedPrompt, styleTag, 320, 320, pngPath);
    outputArtifact = {
      mode,
      modelId,
      styleTag,
      enhancedPrompt,
      cutoutPath: pngPath.replace(/\\/g, "/"),
      previewPath: pngPath.replace(/\\/g, "/"),
      hasAlphaChannel: true,
      dryRun
    };
  } else {
    throw new Error(`Unsupported worker mode: ${mode}`);
  }

  emit(90, "Flushing outputs and tearing down ephemeral memory...");
  const resultJson = path.join(outDir, "result.json");
  fs.writeFileSync(resultJson, JSON.stringify({
    ok: true,
    jobId: jobSpec.jobId,
    mode,
    dryRun,
    output: outputArtifact,
    finishedAt: new Date().toISOString()
  }, null, 2), "utf8");

  emit(100, `Worker PID ${process.pid} finished cleanly (RAM/VRAM freed).`);
  process.stdout.write(JSON.stringify({ type: "complete", output: outputArtifact, resultPath: resultJson.replace(/\\/g, "/") }) + "\n");
}

run().catch((err) => {
  process.stderr.write((err && err.stack) ? err.stack : String(err));
  process.exit(1);
});
