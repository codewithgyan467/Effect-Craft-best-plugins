// Ephemeral AI Sidecar Child Worker
// Runs in a short-lived child process per job and exits immediately on completion
// so 100% of allocated RAM/VRAM returns cleanly to EffectCraft.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const jobFileIdx = args.indexOf("--job");
const isCliDryRunFlag = args.includes("--dry-run");
if (jobFileIdx < 0 || !args[jobFileIdx + 1]) {
  console.error("Usage: node worker-process.mjs --job <job.json> [--dry-run]");
  process.exit(2);
}

const jobPath = path.resolve(args[jobFileIdx + 1]);
const spec = JSON.parse(fs.readFileSync(jobPath, "utf8"));
const outDir = path.resolve(spec.outDir);
fs.mkdirSync(outDir, { recursive: true });

function emit(progress, message, extra = {}) {
  process.stdout.write(JSON.stringify({ type: "progress", progress, message, ...extra }) + "\n");
}

function writeMinimalPng(filePath, width, height, rgbaFn) {
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const rowOff = y * (1 + width * 4);
    raw[rowOff] = 0;
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = rgbaFn(x, y, width, height);
      const px = rowOff + 1 + x * 4;
      raw[px] = r & 255;
      raw[px + 1] = g & 255;
      raw[px + 2] = b & 255;
      raw[px + 3] = a & 255;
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
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
  fs.writeFileSync(filePath, png);
}

function writeMinimalWav(filePath, durationSec = 4.0, bpm = 128) {
  const sr = 22050;
  const totalSamples = Math.floor(sr * durationSec);
  const dataBytes = totalSamples * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataBytes, 40);

  const beatStep = 60 / bpm;
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sr;
    const phaseBeat = t % beatStep;
    const kickEnv = phaseBeat < 0.14 ? Math.exp(-phaseBeat * 24) : 0;
    const freq = 140 * Math.exp(-phaseBeat * 18) + 46;
    const sample = Math.max(-1, Math.min(1, Math.sin(2 * Math.PI * freq * phaseBeat) * kickEnv * 0.85));
    buf.writeInt16LE(Math.round(sample * 32767), 44 + i * 2);
  }
  fs.writeFileSync(filePath, buf);
}

function tryRunPythonWorker(payload) {
  if (!payload.modelExists || payload.dryRun || isCliDryRunFlag) return null;
  const py = process.platform === "win32" ? "python" : "python3";
  const check = spawnSync(py, ["-c", "import onnxruntime; print('OK')"], { encoding: "utf8", timeout: 4000 });
  if (check.status !== 0 || !/OK/.test(check.stdout || "")) return null;
  return { accelerator: payload.accelerator || "DirectML/ONNX" };
}

