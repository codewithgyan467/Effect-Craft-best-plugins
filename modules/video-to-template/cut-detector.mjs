import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { detectDownloaderBinaries } from "../media-downloader/downloader.mjs";

function probeCommand(cmd, args) {
  const r = spawnSync(cmd, args, {
    encoding: "utf8",
    timeout: 3500,
    shell: false,
    stdio: ["ignore", "pipe", "pipe"]
  });
  return r.status === 0;
}

export function detectCutCapabilities() {
  const bins = detectDownloaderBinaries();
  const ffprobe = probeCommand("ffprobe", ["-version"]);
  const pythonCmd = probeCommand("python", ["--version"])
    ? "python"
    : (probeCommand("python3", ["--version"]) ? "python3" : "");
  const pyscenedetect = Boolean(
    probeCommand("scenedetect", ["--version"]) ||
    (pythonCmd && probeCommand(pythonCmd, ["-c", "import scenedetect"]))
  );
  const transnetv2 = Boolean(pythonCmd && probeCommand(pythonCmd, ["-c", "import transnetv2"]));

  return {
    "yt-dlp": bins["yt-dlp"],
    ffmpeg: bins.ffmpeg,
    ffprobe: { installed: ffprobe, path: ffprobe ? "ffprobe" : "", source: ffprobe ? "PATH" : "missing" },
    python: { installed: Boolean(pythonCmd), path: pythonCmd, source: pythonCmd ? "PATH" : "missing" },
    pyscenedetect: { installed: pyscenedetect, source: pyscenedetect ? "python/cli" : "missing" },
    transnetv2: { installed: transnetv2, source: transnetv2 ? "python" : "missing" },
    ffmpeg_scdet: { installed: bins.ffmpeg.installed, source: bins.ffmpeg.installed ? "ffmpeg" : "missing" }
  };
}

export function pickCutDetector(requested, caps) {
  const req = String(requested || "auto");
  if (req === "transnetv2" && caps.transnetv2.installed) return "transnetv2";
  if (req === "pyscenedetect" && caps.pyscenedetect.installed) return "pyscenedetect";
  if (req === "ffmpeg_scdet" && caps.ffmpeg.installed) return "ffmpeg_scdet";
  if (caps.transnetv2.installed) return "transnetv2";
  if (caps.pyscenedetect.installed) return "pyscenedetect";
  if (caps.ffmpeg.installed) return "ffmpeg_scdet";
  return "uniform_fallback";
}

export function buildShotsFromCuts(cutTimes, durationSec) {
  const dur = Math.max(0.5, Number(durationSec) || 10);
  const clean = [0];
  for (const t of cutTimes || []) {
    const n = Number(t);
    if (!Number.isFinite(n) || n <= clean[clean.length - 1] + 0.35 || n >= dur - 0.25) continue;
    clean.push(Number(n.toFixed(3)));
  }
  clean.push(Number(dur.toFixed(3)));

  const shots = [];
  for (let i = 0; i < clean.length - 1; i++) {
    shots.push({
      index: i + 1,
      startSec: clean[i],
      endSec: clean[i + 1],
      durationSec: Number((clean[i + 1] - clean[i]).toFixed(3))
    });
  }
  return shots;
}

export function detectCutsWithFfmpeg(ffmpegBin, videoPath, threshold = 11.5) {
  const r = spawnSync(
    ffmpegBin,
    ["-hide_banner", "-i", videoPath, "-vf", `scdet=threshold=${threshold}`, "-an", "-f", "null", "-"],
    { encoding: "utf8", timeout: 90000, shell: false }
  );
  const log = `${r.stdout || ""}\n${r.stderr || ""}`;
  const cuts = [];
  for (const m of log.matchAll(/lavfi\.scd\.time:\s*([0-9]+(?:\.[0-9]+)?)/g)) {
    cuts.push(Number(m[1]));
  }
  return cuts;
}

export function detectCutsWithPySceneDetect(pythonBin, videoPath) {
  const script = [
    "import json, sys",
    "from scenedetect import detect, ContentDetector",
    "scenes = detect(sys.argv[1], ContentDetector(threshold=27.0))",
    "print(json.dumps([round(s[0].get_seconds(), 3) for s in scenes[1:]]))",
  ].join("; ");
  const r = spawnSync(pythonBin, ["-c", script, videoPath], {
    encoding: "utf8",
    timeout: 90000,
    shell: false
  });
  if (r.status !== 0) return null;
  try {
    const arr = JSON.parse((r.stdout || "[]").trim());
    return Array.isArray(arr) ? arr.map(Number).filter(Number.isFinite) : null;
  } catch {
    return null;
  }
}

export function detectCutsWithTransNetV2(pythonBin, videoPath) {
  const script = [
    "import json, sys",
    "from transnetv2 import TransNetV2",
    "m = TransNetV2()",
    "vf, sp, _ = m.predict_video(sys.argv[1])",
    "scenes = m.predictions_to_scenes(sp)",
    "print(json.dumps([int(s[0]) for s in scenes[1:]]))",
  ].join("; ");
  const r = spawnSync(pythonBin, ["-c", script, videoPath], {
    encoding: "utf8",
    timeout: 180000,
    shell: false
  });
  if (r.status !== 0) return null;
  try {
    const arr = JSON.parse((r.stdout || "[]").trim());
    return Array.isArray(arr) ? arr.map(Number).filter(Number.isFinite) : null;
  } catch {
    return null;
  }
}

export function extractRawRgbThumbnail(ffmpegBin, videoPath, timeSec, w = 64, h = 64) {
  const r = spawnSync(
    ffmpegBin,
    ["-hide_banner", "-loglevel", "error", "-ss", String(Math.max(0, timeSec).toFixed(3)), "-i", videoPath, "-frames:v", "1", "-vf", `scale=${w}:${h}`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
    { timeout: 15000, shell: false, maxBuffer: 2 * 1024 * 1024 }
  );
  if (r.status !== 0 || !r.stdout || r.stdout.length < w * h * 3) return null;
  return r.stdout;
}

export function extractFrameJpeg(ffmpegBin, videoPath, timeSec, outPath, maxW = 512) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const r = spawnSync(
    ffmpegBin,
    ["-hide_banner", "-loglevel", "error", "-y", "-ss", String(Math.max(0, timeSec).toFixed(3)), "-i", videoPath, "-frames:v", "1", "-vf", `scale='min(${maxW},iw)':-2`, "-q:v", "5", outPath],
    { timeout: 15000, shell: false }
  );
  return r.status === 0 && fs.existsSync(outPath);
}
