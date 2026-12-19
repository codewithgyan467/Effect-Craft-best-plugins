import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { sanitizeBlueprint } from "./blueprint-schema.mjs";
import { fingerprintRgbFrames, classifyMotionFromFrames, mapMotionToTransitionAndSfx } from "./color-fingerprint.mjs";
import {
  detectCutCapabilities,
  pickCutDetector,
  buildShotsFromCuts,
  detectCutsWithFfmpeg,
  detectCutsWithPySceneDetect,
  detectCutsWithTransNetV2,
  extractRawRgbThumbnail,
  extractFrameJpeg
} from "./cut-detector.mjs";

function emit(payload) {
  process.stdout.write(JSON.stringify(payload) + "\n");
}

function estimateBeatsFromAudio(ffmpegBin, videoPath, durationSec) {
  // Lightweight offline PCM onset detector using 22050Hz mono s16le pipe
  const r = spawnSync(
    ffmpegBin,
    ["-hide_banner", "-loglevel", "error", "-i", videoPath, "-ac", "1", "-ar", "8000", "-f", "s16le", "-"],
    { timeout: 30000, shell: false, maxBuffer: 8 * 1024 * 1024 }
  );
  if (r.status !== 0 || !r.stdout || r.stdout.length < 3200) {
    const beats = [];
    for (let t = 0; t < durationSec; t += 0.5) beats.push(Number(t.toFixed(3)));
    return { bpm: 120, beats };
  }
  const pcm = r.stdout;
  const winSamples = 400; // 50ms at 8kHz
  const bins = Math.floor(pcm.length / 2 / winSamples);
  const energy = [];
  for (let b = 0; b < bins; b++) {
    let sum = 0;
    const base = b * winSamples * 2;
    for (let i = 0; i < winSamples; i++) {
      const s = pcm.readInt16LE(base + i * 2) / 32768;
      sum += s * s;
    }
    energy.push(Math.sqrt(sum / winSamples));
  }
  const avg = energy.reduce((a, b) => a + b, 0) / Math.max(1, energy.length);
  const thresh = avg * 1.45;
  const beats = [];
  let lastT = -1;
  for (let i = 1; i < energy.length - 1; i++) {
    const t = i * 0.05;
    if (energy[i] > thresh && energy[i] > energy[i - 1] && energy[i] >= energy[i + 1] && t - lastT >= 0.34) {
      beats.push(Number(t.toFixed(3)));
      lastT = t;
    }
  }
  if (beats.length < 2) {
    return { bpm: 120, beats: Array.from({ length: Math.max(2, Math.floor(durationSec / 0.5)) }, (_, i) => Number((i * 0.5).toFixed(3))) };
  }
  const diffs = [];
  for (let i = 1; i < beats.length; i++) diffs.push(beats[i] - beats[i - 1]);
  diffs.sort((a, b) => a - b);
  const median = diffs[Math.floor(diffs.length / 2)] || 0.5;
  const bpm = Math.max(60, Math.min(200, Math.round(60 / median)));
  return { bpm, beats };
}

function makeDryRunFrames() {
  // Deterministic 16x16 RGB synthetic frames: cool dark shadows + vibrant warm accent highlights
  const mk = (baseR, baseG, baseB, accentR, accentG, accentB) => {
    const buf = Buffer.alloc(16 * 16 * 3);
    for (let i = 0; i < 256; i++) {
      const hi = i > 175;
      buf[i * 3] = hi ? accentR : baseR + (i % 16);
      buf[i * 3 + 1] = hi ? accentG : baseG + Math.floor(i / 16);
      buf[i * 3 + 2] = hi ? accentB : baseB;
    }
    return buf;
  };
  return [mk(12, 24, 48, 250, 180, 50), mk(20, 26, 46, 240, 195, 65), mk(16, 22, 42, 255, 165, 42)];
}