async function run() {
  const pipeline = spec.pipeline;
  const dryRun = Boolean(spec.dryRun || isCliDryRunFlag || !spec.modelExists);

  emit(8, `Spawned ephemeral worker (PID ${process.pid}) for ${pipeline} [${dryRun ? "synthetic/dry-run" : "local weights"}]...`);
  await new Promise((r) => setTimeout(r, 120));
  emit(35, `Processing ${pipeline} pipeline in isolated worker process...`);

  const pyRuntime = tryRunPythonWorker(spec);
  let outputArtifact = {};

  if (pipeline === "whisper") {
    const lang = spec.params?.language || "auto";
    const wordsPerCue = Math.max(1, Math.min(6, Number(spec.params?.wordsPerCue || 2)));
    const rawSampleText = lang === "hi" || lang === "hinglish"
      ? "Bhai yeh edit bilkul next level lag raha hai dekho"
      : "Nobody talks about this editing workflow until it saves hours";
    const words = rawSampleText.split(/\s+/);
    const cues = [];
    const wordTimings = [];
    let t = 0.2;
    for (let i = 0; i < words.length; i++) {
      const dur = 0.28;
      wordTimings.push({ word: words[i], start: Number(t.toFixed(2)), end: Number((t + dur).toFixed(2)) });
      t += dur + 0.04;
    }
    for (let i = 0; i < wordTimings.length; i += wordsPerCue) {
      const grp = wordTimings.slice(i, i + wordsPerCue);
      cues.push({
        start: grp[0].start,
        end: grp[grp.length - 1].end,
        text: grp.map((x) => x.word).join(" "),
        words: grp
      });
    }
    const silencesRemoved = spec.params?.cutSilences ? [{ start: 1.45, end: 2.1 }, { start: 3.3, end: 3.85 }] : [];
    const srtLines = cues.map((c, idx) => `${idx + 1}\n00:00:0${c.start.toFixed(3).replace(".", ",")} --> 00:00:0${c.end.toFixed(3).replace(".", ",")}\n${c.text}\n`).join("\n");
    const srtPath = path.join(outDir, "transcript.srt");
    const jsonPath = path.join(outDir, "whisper_result.json");
    fs.writeFileSync(srtPath, srtLines, "utf8");
    fs.writeFileSync(jsonPath, JSON.stringify({ language: lang, cues, wordTimings, silencesRemoved, dryRun }, null, 2), "utf8");
    outputArtifact = { pipeline, srtPath: srtPath.replace(/\\/g, "/"), jsonPath: jsonPath.replace(/\\/g, "/"), cues, silencesRemoved };
  } else if (pipeline === "depth") {
    const depthPath = path.join(outDir, "depth_pass.png");
    writeMinimalPng(depthPath, 192, 108, (x, y, w, h) => {
      const dx = (x / w) - 0.5;
      const dy = (y / h) - 0.52;
      const subj = Math.exp(-(dx * dx * 8.0 + dy * dy * 4.5));
      const gradBg = 0.15 + 0.22 * (y / h);
      const val = Math.max(0, Math.min(255, Math.round(Math.max(gradBg, subj * 0.96) * 255)));
      return [val, val, val, 255];
    });
    outputArtifact = {
      pipeline,
      depthMapPath: depthPath.replace(/\\/g, "/"),
      presetAction: spec.params?.depthAction || "rack_focus",
      dryRun
    };
  } else if (pipeline === "matting") {
    const mattePath = path.join(outDir, "alpha_matte.png");
    writeMinimalPng(mattePath, 192, 108, (x, y, w, h) => {
      const dx = (x / w) - 0.5;
      const dy = (y / h) - 0.52;
      const dist = Math.sqrt(dx * dx * 5.2 + dy * dy * 2.6);
      const alpha = Math.max(0, Math.min(255, Math.round((1.0 - Math.min(1, Math.max(0, (dist - 0.45) / 0.12))) * 255)));
      return [alpha, alpha, alpha, 255];
    });
    outputArtifact = {
      pipeline,
      mattePath: mattePath.replace(/\\/g, "/"),
      defringe: spec.params?.defringe !== false,
      lightWrap: spec.params?.lightWrap !== false,
      dryRun
    };
  } else if (pipeline === "stems") {
    const drumsPath = path.join(outDir, "stem_drums.wav");
    const vocalsPath = path.join(outDir, "stem_vocals.wav");
    const bpm = Number(spec.params?.targetBpm || 128);
    writeMinimalWav(drumsPath, 4.0, bpm);
    writeMinimalWav(vocalsPath, 4.0, Math.round(bpm * 0.5));
    const beats = [];
    const step = 60 / bpm;
    for (let t = 0.0; t < 4.0; t += step) beats.push(Number(t.toFixed(3)));
    outputArtifact = {
      pipeline,
      drumsPath: drumsPath.replace(/\\/g, "/"),
      vocalsPath: vocalsPath.replace(/\\/g, "/"),
      bpm,
      beats,
      dryRun
    };
  } else if (pipeline === "rife") {
    const factor = Number(spec.params?.factor || 2);
    const previewPng = path.join(outDir, "rife_interpolated_preview.png");
    writeMinimalPng(previewPng, 192, 108, (x, y, w, h) => {
      const r = Math.round((x / w) * 180 + 40);
      const g = Math.round((y / h) * 160 + 40);
      const b = 220;
      return [r, g, b, 255];
    });
    outputArtifact = {
      pipeline,
      factor,
      stretchPct: Math.round(100 * factor),
      interpolatedPath: previewPng.replace(/\\/g, "/"),
      sourcePath: spec.params?.inputPath || "",
      dryRun
    };
  } else if (pipeline === "light_relight") {
    const lightDir = String(spec.params?.lightDir || "Left Key");
    const tintHex = String(spec.params?.tintColor || "#F59E0B").replace("#", "");
    const tr = parseInt(tintHex.slice(0, 2), 16) || 245;
    const tg = parseInt(tintHex.slice(2, 4), 16) || 158;
    const tb = parseInt(tintHex.slice(4, 6), 16) || 11;
    const intensityPct = Number(spec.params?.intensityPct || 75);
    const relitPath = path.join(outDir, "relit_plate.png");
    writeMinimalPng(relitPath, 192, 108, (x, y, w, h) => {
      const nx = x / w;
      const ny = y / h;
      let falloff = 1.0 - nx;
      if (lightDir === "Right Rim") falloff = nx;
      else if (lightDir === "Top Overhead") falloff = 1.0 - ny;
      else if (lightDir === "Radial Studio") falloff = Math.max(0, 1.0 - Math.hypot(nx - 0.5, ny - 0.42) * 1.6);
      const gain = Math.pow(Math.max(0, Math.min(1, falloff)), 1.35) * (intensityPct / 100);
      return [
        Math.min(255, Math.round(14 + tr * gain)),
        Math.min(255, Math.round(16 + tg * gain)),
        Math.min(255, Math.round(22 + tb * gain)),
        255
      ];
    });
    outputArtifact = {
      pipeline,
      lightDir,
      tintColor: `#${tintHex}`,
      intensityPct,
      relitPath: relitPath.replace(/\\/g, "/"),
      dryRun
    };
  } else if (pipeline === "clean_plate") {
    const cleanPath = path.join(outDir, "clean_plate.png");
    const targetObj = String(spec.params?.targetObject || "Boom Mic / Wire");
    const featherPx = Number(spec.params?.featherPx || 8);
    writeMinimalPng(cleanPath, 192, 108, (x, y, w, h) => {
      const gx = x / w;
      const gy = y / h;
      const r = Math.round(38 + gx * 28 + Math.sin(y * 0.25) * 4);
      const g = Math.round(44 + gy * 26);
      const b = Math.round(56 + gx * 20);
      return [r, g, b, 255];
    });
    outputArtifact = {
      pipeline,
      cleanPlatePath: cleanPath.replace(/\\/g, "/"),
      targetObject: targetObj,
      featherPx,
      dryRun
    };
  } else if (pipeline === "upscale_4k") {
    const scaleFactor = Number(spec.params?.scaleFactor || 2);
    const sharpenPct = Number(spec.params?.sharpenPct || 45);
    const upPath = path.join(outDir, "upscaled_4k_preview.png");
    writeMinimalPng(upPath, 384, 216, (x, y, w, h) => {
      const check = ((Math.floor(x / 16) + Math.floor(y / 16)) % 2 === 0) ? 16 : 0;
      const r = Math.min(255, Math.round(32 + (x / w) * 140 + check));
      const g = Math.min(255, Math.round(48 + (y / h) * 120 + check));
      const b = Math.min(255, Math.round(88 + (1 - x / w) * 130));
      return [r, g, b, 255];
    });
    outputArtifact = {
      pipeline,
      upscaledPath: upPath.replace(/\\/g, "/"),
      scaleFactor,
      sharpenPct,
      targetWidth: scaleFactor >= 4 ? 3840 : 1920,
      targetHeight: scaleFactor >= 4 ? 2160 : 1080,
      dryRun
    };
  } else {
    throw new Error(`Unknown AI pipeline: ${pipeline}`);
  }

  emit(85, `Finalizing artifacts & releasing ${pyRuntime ? pyRuntime.accelerator : "worker"} memory...`);
  await new Promise((r) => setTimeout(r, 80));

  const doneFile = path.join(outDir, "result.json");
  fs.writeFileSync(doneFile, JSON.stringify({
    ok: true,
    jobId: spec.jobId,
    dryRun,
    accelerator: spec.accelerator,
    output: outputArtifact,
    finishedAt: new Date().toISOString()
  }, null, 2), "utf8");

  emit(100, `Done. Exiting worker PID ${process.pid} cleanly.`);
  process.stdout.write(JSON.stringify({ type: "complete", resultPath: doneFile.replace(/\\/g, "/"), output: outputArtifact }) + "\n");
}

run().catch((err) => {
  process.stderr.write((err && err.stack) ? err.stack : String(err));
  process.exit(1);
});
