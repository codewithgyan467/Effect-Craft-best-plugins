import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { ROOT, execControl, buildToolJsx, invalidateStatusCache } from "../../gateway/control-queue.mjs";

export const DOWNLOADS_DIR = path.join(ROOT, "assets", "downloads");
export const BIN_DIR = path.join(ROOT, "assets", "bin");
const HISTORY_FILE = path.join(DOWNLOADS_DIR, "history.json");

const SHELL_META_RE = /[`$;|&<>\r\n\0]/;
const TIME_RE = /^(?:(\d{1,2}):)?([0-5]?\d):([0-5]\d)$|^\d+(?:\.\d+)?$/;
const ALLOWED_FORMATS = new Set(["best_mp4", "1080p", "720p", "audio_mp3", "audio_wav", "image_gallery"]);
const ALLOWED_COOKIES = new Set(["none", "chrome", "edge", "firefox", "brave", "file"]);

const OFFICIAL_RELEASES = {
  "yt-dlp": {
    win32: { url: "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe", file: "yt-dlp.exe" },
    default: { url: "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp", file: "yt-dlp" }
  },
  "gallery-dl": {
    win32: { url: "https://github.com/mikf/gallery-dl/releases/latest/download/gallery-dl.exe", file: "gallery-dl.exe" },
    default: { url: "https://github.com/mikf/gallery-dl/releases/latest/download/gallery-dl.bin", file: "gallery-dl" }
  }
};

const jobs = new Map();
fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });
fs.mkdirSync(BIN_DIR, { recursive: true });

export function detectPlatform(hostname) {
  const h = String(hostname || "").toLowerCase();
  if (h.includes("youtube.com") || h === "youtu.be") return "youtube";
  if (h.includes("instagram.com") || h.includes("instagr.am")) return "instagram";
  if (h.includes("pinterest.") || h === "pin.it") return "pinterest";
  return "other";
}

export function validateMediaUrl(rawUrl) {
  const s = String(rawUrl || "").trim();
  if (!s) throw new Error("URL is required.");
  if (SHELL_META_RE.test(s) || /\s/.test(s)) {
    throw new Error("Rejected URL containing unsafe characters or whitespace.");
  }
  let parsed;
  try {
    parsed = new URL(s);
  } catch {
    throw new Error("Invalid URL format.");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(`Unsupported URL scheme "${parsed.protocol}" (only http/https allowed).`);
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "0.0.0.0" ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    throw new Error("Local or private network URLs are not allowed.");
  }
  return {
    url: parsed.href,
    hostname: host,
    platform: detectPlatform(host)
  };
}

export function validateClipTime(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (SHELL_META_RE.test(s) || !TIME_RE.test(s)) {
    throw new Error(`Invalid clip time "${s}" (use MM:SS, HH:MM:SS, or seconds).`);
  }
  return s;
}

function findBinary(name) {
  const exe = process.platform === "win32" ? `${name}.exe` : name;
  const localCand = path.join(BIN_DIR, exe);
  if (fs.existsSync(localCand)) {
    return { installed: true, path: localCand, source: "assets/bin" };
  }
  const probe = spawnSync(process.platform === "win32" ? "where" : "which", [name], {
    encoding: "utf8",
    timeout: 2500,
    shell: false,
    stdio: ["ignore", "pipe", "pipe"]
  });
  if (probe.status === 0 && probe.stdout) {
    const first = probe.stdout.split(/\r?\n/).map((x) => x.trim()).find(Boolean);
    if (first && fs.existsSync(first)) {
      return { installed: true, path: first, source: "PATH" };
    }
  }
  return { installed: false, path: "", source: "missing" };
}

export function detectDownloaderBinaries() {
  return {
    "yt-dlp": findBinary("yt-dlp"),
    "gallery-dl": findBinary("gallery-dl"),
    ffmpeg: findBinary("ffmpeg")
  };
}

export async function installDownloaderBinary(toolId) {
  const spec = OFFICIAL_RELEASES[toolId];
  if (!spec) throw new Error(`Unsupported binary installer: ${toolId}. Install ffmpeg from https://ffmpeg.org/ or via winget/brew.`);
  const target = process.platform === "win32" ? spec.win32 : spec.default;
  const dest = path.join(BIN_DIR, target.file);
  const res = await fetch(target.url, {
    redirect: "follow",
    headers: { "User-Agent": "EffectCraftStudioSuite/2.0" }
  });
  if (!res.ok) throw new Error(`Failed downloading ${toolId} (HTTP ${res.status}).`);
  const tmp = `${dest}.tmp`;
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 10000) throw new Error("Downloaded binary appears incomplete.");
  fs.writeFileSync(tmp, buf);
  if (process.platform !== "win32") {
    try { fs.chmodSync(tmp, 0o755); } catch {}
  }
  fs.renameSync(tmp, dest);
  return { ok: true, toolId, path: dest.replace(/\\/g, "/"), bytes: buf.length };
}