async function main() {
  const payloadPath = process.argv[2];
  if (!payloadPath || !fs.existsSync(payloadPath)) {
    throw new Error("Missing worker payload file.");
  }
  const cfg = JSON.parse(fs.readFileSync(payloadPath, "utf8"));
  const jobDir = path.resolve(cfg.jobDir);
  const framesDir = path.join(jobDir, "frames");
  fs.mkdirSync(framesDir, { recursive: true });

  emit({ type: "progress", stage: "init", percent: 5, message: "Starting ephemeral analyzer worker..." });

  if (cfg.dryRun) {
    emit({ type: "progress", stage: "ingest", percent: 25, message: "Dry-run: simulating reference ingest & probe..." });
    const rgbSamples = makeDryRunFrames();
    const { colorProfile, brandKit } = fingerprintRgbFrames(rgbSamples);
    const cuts = [2.4, 5.1, 7.6];
    const durationSec = 10.0;
    const rawShots = buildShotsFromCuts(cuts, durationSec);
    emit({ type: "progress", stage: "cuts", percent: 55, message: `Detected ${rawShots.length} shots (dry-run heuristic).` });
    const shots = rawShots.map((s, idx) => {
      const motionStyle = idx === 1 ? "velocity" : (idx === 2 ? "pan" : "zoom_in");
      const m = mapMotionToTransitionAndSfx(motionStyle, idx);
      return {
        ...s,
        slotName: `Slot ${String(idx + 1).padStart(2, "0")}`,
        motionStyle,
        layout: idx === 2 ? "split_2way" : "single",
        transitionInPresetId: m.transitionInPresetId,
        sfxInFile: m.sfxInFile,
        matchedTemplateId: idx === 0 ? "tpl_hormozi_captions" : "",
        textOverlays: idx === 0
          ? [{ text: "HOOK HEADLINE", xPct: 50, yPct: 24, widthPct: 82, role: "headline", styleHint: "bold_condensed", colorHex: brandKit.accentColor }]
          : []
      };
    });
    const bp = sanitizeBlueprint({
      meta: {
        title: cfg.title || "Dry-Run Reference Edit",
        sourcePlatform: cfg.platform || "youtube",
        fps: 30,
        width: 1080,
        height: 1920,
        aspectRatio: "9:16",
        durationSec,
        bpm: 124,
        mode: cfg.mode || "heuristic"
      },
      brandKit,
      colorProfile,
      beats: [0, 0.48, 0.96, 1.44, 1.92, 2.4, 2.88, 3.36, 3.84, 4.32, 4.8, 5.1, 5.6, 6.1, 6.6, 7.1, 7.6, 8.1, 8.6, 9.1],
      shots
    });
    emit({ type: "done", stage: "done", percent: 100, message: "Blueprint ready (dry-run).", blueprint: bp, frameFiles: [], refPurged: true });
    return;
  }

  const caps = detectCutCapabilities();
  let videoPath = cfg.localPath || "";
  let downloadedRef = false;

  if (cfg.kind === "url") {
    if (!caps["yt-dlp"].installed) {
      throw new Error("yt-dlp is not installed. Install it via the Media Downloader module or add yt-dlp to PATH.");
    }
    emit({ type: "progress", stage: "ingest", percent: 12, message: "Downloading bounded reference clip (auto-purged after analysis)..." });
    videoPath = path.join(jobDir, "ref.mp4");
    const maxSec = Math.max(10, Math.min(90, Number(cfg.maxDurationSec) || 60));
    const dl = spawnSync(
      caps["yt-dlp"].path,
      [
        "--no-playlist",
        "--no-colors",
        "-f", "bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720][ext=mp4]/best",
        "--merge-output-format", "mp4",
        "--download-sections", `*0-${maxSec}`,
        "-o", videoPath,
        "--", cfg.url
      ],
      { encoding: "utf8", timeout: 120000, shell: false }
    );
    if (dl.status !== 0 || !fs.existsSync(videoPath)) {
      throw new Error(`yt-dlp failed to fetch reference clip: ${(dl.stderr || "").slice(0, 260)}`);
    }
    downloadedRef = true;
  }

  if (!videoPath || !fs.existsSync(videoPath)) {
    throw new Error("Reference video file missing.");
  }

  let width = 1080, height = 1920, fps = 30, durationSec = 10;
  if (caps.ffprobe.installed) {
    const pr = spawnSync(
      "ffprobe",
      ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate,duration", "-show_entries", "format=duration", "-of", "json", videoPath],
      { encoding: "utf8", timeout: 15000, shell: false }
    );
    if (pr.status === 0) {
      try {
        const info = JSON.parse(pr.stdout || "{}");
        const st = info.streams?.[0] || {};
        if (st.width) width = Number(st.width);
        if (st.height) height = Number(st.height);
        const durCand = Number(st.duration || info.format?.duration);
        if (Number.isFinite(durCand) && durCand > 0.4) durationSec = durCand;
        if (st.r_frame_rate && String(st.r_frame_rate).includes("/")) {
          const [n, d] = String(st.r_frame_rate).split("/").map(Number);
          if (n > 0 && d > 0) fps = Math.round(n / d);
        }
      } catch {}
    }
  }

  const detector = pickCutDetector(cfg.detector || "auto", caps);
  emit({ type: "progress", stage: "cuts", percent: 42, message: `Detecting shot cuts using ${detector}...` });
  let cuts = [];
  if (detector === "transnetv2" && caps.python.installed) {
    const frameCuts = detectCutsWithTransNetV2(caps.python.path, videoPath);
    if (frameCuts) cuts = frameCuts.map((f) => f / Math.max(1, fps));
  } else if (detector === "pyscenedetect" && caps.python.installed) {
    cuts = detectCutsWithPySceneDetect(caps.python.path, videoPath) || [];
  } else if (detector === "ffmpeg_scdet" && caps.ffmpeg.installed) {
    cuts = detectCutsWithFfmpeg(caps.ffmpeg.path, videoPath);
  }
  if (cuts.length === 0 && durationSec > 3) {
    for (let t = 2.5; t < durationSec - 1; t += 2.5) cuts.push(Number(t.toFixed(2)));
  }

  const rawShots = buildShotsFromCuts(cuts, durationSec);
  emit({ type: "progress", stage: "color", percent: 68, message: `Fingerprinting ${rawShots.length} shots & extracting rhythm...` });

  const rgbAll = [];
  const frameFiles = [];
  const shots = rawShots.map((s, idx) => {
    let motionStyle = s.durationSec < 0.85 ? "velocity" : "static";
    if (caps.ffmpeg.installed) {
      const mid = (s.startSec + s.endSec) * 0.5;
      const startRgb = extractRawRgbThumbnail(caps.ffmpeg.path, videoPath, s.startSec + 0.05);
      const midRgb = extractRawRgbThumbnail(caps.ffmpeg.path, videoPath, mid);
      const endRgb = extractRawRgbThumbnail(caps.ffmpeg.path, videoPath, Math.max(s.startSec + 0.05, s.endSec - 0.08));
      if (midRgb) rgbAll.push(midRgb);
      if (startRgb && endRgb) motionStyle = classifyMotionFromFrames(startRgb, midRgb, endRgb, s.durationSec);
      const outJpg = path.join(framesDir, `shot_${String(idx + 1).padStart(2, "0")}.jpg`);
      if (extractFrameJpeg(caps.ffmpeg.path, videoPath, mid, outJpg, 512)) frameFiles.push(outJpg);
    }
    const mapped = mapMotionToTransitionAndSfx(motionStyle, idx);
    return {
      ...s,
      slotName: `Slot ${String(idx + 1).padStart(2, "0")}`,
      motionStyle,
      layout: "single",
      transitionInPresetId: mapped.transitionInPresetId,
      sfxInFile: mapped.sfxInFile,
      matchedTemplateId: "",
      textOverlays: []
    };
  });

  const { colorProfile, brandKit } = fingerprintRgbFrames(rgbAll);
  const rhythm = caps.ffmpeg.installed
    ? estimateBeatsFromAudio(caps.ffmpeg.path, videoPath, durationSec)
    : { bpm: 120, beats: [] };

  let refPurged = false;
  if (downloadedRef && cfg.autoPurgeRef !== false) {
    try { fs.unlinkSync(videoPath); refPurged = true; } catch {}
  }

  const blueprint = sanitizeBlueprint({
    meta: {
      title: cfg.title || "Reference Edit",
      sourcePlatform: cfg.platform || "local",
      fps,
      width,
      height,
      aspectRatio: height > width ? "9:16" : (width === height ? "1:1" : "16:9"),
      durationSec,
      bpm: rhythm.bpm,
      mode: cfg.mode || "heuristic"
    },
    brandKit,
    colorProfile,
    beats: rhythm.beats,
    shots
  });

  emit({
    type: "done",
    stage: "done",
    percent: 100,
    message: `Analyzed ${shots.length} shots (${detector}).${refPurged ? " Reference clip purged." : ""}`,
    blueprint,
    detectorUsed: detector,
    frameFiles,
    refPurged
  });
}

main().catch((err) => {
  emit({ type: "error", stage: "error", percent: 0, message: err?.message || String(err) });
  process.exit(1);
});