export function buildYtDlpArgs({ url, format = "best_mp4", startTime = "", endTime = "", outDir, cookieSource = "none", cookieFile = "" }) {
  const safeFormat = ALLOWED_FORMATS.has(format) ? format : "best_mp4";
  const safeCookie = ALLOWED_COOKIES.has(cookieSource) ? cookieSource : "none";
  const args = ["--no-playlist", "--newline", "--no-colors", "-o", path.join(outDir, "%(title).60s-%(id)s.%(ext)s")];

  if (safeFormat === "audio_mp3") {
    args.push("-x", "--audio-format", "mp3", "--audio-quality", "0");
  } else if (safeFormat === "audio_wav") {
    args.push("-x", "--audio-format", "wav");
  } else if (safeFormat === "1080p") {
    args.push("-f", "bestvideo[height<=1080][ext=mp4]+bestaudio[ext=m4a]/best[height<=1080][ext=mp4]/best", "--merge-output-format", "mp4");
  } else if (safeFormat === "720p") {
    args.push("-f", "bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720][ext=mp4]/best", "--merge-output-format", "mp4");
  } else {
    args.push("-f", "bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best", "--merge-output-format", "mp4");
  }

  const sT = validateClipTime(startTime);
  const eT = validateClipTime(endTime);
  if (sT || eT) {
    args.push("--download-sections", `*${sT || "0"}-${eT || "inf"}`);
  }

  if (safeCookie === "file" && cookieFile) {
    const cleanFile = path.resolve(String(cookieFile).trim().replace(/^["']+|["']+$/g, ""));
    if (!SHELL_META_RE.test(cleanFile) && fs.existsSync(cleanFile)) {
      args.push("--cookies", cleanFile);
    }
  } else if (safeCookie !== "none" && safeCookie !== "file") {
    args.push("--cookies-from-browser", safeCookie);
  }

  args.push("--", url);
  return args;
}

export function buildGalleryDlArgs({ url, outDir, cookieSource = "none", cookieFile = "" }) {
  const safeCookie = ALLOWED_COOKIES.has(cookieSource) ? cookieSource : "none";
  const args = ["-D", outDir, "--filename", "{category}_{id}_{num}.{extension}"];
  if (safeCookie === "file" && cookieFile) {
    const cleanFile = path.resolve(String(cookieFile).trim().replace(/^["']+|["']+$/g, ""));
    if (!SHELL_META_RE.test(cleanFile) && fs.existsSync(cleanFile)) {
      args.push("--cookies", cleanFile);
    }
  } else if (safeCookie !== "none" && safeCookie !== "file") {
    args.push("--cookies-from-browser", safeCookie);
  }
  args.push("--", url);
  return args;
}

function readHistory() {
  if (!fs.existsSync(HISTORY_FILE)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(HISTORY_FILE, "utf8"));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function appendHistory(entry) {
  const list = readHistory();
  list.unshift(entry);
  fs.writeFileSync(HISTORY_FILE, JSON.stringify(list.slice(0, 60), null, 2) + "\n", "utf8");
}

export function listHistory() {
  return readHistory().filter((x) => x && (!x.filePath || fs.existsSync(x.filePath)));
}

export function listJobs() {
  return Array.from(jobs.values())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 20)
    .map(({ _child, ...pub }) => pub);
}

export function getJob(jobId) {
  const j = jobs.get(jobId);
  if (!j) return null;
  const { _child, ...pub } = j;
  return pub;
}

export function cancelDownloadJob(jobId) {
  const j = jobs.get(jobId);
  if (!j) throw new Error(`Download job not found: ${jobId}`);
  j.status = "cancelled";
  if (j._child && !j._child.killed) {
    try { j._child.kill(); } catch {}
  }
  j.message = "Cancelled by user.";
  return getJob(jobId);
}

export function enqueueDownloadJob({
  url,
  engine = "auto",
  format = "best_mp4",
  startTime = "",
  endTime = "",
  cookieSource = "none",
  cookieFile = "",
  dryRun = false
}) {
  const validated = validateMediaUrl(url);
  const safeStart = validateClipTime(startTime);
  const safeEnd = validateClipTime(endTime);
  const useGallery = engine === "gallery-dl" || format === "image_gallery" || (engine === "auto" && validated.platform === "pinterest" && format === "image_gallery");
  const chosenEngine = useGallery ? "gallery-dl" : "yt-dlp";
  const outDir = path.join(DOWNLOADS_DIR, dryRun ? "dry-run" : validated.platform);
  fs.mkdirSync(outDir, { recursive: true });

  const args = chosenEngine === "gallery-dl"
    ? buildGalleryDlArgs({ url: validated.url, outDir, cookieSource, cookieFile })
    : buildYtDlpArgs({ url: validated.url, format, startTime: safeStart, endTime: safeEnd, outDir, cookieSource, cookieFile });

  const id = `dl_${Date.now().toString(36)}_${crypto.randomBytes(2).toString("hex")}`;
  const job = {
    id,
    url: validated.url,
    platform: validated.platform,
    engine: chosenEngine,
    format,
    dryRun: Boolean(dryRun),
    commandPreview: [chosenEngine, ...args],
    outDir: outDir.replace(/\\/g, "/"),
    status: "queued",
    progress: 0,
    message: "Queued local download...",
    files: [],
    createdAt: new Date().toISOString(),
    _child: null
  };
  jobs.set(id, job);

  if (dryRun) {
    setImmediate(() => {
      const ext = format === "audio_mp3" ? ".mp3" : (format === "audio_wav" ? ".wav" : (chosenEngine === "gallery-dl" ? ".png" : ".mp4"));
      const mockFile = path.join(outDir, `${id}_mock${ext}`);
      fs.writeFileSync(mockFile, Buffer.from(`DRY_RUN_MEDIA_${id}`));
      job.status = "completed";
      job.progress = 100;
      job.files = [mockFile.replace(/\\/g, "/")];
      job.message = `Dry-run complete (${chosenEngine}, shell:false verified).`;
    });
    return getJob(id);
  }

  const bins = detectDownloaderBinaries();
  const binInfo = bins[chosenEngine];
  if (!binInfo || !binInfo.installed) {
    job.status = "failed";
    job.message = `${chosenEngine} is not installed. Click Install ${chosenEngine} in the Binary Setup panel.`;
    return getJob(id);
  }

  const beforeFiles = new Set(fs.readdirSync(outDir));
  job.status = "running";
  job.progress = 8;
  job.message = `Launching ephemeral ${chosenEngine} worker...`;

  const child = spawn(binInfo.path, args, {
    cwd: ROOT,
    shell: false,
    stdio: ["ignore", "pipe", "pipe"]
  });
  job._child = child;
  let errText = "";

  child.stdout.on("data", (chunk) => {
    const text = chunk.toString("utf8");
    const pctMatch = text.match(/(\d{1,3}(?:\.\d+)?)%/);
    if (pctMatch) {
      job.progress = Math.max(job.progress, Math.min(99, Math.round(Number(pctMatch[1]))));
      job.message = `Downloading... ${job.progress}%`;
    }
  });
  child.stderr.on("data", (chunk) => { errText += chunk.toString("utf8"); });

  child.on("close", (code) => {
    job._child = null;
    if (job.status === "cancelled") return;
    if (code !== 0) {
      job.status = "failed";
      job.message = (errText.trim().split(/\r?\n/).pop() || `${chosenEngine} exited with code ${code}`).slice(0, 240);
      return;
    }
    const afterFiles = fs.readdirSync(outDir).filter((f) => !beforeFiles.has(f)).map((f) => path.join(outDir, f).replace(/\\/g, "/"));
    job.status = "completed";
    job.progress = 100;
    job.files = afterFiles;
    job.message = `Saved ${afterFiles.length} file(s) to assets/downloads/${validated.platform}/`;
    for (const fp of afterFiles) {
      appendHistory({
        id: `${id}_${path.basename(fp)}`,
        title: path.basename(fp),
        platform: validated.platform,
        engine: chosenEngine,
        format,
        filePath: fp,
        sourceUrl: validated.url,
        createdAt: new Date().toISOString()
      });
    }
  });

  child.on("error", (err) => {
    job._child = null;
    job.status = "failed";
    job.message = err.message;
  });

  return getJob(id);
}

export async function importDownloadedFileToComp(filePath) {
  const resolved = path.resolve(String(filePath || "").trim().replace(/^["']+|["']+$/g, ""));
  if (!resolved.startsWith(path.resolve(DOWNLOADS_DIR))) {
    throw new Error("Only files inside assets/downloads/ can be imported via Media Downloader.");
  }
  if (!fs.existsSync(resolved)) {
    throw new Error("Downloaded file not found on disk.");
  }
  const norm = resolved.replace(/\\/g, "/");
  const isAudio = /\.(mp3|wav|m4a|aac|ogg)$/i.test(norm);
  const jsx = buildToolJsx(
    "Media Downloader: Import Asset",
    isAudio
      ? `var c = activeComp(); var l = importSfxToComp(c, ${JSON.stringify(norm)}, c.time, 0); "Imported audio '" + l.name + "' at playhead.";`
      : `var c = activeComp(); var l = importMediaToComp(c, ${JSON.stringify(norm)}, false); if (!l) throw new Error("Failed importing media."); fitCover(c, l, 0); "Imported '" + l.name + "' into active comp.";`
  );
  const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Import Downloaded Media" } }, 30000);
  if (r && (r.error || r.ok === false)) {
    throw new Error(r.error?.message || r.error || "Import failed.");
  }
  invalidateStatusCache();
  return { ok: true, message: r?.result || "Imported downloaded media into active comp." };
}
