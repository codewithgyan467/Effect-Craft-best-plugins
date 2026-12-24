import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";
import {
  ROOT,
  PUBLIC_DIR,
  STARTER_DIR,
  TEXTURE_DIR,
  SFX_DIR,
  EXPORTS_DIR,
  GENERATED_DIR,
  TEMP_JOBS_DIR,
  resolveControlPort,
  runQueuedControl,
  sendControlRequests,
  execControl,
  getControlActiveCount,
  getLastStatusCache,
  setLastStatusCache,
  invalidateStatusCache,
  loadStudioCore,
  resolveAutoSfxServer,
  buildItemJsx,
  buildToolJsx,
  readJsonBody,
  sendJson
} from "../gateway/control-queue.mjs";
import {
  probeHostCapabilities,
  getCachedCapabilities,
  invalidateHostCapabilities
} from "../gateway/host-adapter.mjs";
import { findAfterEffectsExe, runPresetInAfterEffects, runRawJsxInAfterEffects } from "../gateway/ae-bridge.mjs";
import {
  getMergedCatalog,
  getModulePresetApplyCode,
  getModuleDescriptor,
  toggleModuleFlag,
  updateControlPortSetting,
  tryServeModuleStatic,
  handleModuleApi
} from "../gateway/module-loader.mjs";
import { parseSvgToShapes } from "../gateway/svg-parser.mjs";

const HUB_PATH = path.join(ROOT, "src", "scriptui", "EffectCraft Studio Hub.jsx");
const DIST_PLUGINS = path.join(ROOT, "dist", "Plug-ins").replace(/\\/g, "/");
const MEDIA_ROOT = path.join(ROOT, "assets", "media");
const TEXTURES_ROOT = path.join(ROOT, "assets", "textures");
const SAVED_DIR = path.join(MEDIA_ROOT, "saved");
const FOLDERS_CONFIG = path.join(MEDIA_ROOT, "user-folders.json");
const SFX_SAVED_DIR = path.join(SFX_DIR, "saved");
const SFX_FOLDERS_CONFIG = path.join(SFX_DIR, "user-folders.json");
const MOGRT_DIR = path.join(ROOT, "assets", "mogrtkit");
const HTTP_PORT = Number(process.env.STUDIO_BROWSER_PORT || 47321);

fs.mkdirSync(STARTER_DIR, { recursive: true });
fs.mkdirSync(SAVED_DIR, { recursive: true });
fs.mkdirSync(SFX_DIR, { recursive: true });
fs.mkdirSync(SFX_SAVED_DIR, { recursive: true });
fs.mkdirSync(MOGRT_DIR, { recursive: true });
fs.mkdirSync(EXPORTS_DIR, { recursive: true });
fs.mkdirSync(GENERATED_DIR, { recursive: true });
fs.mkdirSync(TEMP_JOBS_DIR, { recursive: true });

const USER_AGENT = "EffectCraftStudioSuite/2.0 (https://github.com/local)";
const IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const VIDEO_EXTS = new Set([".mp4", ".webm", ".mov"]);
const AUDIO_EXTS = new Set([".wav", ".mp3", ".aac", ".m4a", ".ogg"]);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".aac": "audio/aac",
  ".m4a": "audio/mp4",
  ".ogg": "audio/ogg"
};

function readUserFolders() {
  if (!fs.existsSync(FOLDERS_CONFIG)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(FOLDERS_CONFIG, "utf8"));
    return Array.isArray(raw) ? raw.filter((f) => typeof f === "string" && fs.existsSync(f)) : [];
  } catch {
    return [];
  }
}

function mediaTypeForExt(ext) {
  if (IMAGE_EXTS.has(ext)) return "image";
  if (VIDEO_EXTS.has(ext)) return "video";
  return null;
}

function isAllowedMediaFile(filePath) {
  const resolved = path.resolve(filePath);
  const ext = path.extname(resolved).toLowerCase();
  if (!mediaTypeForExt(ext) || !fs.existsSync(resolved)) return false;
  const roots = [MEDIA_ROOT, TEXTURES_ROOT, ...readUserFolders()].map((r) => path.resolve(r).toLowerCase());
  const target = resolved.toLowerCase();
  return roots.some((r) => target === r || target.startsWith(r + path.sep));
}

function listLocalMedia() {
  const items = [];
  const manifestPath = path.join(STARTER_DIR, "manifest.json");
  if (fs.existsSync(manifestPath)) {
    try {
      const m = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
      for (const entry of m) {
        const abs = path.join(STARTER_DIR, entry.file);
        if (!fs.existsSync(abs)) continue;
        items.push({
          id: entry.id,
          title: entry.name,
          type: entry.type,
          license: entry.license || "CC0",
          source: entry.source || "Starter Pack",
          tags: entry.tags || [],
          localPath: abs.replace(/\\/g, "/"),
          previewUrl: `/api/media/file?path=${encodeURIComponent(abs)}`,
          group: "starter"
        });
      }
    } catch {}
  }

  const texManifestPath = path.join(TEXTURE_DIR, "manifest.json");
  if (fs.existsSync(texManifestPath)) {
    try {
      const tm = JSON.parse(fs.readFileSync(texManifestPath, "utf8"));
      for (const entry of tm) {
        const abs = path.join(TEXTURE_DIR, entry.file);
        if (!fs.existsSync(abs)) continue;
        items.push({
          id: entry.id,
          title: entry.name,
          type: entry.type || "image",
          license: entry.license || "CC0 Tactile",
          source: "Editorial Textures",
          tags: ["texture", "editorial", "tactile"],
          localPath: abs.replace(/\\/g, "/"),
          previewUrl: `/api/media/file?path=${encodeURIComponent(abs)}`,
          group: "textures"
        });
      }
    } catch {}
  }

  function scanDir(dir, groupName, licenseLabel, sourceLabel, recursive = false, maxItems = 400) {
    if (!fs.existsSync(dir)) return;
    let added = 0;
    function walk(curDir, depth) {
      if (added >= maxItems || depth > 3) return;
      let entries = [];
      try {
        entries = fs.readdirSync(curDir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const ent of entries) {
        if (added >= maxItems) return;
        const abs = path.join(curDir, ent.name);
        if (ent.isDirectory()) {
          if (recursive && !ent.name.startsWith(".")) walk(abs, depth + 1);
          continue;
        }
        if (!ent.isFile()) continue;
        const ext = path.extname(ent.name).toLowerCase();
        const mtype = mediaTypeForExt(ext);
        if (!mtype) continue;
        added++;
        items.push({
          id: `${groupName}_${added}_${ent.name}`,
          title: ent.name,
          type: mtype,
          license: licenseLabel,
          source: sourceLabel,
          folderRoot: path.resolve(dir).replace(/\\/g, "/"),
          tags: [groupName, mtype],
          localPath: abs.replace(/\\/g, "/"),
          previewUrl: `/api/media/file?path=${encodeURIComponent(abs)}`,
          group: groupName
        });
      }
    }
    walk(dir, 0);
  }

  scanDir(SAVED_DIR, "saved", "CC0 / Downloaded", "Downloaded CC0", false, 200);
  for (const uf of readUserFolders()) {
    scanDir(uf, "local", "Local Moodboard", path.basename(uf), true, 400);
  }
  return { items, userFolders: readUserFolders() };
}

function readSfxUserFolders() {
  if (!fs.existsSync(SFX_FOLDERS_CONFIG)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(SFX_FOLDERS_CONFIG, "utf8"));
    return Array.isArray(raw) ? raw.filter((f) => typeof f === "string" && fs.existsSync(f)) : [];
  } catch {
    return [];
  }
}

function isAllowedAudioFile(filePath) {
  const resolved = path.resolve(filePath);
  const ext = path.extname(resolved).toLowerCase();
  if (!AUDIO_EXTS.has(ext) || !fs.existsSync(resolved)) return false;
  const roots = [SFX_DIR, ...readSfxUserFolders()].map((r) => path.resolve(r).toLowerCase());
  const target = resolved.toLowerCase();
  return roots.some((r) => target === r || target.startsWith(r + path.sep));
}

function listSfxLibrary() {
  const items = [];
  const manifestPath = path.join(SFX_DIR, "manifest.json");
  if (fs.existsSync(manifestPath)) {
    try {
      const raw = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
      for (const s of raw) {
        const abs = path.join(SFX_DIR, s.file);
        if (!fs.existsSync(abs)) continue;
        items.push({
          ...s,
          localPath: abs.replace(/\\/g, "/"),
          audioUrl: `/api/sfx/file?path=${encodeURIComponent(abs)}`,
          group: "builtin"
        });
      }
    } catch {}
  }
  for (const uf of readSfxUserFolders()) {
    try {
      for (const ent of fs.readdirSync(uf, { withFileTypes: true })) {
        if (!ent.isFile()) continue;
        const ext = path.extname(ent.name).toLowerCase();
        if (!AUDIO_EXTS.has(ext)) continue;
        const abs = path.join(uf, ent.name);
        items.push({
          id: `custom_${ent.name}`,
          file: ent.name,
          name: ent.name.replace(/\.[^.]+$/, ""),
          category: "My SFX Folder",
          durationSec: 0,
          license: `Local (${path.basename(uf)})`,
          desc: abs,
          localPath: abs.replace(/\\/g, "/"),
          audioUrl: `/api/sfx/file?path=${encodeURIComponent(abs)}`,
          group: "custom"
        });
      }
    } catch {}
  }
  try {
    for (const ent of fs.readdirSync(SFX_SAVED_DIR, { withFileTypes: true })) {
      if (!ent.isFile()) continue;
      const ext = path.extname(ent.name).toLowerCase();
      if (!AUDIO_EXTS.has(ext)) continue;
      const abs = path.join(SFX_SAVED_DIR, ent.name);
      items.push({
        id: `savedsfx_${ent.name}`,
        file: ent.name,
        name: ent.name.replace(/^[a-z0-9]+_/, "").replace(/\.[^.]+$/, "").replace(/_/g, " "),
        category: "Downloaded CC0",
        durationSec: 0,
        license: "CC0 / Public Domain",
        desc: abs,
        localPath: abs.replace(/\\/g, "/"),
        audioUrl: `/api/sfx/file?path=${encodeURIComponent(abs)}`,
        group: "saved"
      });
    }
  } catch {}
  return { items, userFolders: readSfxUserFolders() };
}

async function searchOpenSourceAudio(query) {
  const q = (query || "camera shutter").trim();
  const out = [];
  const tasks = [];

  tasks.push((async () => {
    try {
      const wmUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q + " filetype:audio")}&gsrnamespace=6&gsrlimit=12&prop=imageinfo&iiprop=url|extmetadata|size|mime&format=json`;
      const r = await fetch(wmUrl, { headers: { "User-Agent": USER_AGENT } });
      if (!r.ok) return;
      const d = await r.json();
      for (const page of Object.values(d?.query?.pages || {})) {
        const info = page?.imageinfo?.[0];
        const lic = String(info?.extmetadata?.LicenseShortName?.value || "");
        if (!info?.url || !/wav|mp3|mpeg|ogg|audio/i.test(info?.mime || info.url)) continue;
        if (!/CC0|Public domain|PD/i.test(lic)) continue;
        if ((info.size || 0) > 8 * 1024 * 1024) continue;
        out.push({
          id: `wm_aud_${page.pageid}`,
          name: String(page.title || "").replace(/^File:/, "").replace(/\.[^.]+$/, ""),
          category: "Online CC0",
          durationSec: 0,
          license: `${lic || "CC0"} · Wikimedia`,
          desc: "Free CC0 / Public Domain audio found via Wikimedia Commons",
          downloadUrl: info.url,
          audioUrl: info.url
        });
      }
    } catch {}
  })());

  tasks.push((async () => {
    try {
      const iaUrl = `https://archive.org/advancedsearch.php?q=mediatype:audio+AND+licenseurl:*publicdomain*+AND+(${encodeURIComponent(q)})&fl[]=identifier,title&rows=6&output=json`;
      const r = await fetch(iaUrl, { headers: { "User-Agent": USER_AGENT } });
      if (!r.ok) return;
      const d = await r.json();
      for (const doc of (d?.response?.docs || []).slice(0, 4)) {
        const meta = await fetch(`https://archive.org/metadata/${doc.identifier}/files`, { headers: { "User-Agent": USER_AGENT } }).then((x) => x.json());
        const snd = (meta?.result || []).find((f) => /\.(wav|mp3)$/i.test(String(f.name)) && Number(f.size) > 2048 && Number(f.size) < 8 * 1024 * 1024);
        if (!snd) continue;
        const dl = `https://archive.org/download/${doc.identifier}/${encodeURIComponent(snd.name)}`;
        out.push({
          id: `ia_aud_${doc.identifier}`,
          name: String(doc.title || doc.identifier),
          category: "Online CC0",
          durationSec: 0,
          license: "Public Domain · Archive.org",
          desc: "Free Public Domain audio from Internet Archive",
          downloadUrl: dl,
          audioUrl: dl
        });
      }
    } catch {}
  })());

  await Promise.all(tasks);
  return out;
}

function parseSrtTimestampSec(ts) {
  const m = String(ts || "").trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
  if (!m) return null;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4].padEnd(3, "0").slice(0, 3)) / 1000;
}

function parseLrcTimestampSec(ts) {
  const m = String(ts || "").trim().match(/^(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?$/);
  if (!m) return null;
  const frac = m[3] ? Number(m[3].padEnd(3, "0").slice(0, 3)) / 1000 : 0;
  return Number(m[1]) * 60 + Number(m[2]) + frac;
}

function parseCaptionsInput(rawText, wordsPerCue = 2, secPerCue = 0.45, splitMode = "auto", preserveAbsolute = false) {
  const clean = String(rawText || "").replace(/\r\n/g, "\n").trim();
  if (!clean) return [];

  // 1. SRT subtitles
  const srtBlocks = clean.split(/\n{2,}/);
  const srtCues = [];
  for (const blk of srtBlocks) {
    const lines = blk.split("\n").map((s) => s.trim()).filter(Boolean);
    const arrowIdx = lines.findIndex((l) => l.includes("-->"));
    if (arrowIdx >= 0) {
      const parts = lines[arrowIdx].split("-->");
      const st = parseSrtTimestampSec(parts[0]);
      const en = parseSrtTimestampSec(parts[1]);
      const body = lines.slice(arrowIdx + 1).join(" ").trim();
      if (st !== null && en !== null && body) {
        srtCues.push({ start: Math.max(0, st), end: Math.max(st + 0.12, en), text: body });
      }
    }
  }
  if (srtCues.length > 0) {
    const tBase = preserveAbsolute ? 0 : srtCues[0].start;
    return srtCues.map((c) => ({
      start: Math.max(0, Number((c.start - tBase).toFixed(3))),
      end: Math.max(0.15, Number((c.end - tBase).toFixed(3))),
      text: c.text
    }));
  }

  // 2. LRC synced song lyrics ([mm:ss.xx] line)
  const lrcRows = [];
  for (const rawLine of clean.split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;
    const tagMatches = [...line.matchAll(/\[(\d{1,2}:\d{2}(?:[.:]\d{1,3})?)\]/g)];
    if (tagMatches.length === 0) continue;
    const textPart = line.replace(/\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]/g, "").trim();
    if (!textPart) continue;
    for (const tm of tagMatches) {
      const sec = parseLrcTimestampSec(tm[1]);
      if (sec !== null) lrcRows.push({ start: sec, text: textPart });
    }
  }
  if (lrcRows.length > 0) {
    lrcRows.sort((a, b) => a.start - b.start);
    const tBase = preserveAbsolute ? 0 : lrcRows[0].start;
    const defDur = Math.max(0.5, Math.min(8.0, Number(secPerCue) || 2.0));
    return lrcRows.map((row, idx) => {
      const start = Math.max(0, Number((row.start - tBase).toFixed(3)));
      const nxt = idx + 1 < lrcRows.length ? Math.max(start + 0.25, Number((lrcRows[idx + 1].start - tBase).toFixed(3))) : start + defDur;
      return { start, end: nxt, text: row.text };
    });
  }

  // 3. Plain lyrics line-by-line vs flat word-chunking
  const lines = clean.split(/[\n|]+/).map((s) => s.trim()).filter(Boolean);
  const useLines = splitMode === "line" || (splitMode === "auto" && lines.length > 1);
  const dur = Math.max(0.18, Math.min(12.0, Number(secPerCue) || (useLines ? 2.2 : 0.45)));
  const cues = [];
  if (useLines) {
    let cursor = 0;
    for (const ln of lines) {
      cues.push({ start: Number(cursor.toFixed(3)), end: Number((cursor + dur).toFixed(3)), text: ln });
      cursor += dur;
    }
    return cues;
  }

  const wpn = Math.max(1, Math.min(12, Number(wordsPerCue) || 2));
  const words = clean.split(/[\s|]+/).filter(Boolean);
  let cursor = 0;
  for (let i = 0; i < words.length; i += wpn) {
    const phrase = words.slice(i, i + wpn).join(" ");
    cues.push({ start: Number(cursor.toFixed(3)), end: Number((cursor + dur).toFixed(3)), text: phrase });
    cursor += dur;
  }
  return cues;
}

function listMogrtPacks() {
  if (!fs.existsSync(MOGRT_DIR)) return [];
  const out = [];
  for (const ent of fs.readdirSync(MOGRT_DIR, { withFileTypes: true })) {
    if (!ent.isFile() || !ent.name.endsWith(".json")) continue;
    try {
      const obj = JSON.parse(fs.readFileSync(path.join(MOGRT_DIR, ent.name), "utf8"));
      if (obj && obj.id && obj.presetId) out.push(obj);
    } catch {}
  }
  return out.sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
}

async function searchOpenSourceMedia(query, kind = "all") {
  const q = (query || "neon aesthetic night").trim();
  const out = [];
  const tasks = [];

  if (kind === "all" || kind === "image") {
    tasks.push((async () => {
      try {
        const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&license=cc0,pdm&page_size=18`;
        const r = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
        if (!r.ok) return;
        const d = await r.json();
        for (const it of d.results || []) {
          if (!it.thumbnail && !it.url) continue;
          out.push({
            id: `ov_${it.id}`,
            title: it.title || q,
            type: "image",
            license: String(it.license || "cc0").toUpperCase(),
            source: "Openverse CC0",
            thumbUrl: it.thumbnail || it.url,
            downloadUrl: it.thumbnail || it.url,
            width: it.width || 0,
            height: it.height || 0,
            sourceUrl: it.foreign_landing_url || it.url
          });
        }
      } catch {}
    })());
  }

  if (kind === "all" || kind === "video") {
    tasks.push((async () => {
      try {
        const wmUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q + " filetype:video")}&gsrnamespace=6&gsrlimit=8&prop=imageinfo&iiprop=url|extmetadata|size|mime&format=json`;
        const r = await fetch(wmUrl, { headers: { "User-Agent": USER_AGENT } });
        if (!r.ok) return;
        const d = await r.json();
        for (const page of Object.values(d?.query?.pages || {})) {
          const info = page?.imageinfo?.[0];
          const lic = String(info?.extmetadata?.LicenseShortName?.value || "");
          if (!info?.url || !/webm|mp4/i.test(info?.mime || "")) continue;
          if (!/CC0|Public domain|PD/i.test(lic)) continue;
          if ((info.size || 0) > 25 * 1024 * 1024) continue;
          out.push({
            id: `wm_${page.pageid}`,
            title: String(page.title || "").replace(/^File:/, ""),
            type: "video",
            license: lic || "CC0 / PD",
            source: "Wikimedia Commons",
            thumbUrl: info.url,
            downloadUrl: info.url,
            width: info.width || 0,
            height: info.height || 0,
            sourceUrl: info.descriptionurl || info.url
          });
        }
      } catch {}
    })());

    tasks.push((async () => {
      try {
        const iaUrl = `https://archive.org/advancedsearch.php?q=mediatype:movies+AND+licenseurl:*publicdomain*+AND+(${encodeURIComponent(q)})&fl[]=identifier,title&rows=6&output=json`;
        const r = await fetch(iaUrl, { headers: { "User-Agent": USER_AGENT } });
        if (!r.ok) return;
        const d = await r.json();
        for (const doc of (d?.response?.docs || []).slice(0, 4)) {
          const meta = await fetch(`https://archive.org/metadata/${doc.identifier}/files`, { headers: { "User-Agent": USER_AGENT } }).then((x) => x.json());
          const mp4 = (meta?.result || []).find((f) => String(f.name).endsWith(".mp4") && Number(f.size) > 40000 && Number(f.size) < 12 * 1024 * 1024);
          if (!mp4) continue;
          const dl = `https://archive.org/download/${doc.identifier}/${encodeURIComponent(mp4.name)}`;
          out.push({
            id: `ia_${doc.identifier}`,
            title: doc.title || doc.identifier,
            type: "video",
            license: "Public Domain",
            source: "Internet Archive",
            thumbUrl: `https://archive.org/services/img/${doc.identifier}`,
            downloadUrl: dl,
            width: 0,
            height: 0,
            sourceUrl: `https://archive.org/details/${doc.identifier}`
          });
        }
      } catch {}
    })());
  }

  await Promise.all(tasks);
  return out;
}

async function importOrDownloadMedia({ localPath, downloadUrl, title, type, importToComp = true, swapSelected = false }) {
  const cleanLocal = localPath ? String(localPath).trim().replace(/^["']+|["']+$/g, "") : "";
  let targetPath = cleanLocal ? path.resolve(cleanLocal) : "";
  if (downloadUrl && !targetPath) {
    const r = await fetch(downloadUrl, { headers: { "User-Agent": USER_AGENT }, redirect: "follow" });
    if (!r.ok) throw new Error(`Download failed (${r.status})`);
    const ct = (r.headers.get("content-type") || "").toLowerCase();
    let ext = ".jpg";
    if (ct.includes("png")) ext = ".png";
    else if (ct.includes("webp")) ext = ".webp";
    else if (ct.includes("webm") || downloadUrl.toLowerCase().includes(".webm")) ext = ".webm";
    else if (ct.includes("mp4") || downloadUrl.toLowerCase().includes(".mp4")) ext = ".mp4";
    else if (type === "video") ext = ".mp4";

    const slug = String(title || "media").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 36) || "media";
    const fileName = `${Date.now().toString(36)}_${slug}${ext}`;
    targetPath = path.join(SAVED_DIR, fileName);
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 1024) throw new Error("Downloaded file is invalid or empty.");
    fs.writeFileSync(targetPath, buf);
  }

  if (!targetPath || !isAllowedMediaFile(targetPath)) {
    throw new Error("Media file not found or outside allowed media directories.");
  }

  const normalized = targetPath.replace(/\\/g, "/");
  if (!importToComp && !swapSelected) {
    return { ok: true, localPath: normalized, previewUrl: `/api/media/file?path=${encodeURIComponent(targetPath)}` };
  }

  if (swapSelected) {
    const swapJsx = buildItemJsx("mot_swap_card_media", false, {
      mediaPath: normalized,
      keepAspectCrop: true,
      removeOldCard: true
    });
    const res = await execControl("engine.execute", { command: "script.run", params: { code: swapJsx, name: "Swap Selected Card Media" } });
    if (res && (res.error || res.ok === false)) {
      throw new Error(res.error?.message || res.error || "Swap failed.");
    }
    return {
      ok: true,
      localPath: normalized,
      previewUrl: `/api/media/file?path=${encodeURIComponent(targetPath)}`,
      message: res?.result || "Swapped selected card media."
    };
  }

  const jsx = `
${loadStudioCore()}
var c = activeComp();
app.beginUndoGroup("Import Studio Media");
try {
  var l = importMediaToComp(c, ${JSON.stringify(normalized)}, false);
  if (!l) throw new Error("EffectCraft could not import media file.");
  fitCover(c, l, 0);
  app.run("layer.select", { layers: [l.id] });
  "Imported & fitted " + l.name;
} finally {
  app.endUndoGroup();
}
`;
  const res = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Import Media" } });
  if (res && (res.error || res.ok === false)) {
    throw new Error(res.error?.message || res.error || "Import failed.");
  }
  return {
    ok: true,
    localPath: normalized,
    previewUrl: `/api/media/file?path=${encodeURIComponent(targetPath)}`,
    message: res?.result || "Imported into active comp."
  };
}

export function createServer() {
  return http.createServer(async (req, res) => {
    try {
      const fullUrl = new URL(req.url || "/", `http://127.0.0.1:${HTTP_PORT}`);
      const urlPath = fullUrl.pathname;

      if (req.method === "GET" && urlPath === "/api/host/capabilities") {
        const force = fullUrl.searchParams.get("refresh") === "1";
        const caps = await probeHostCapabilities({ force });
        return sendJson(res, 200, { ok: true, ...caps });
      }

      if (req.method === "GET" && urlPath === "/api/modules") {
        const force = fullUrl.searchParams.get("refresh") === "1";
        const caps = await probeHostCapabilities({ force });
        return sendJson(res, 200, getModuleDescriptor(caps));
      }

      if (req.method === "POST" && urlPath === "/api/modules/toggle") {
        const { id, enabled } = await readJsonBody(req);
        const caps = getCachedCapabilities();
        const out = toggleModuleFlag(String(id || ""), enabled, caps);
        return sendJson(res, out.status, out.body);
      }

      if (req.method === "POST" && urlPath === "/api/modules/settings") {
        const { controlPort } = await readJsonBody(req);
        invalidateHostCapabilities();
        const out = updateControlPortSetting(controlPort, await probeHostCapabilities({ force: true }));
        return sendJson(res, out.status, out.body);
      }

      if (req.method === "GET" && urlPath === "/api/status") {
        const lastStatusCache = getLastStatusCache();
        const cPort = resolveControlPort();
        // Never compete with foreground edits or spam EffectCraft faster than 3.5s
        if (lastStatusCache.payload && lastStatusCache.payload.port === cPort && (getControlActiveCount() > 0 || Date.now() - lastStatusCache.ts < 3500)) {
          return sendJson(res, 200, { ...lastStatusCache.payload, cached: true });
        }
        try {
          const info = await execControl("ui.inspect", {}, 4500);
          let compMeta = null;
          if (info && (info.activeComp || info.active_comp)) {
            const compDetail = await execControl("engine.execute", {
              command: "script.run",
              params: {
                code: "var c = app.project ? app.project.activeItem : null; (c instanceof CompItem) ? (function(){ var hasSafe=false; for(var li=1;li<=c.numLayers;li++){ if(String(c.layer(li).name).indexOf('[SAFE_ZONE_GUIDE]')===0){hasSafe=true;break;} } return JSON.stringify({name:c.name,width:c.width,height:c.height,duration:c.duration,layers:c.numLayers,selected:c.selectedLayers.length,draftActive:!!c.layer('[STUDIO_DRAFT_STATE]'),hasSafeZone:hasSafe}); })() : 'null';",
                name: "CompStatus"
              }
            }, 4500);
            try {
              if (compDetail?.result && compDetail.result !== "null") compMeta = JSON.parse(compDetail.result);
            } catch {}
          }
          const caps = await probeHostCapabilities();
          const payload = {
            connected: true,
            port: cPort,
            capabilities: caps,
            activeComp: info.activeComp ?? info.active_comp ?? null,
            compMeta,
            selection: info.selection || info.selectedLayers || []
          };
          setLastStatusCache(payload);
          return sendJson(res, 200, payload);
        } catch (err) {
          const caps = getCachedCapabilities();
          const payload = {
            connected: false,
            port: cPort,
            capabilities: caps,
            reason: err.message
          };
          setLastStatusCache(payload);
          return sendJson(res, 200, payload);
        }
      }

      if (req.method === "GET" && urlPath === "/catalog.json") {
        const caps = getCachedCapabilities();
        return sendJson(res, 200, getMergedCatalog(caps));
      }

      if (req.method === "GET" && urlPath === "/api/luts/list") {
        const mp = path.join(ROOT, "assets", "luts", "manifest.json");
        const items = fs.existsSync(mp) ? JSON.parse(fs.readFileSync(mp, "utf8")) : [];
        return sendJson(res, 200, { ok: true, lutsDir: path.join(ROOT, "assets", "luts").replace(/\\/g, "/"), items });
      }

      if (req.method === "GET" && urlPath === "/api/shaders/list") {
        const caps = getCachedCapabilities();
        const readWasmManifests = (dirPath, abiVer) => {
          if (!fs.existsSync(dirPath)) return [];
          const files = fs.readdirSync(dirPath).filter((f) => f.endsWith(".wasm")).sort();
          const out = [];
          for (const f of files) {
            try {
              const bytes = fs.readFileSync(path.join(dirPath, f));
              const mod = new WebAssembly.Module(bytes);
              if (WebAssembly.Module.imports(mod).length !== 0) continue;
              const inst = new WebAssembly.Instance(mod, {});
              const ptr = inst.exports.ec_manifest_ptr();
              const len = inst.exports.ec_manifest_len();
              const raw = JSON.parse(Buffer.from(inst.exports.memory.buffer, ptr, len).toString("utf8"));
              out.push({
                id: raw.id || f.replace(".wasm", ""),
                name: raw.name || raw.id || f,
                category: raw.category || "Effect",
                abi: abiVer,
                params: Array.isArray(raw.params) ? raw.params : []
              });
            } catch {}
          }
          return out;
        };
        const shaders = [
          ...readWasmManifests(path.join(ROOT, "dist", "Plug-ins"), 1),
          ...(caps?.supportsAbi2 ? readWasmManifests(path.join(ROOT, "dist", "Plug-ins-ABI2"), 2) : [])
        ];
        return sendJson(res, 200, { ok: true, shaders });
      }

      if (req.method === "GET" && urlPath === "/api/catalog") {
        const caps = getCachedCapabilities();
        return sendJson(res, 200, { items: getMergedCatalog(caps) });
      }

      if (req.method === "GET" && urlPath === "/api/media/local") {
        return sendJson(res, 200, listLocalMedia());
      }

      if (req.method === "GET" && urlPath === "/api/media/search") {
        const q = fullUrl.searchParams.get("q") || "neon aesthetic";
        const kind = fullUrl.searchParams.get("kind") || "all";
        const results = await searchOpenSourceMedia(q, kind);
        return sendJson(res, 200, { ok: true, query: q, results });
      }

      if (req.method === "GET" && urlPath === "/api/media/file") {
        const target = fullUrl.searchParams.get("path") || "";
        if (!target || !isAllowedMediaFile(target)) {
          res.writeHead(403);
          return res.end("Forbidden or not found");
        }
        const resolved = path.resolve(target);
        const ext = path.extname(resolved).toLowerCase();
        res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
        return fs.createReadStream(resolved).pipe(res);
      }

      if (req.method === "POST" && (urlPath === "/api/media/folder" || urlPath === "/api/media/local-folder")) {
        const { folderPath } = await readJsonBody(req);
        const clean = String(folderPath || "").trim().replace(/^"|"$/g, "");
        if (!clean || !fs.existsSync(clean) || !fs.statSync(clean).isDirectory()) {
          return sendJson(res, 400, { ok: false, error: "Folder path does not exist on disk." });
        }
        const existing = readUserFolders();
        const abs = path.resolve(clean);
        if (!existing.some((f) => path.resolve(f).toLowerCase() === abs.toLowerCase())) {
          existing.push(abs);
          fs.writeFileSync(FOLDERS_CONFIG, JSON.stringify(existing, null, 2));
        }
        return sendJson(res, 200, { ok: true, ...listLocalMedia() });
      }

      if (req.method === "POST" && urlPath === "/api/media/folder/remove") {
        const { folderPath } = await readJsonBody(req);
        const clean = String(folderPath || "").trim().replace(/^"|"$/g, "");
        const abs = clean ? path.resolve(clean).toLowerCase() : "";
        const next = readUserFolders().filter((f) => path.resolve(f).toLowerCase() !== abs);
        fs.writeFileSync(FOLDERS_CONFIG, JSON.stringify(next, null, 2));
        return sendJson(res, 200, { ok: true, ...listLocalMedia() });
      }

      if (req.method === "POST" && urlPath === "/api/media/import") {
        const body = await readJsonBody(req);
        const out = await importOrDownloadMedia(body);
        return sendJson(res, 200, out);
      }

      if (req.method === "POST" && urlPath === "/api/load-plugins") {
        const [result, listRes] = await sendControlRequests([
          { method: "engine.execute", params: { command: "effect.plugins.load", params: { folder: DIST_PLUGINS } } },
          { method: "engine.execute", params: { command: "effect.plugins.list", params: {} } }
        ]);
        const loadedCount = result?.loaded?.length ?? 0;
        const errors = Array.isArray(result?.errors) ? result.errors : [];
        const alreadyCount = errors.filter((e) => String(e?.error || "").includes("already registered")).length;
        const fatalErrors = errors.filter((e) => !String(e?.error || "").includes("already registered"));
        const totalEcfx = (listRes?.plugins || []).filter((p) => String(p?.id || "").startsWith("ecfx.")).length;
        let message = `Loaded ${loadedCount} WASM plug-in(s) into EffectCraft (${totalEcfx} Studio plug-ins active).`;
        if (loadedCount === 0 && alreadyCount > 0) {
          message = `All ${totalEcfx} Studio WASM plug-ins are already registered in EffectCraft.`;
        } else if (fatalErrors.length > 0) {
          message = fatalErrors.map((e) => e.error).join("; ");
        }
        return sendJson(res, fatalErrors.length > 0 && loadedCount === 0 && alreadyCount === 0 ? 400 : 200, {
          ok: fatalErrors.length === 0 || loadedCount > 0 || alreadyCount > 0,
          loadedCount,
          alreadyCount,
          totalEcfx,
          message,
          result
        });
      }

      if (req.method === "POST" && urlPath === "/api/undo") {
        const result = await execControl("engine.execute", { command: "edit.undo", params: {} });
        return sendJson(res, 200, { ok: true, result });
      }

      if (req.method === "GET" && urlPath === "/api/sfx/list") {
        return sendJson(res, 200, { ok: true, ...listSfxLibrary() });
      }

      if (req.method === "GET" && urlPath === "/api/sfx/search") {
        const q = fullUrl.searchParams.get("q") || "camera shutter";
        const results = await searchOpenSourceAudio(q);
        return sendJson(res, 200, { ok: true, query: q, results });
      }

      if (req.method === "GET" && urlPath === "/api/sfx/file") {
        const target = fullUrl.searchParams.get("path") || "";
        if (!target || !isAllowedAudioFile(target)) {
          res.writeHead(403);
          return res.end("Forbidden or not found");
        }
        const resolved = path.resolve(target);
        const ext = path.extname(resolved).toLowerCase();
        res.writeHead(200, { "Content-Type": MIME[ext] || "audio/wav" });
        return fs.createReadStream(resolved).pipe(res);
      }

      if (req.method === "POST" && urlPath === "/api/sfx/folder") {
        const { folderPath } = await readJsonBody(req);
        const clean = String(folderPath || "").trim().replace(/^["']+|["']+$/g, "");
        if (!clean || !fs.existsSync(clean) || !fs.statSync(clean).isDirectory()) {
          return sendJson(res, 400, { ok: false, error: "SFX folder path does not exist on disk." });
        }
        const existing = readSfxUserFolders();
        const abs = path.resolve(clean);
        if (!existing.some((f) => path.resolve(f).toLowerCase() === abs.toLowerCase())) {
          existing.push(abs);
          fs.writeFileSync(SFX_FOLDERS_CONFIG, JSON.stringify(existing, null, 2));
        }
        return sendJson(res, 200, { ok: true, ...listSfxLibrary() });
      }

      if (req.method === "POST" && urlPath === "/api/sfx/insert") {
        const { localPath, downloadUrl, name, gainDb = -3, offsetSec = 0 } = await readJsonBody(req);
        let chosenPath = localPath ? path.resolve(String(localPath).trim().replace(/^["']+|["']+$/g, "")) : "";
        if (downloadUrl && !chosenPath) {
          const r = await fetch(downloadUrl, { headers: { "User-Agent": USER_AGENT }, redirect: "follow" });
          if (!r.ok) return sendJson(res, 400, { ok: false, error: `Audio download failed (${r.status}).` });
          const lower = downloadUrl.toLowerCase();
          let ext = ".wav";
          if (lower.includes(".mp3")) ext = ".mp3";
          else if (lower.includes(".ogg")) ext = ".ogg";
          const slug = String(name || "sfx").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 32) || "sfx";
          chosenPath = path.join(SFX_SAVED_DIR, `${Date.now().toString(36)}_${slug}${ext}`);
          const buf = Buffer.from(await r.arrayBuffer());
          if (buf.length < 512) return sendJson(res, 400, { ok: false, error: "Downloaded audio is empty." });
          fs.writeFileSync(chosenPath, buf);
        }
        if (!chosenPath || !isAllowedAudioFile(chosenPath)) {
          return sendJson(res, 400, { ok: false, error: "Invalid or unauthorized SFX file path." });
        }
        const norm = path.resolve(chosenPath).replace(/\\/g, "/");
        const jsx = `
${loadStudioCore()}
var c = activeComp();
app.beginUndoGroup("Insert SoundKit SFX");
try {
  var l = importSfxToComp(c, ${JSON.stringify(norm)}, Math.max(0, c.time + (${Number(offsetSec) || 0})), ${Number(gainDb) || 0});
  l.name = ${JSON.stringify("SoundKit: " + (name || path.basename(norm)))};
  "Inserted " + l.name + " at " + l.startTime.toFixed(2) + "s";
} finally {
  app.endUndoGroup();
}
`;
        const result = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Insert SFX" } });
        if (result && (result.error || result.ok === false)) {
          return sendJson(res, 400, { ok: false, error: result.error?.message || result.error || "Could not insert SFX." });
        }
        return sendJson(res, 200, { ok: true, message: result?.result || "Inserted SoundKit SFX." });
      }

      if (req.method === "POST" && urlPath === "/api/captions/build") {
        const body = await readJsonBody(req);
        const splitMode = ["auto", "line", "words"].includes(body.splitMode) ? body.splitMode : "auto";
        const preserveAbsolute = Boolean(body.preserveAbsolute);
        let cues = [];
        if (Array.isArray(body.cues) && body.cues.length > 0) {
          cues = body.cues
            .map((c) => {
              const txt = String(c?.text || "").trim();
              const st = Math.max(0, Number(c?.start) || 0);
              const en = Math.max(st + 0.12, Number(c?.end) || (st + 1.5));
              return txt ? { start: Number(st.toFixed(3)), end: Number(en.toFixed(3)), text: txt } : null;
            })
            .filter(Boolean);
        } else {
          cues = parseCaptionsInput(body.text, body.wordsPerCue, body.secPerCue, splitMode, preserveAbsolute);
        }
        const offsetSec = Number.isFinite(Number(body.offsetSec)) ? Math.max(-30, Math.min(30, Number(body.offsetSec))) : 0;
        if (offsetSec !== 0) {
          cues = cues.map((c) => ({
            start: Math.max(0, Number((c.start + offsetSec).toFixed(3))),
            end: Math.max(0.15, Number((c.end + offsetSec).toFixed(3))),
            text: c.text
          }));
        }
        if (cues.length === 0) {
          return sendJson(res, 400, { ok: false, error: "Enter lyrics/transcript text or valid .srt/.lrc cues first." });
        }
        const stylePreset = String(body.stylePreset || "Karaoke Lyrics");
        const animStyle = String(body.animStyle || "Smooth Fade");
        const textColor = /^#[0-9a-fA-F]{6}$/.test(body.textColor || "") ? body.textColor : "#FFFFFF";
        const accentColor = /^#[0-9a-fA-F]{6}$/.test(body.accentColor || "") ? body.accentColor : "#FACC15";
        const strokeColor = /^#[0-9a-fA-F]{6}$/.test(body.strokeColor || "") ? body.strokeColor : "#09090B";
        const bgColor = /^#[0-9a-fA-F]{6}$/.test(body.bgColor || "") ? body.bgColor : "#09090B";
        const fontScale = Math.max(40, Math.min(220, Number(body.fontScale) || 100)) / 100.0;
        const posX = Math.max(10, Math.min(90, Number(body.posX) || 50)) / 100.0;
        const posY = Math.max(10, Math.min(92, Number(body.posY) || 74)) / 100.0;
        const strokeWidthIn = Number.isFinite(Number(body.strokeWidth)) ? Math.max(0, Math.min(24, Number(body.strokeWidth))) : -1;
        const bgOpacity = Math.max(0, Math.min(100, Number(body.bgOpacity) || 0));
        const fadeMs = Math.max(0, Math.min(700, Number(body.fadeMs) || 180));
        const dropShadow = body.dropShadow !== false;
        const insertAtZero = body.insertAt === "start";
        const fontFamily = String(body.fontFamily || "").trim();
        const uppercase = Boolean(body.uppercase);

        const jsx = `
${loadStudioCore()}
var c = activeComp();
var t0 = ${insertAtZero ? "0" : "c.time"};
var u = unitSize(c);
var fs = Math.max(14, Math.round(u * 0.072 * ${fontScale}));
var px = Math.round(c.width * ${posX});
var py = Math.round(c.height * ${posY});
var cues = ${JSON.stringify(cues)};
var styleName = ${JSON.stringify(stylePreset)};
var animName = ${JSON.stringify(animStyle)};
var fadeSec = ${(fadeMs / 1000).toFixed(3)};
var bgOp = ${bgOpacity};
var swOverride = ${strokeWidthIn};
app.beginUndoGroup("CaptionKit Lyrics Build");
try {
  var made = 0;
  for (var i = 0; i < cues.length; i++) {
    var cue = cues[i];
    var txt = ${uppercase ? "String(cue.text).toUpperCase()" : "String(cue.text)"};
    var sT = t0 + cue.start;
    var eT = Math.min(c.duration, Math.max(sT + 0.14, t0 + cue.end));
    if (sT >= c.duration) break;
    var dur = Math.max(0.14, eT - sT);
    var fIn = Math.min(fadeSec, dur * 0.42);
    var fOut = Math.min(fadeSec * 0.85, dur * 0.35);

    if (styleName === "Highlighter Pill" || bgOp > 0) {
      var pillW = Math.round(Math.min(c.width * 0.92, Math.max(u * 0.28, txt.length * fs * 0.56 + fs * 0.85)));
      var pillH = Math.round(fs * 1.42);
      var pillStroke = styleName === "Highlighter Pill" ? ${JSON.stringify(accentColor)} : ${JSON.stringify(strokeColor)};
      var pl = addShapeLayer(c, { kind: "rounded", name: "Lyric Pill " + (i + 1), size: [pillW, pillH], fill: ${JSON.stringify(bgColor)}, stroke: pillStroke, strokeWidth: styleName === "Highlighter Pill" ? 3 : 0, position: [px, py - Math.round(fs * 0.22)] });
      if (pl) {
        pl.inPoint = sT; pl.outPoint = eT;
        var baseOp = styleName === "Highlighter Pill" ? Math.max(72, bgOp || 82) : bgOp;
        try {
          if (fIn > 0.02) {
            pl.transform.opacity.setValueAtTime(sT, 0);
            pl.transform.opacity.setValueAtTime(sT + fIn, baseOp);
            pl.transform.opacity.setValueAtTime(Math.max(sT + fIn, eT - fOut), baseOp);
            pl.transform.opacity.setValueAtTime(eT, 0);
          } else {
            pl.transform.opacity.setValue(baseOp);
          }
        } catch (ignore) {}
      }
    }

    var colUse = ((styleName === "Hormozi Highlight" && i % 2 === 1) || styleName === "Karaoke Lyrics" || styleName === "Highlighter Pill") ? ${JSON.stringify(accentColor)} : ${JSON.stringify(textColor)};
    if (styleName === "Karaoke Lyrics" && i % 2 === 0) colUse = ${JSON.stringify(textColor)};
    var autoSw = styleName === "Minimal Clean" ? 0 : (styleName === "Cinema Subtitle" ? 2 : Math.max(3, Math.round(fs * 0.075)));
    var useSw = swOverride >= 0 ? swOverride : autoSw;
    var tl = addTextLayer(c, {
      text: txt,
      name: "Lyric " + (i + 1) + ": " + txt.slice(0, 18),
      position: [px, py],
      font: ${fontFamily ? JSON.stringify(fontFamily) : "undefined"},
      size: fs,
      fill: colUse,
      stroke: styleName === "Neon Outline" ? ${JSON.stringify(accentColor)} : ${JSON.stringify(strokeColor)},
      applyStroke: useSw > 0,
      strokeWidth: useSw,
      strokeOverFill: false,
      justify: "center"
    });
    if (tl) {
      tl.inPoint = sT;
      tl.outPoint = eT;
      try {
        if (animName === "Pop Bounce" || animName === "Karaoke Pulse") {
          tl.transform.scale.setValueAtTime(sT, [80, 80]);
          tl.transform.scale.setValueAtTime(sT + Math.min(0.12, dur * 0.30), [108, 108]);
          tl.transform.scale.setValueAtTime(sT + Math.min(0.22, dur * 0.50), [100, 100]);
          easeAll(tl.transform.scale, 86, 72);
        } else if (animName === "Soft Zoom") {
          tl.transform.scale.setValueAtTime(sT, [94, 94]);
          tl.transform.scale.setValueAtTime(eT, [104, 104]);
          easeAll(tl.transform.scale, 75, 75);
        } else if (animName === "Slide Up") {
          tl.transform.position.setValueAtTime(sT, [px, py + Math.round(u * 0.045)]);
          tl.transform.position.setValueAtTime(sT + Math.max(0.14, fIn), [px, py]);
          easeAll(tl.transform.position, 88, 56);
        }
        if (animName !== "None" && fIn > 0.02) {
          tl.transform.opacity.setValueAtTime(sT, 0);
          tl.transform.opacity.setValueAtTime(sT + fIn, 100);
          tl.transform.opacity.setValueAtTime(Math.max(sT + fIn, eT - fOut), 100);
          tl.transform.opacity.setValueAtTime(eT, 0);
        }
      } catch (ignore) {}
      if (${dropShadow ? "true" : "false"}) {
        try { app.run("layer.style.add", { style: "dropShadow", layers: [tl.id] }); } catch (ignore) {}
      }
      made++;
    }
  }
  "Created " + made + " synced lyric layers (" + cues[0].start.toFixed(2) + "s to " + cues[cues.length - 1].end.toFixed(2) + "s · " + styleName + ", " + animName + ").";
} finally {
  app.endUndoGroup();
}
`;
        if (body.target === "ae") {
          try {
            const aeOut = await runRawJsxInAfterEffects(jsx, "CaptionKit Lyrics");
            return sendJson(res, 200, {
              ok: true,
              lyricsStudio: true,
              confirmed: Boolean(aeOut.confirmed),
              count: cues.length,
              message: aeOut.confirmed
                ? `${aeOut.message} (After Effects ${aeOut.version})`
                : aeOut.message
            });
          } catch (err) {
            return sendJson(res, 400, { ok: false, error: err?.message || "Failed to send lyrics to After Effects." });
          }
        }
        const result = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "CaptionKit Lyrics Build" } });
        if (result && (result.error || result.ok === false)) {
          return sendJson(res, 400, { ok: false, error: result.error?.message || result.error || "Caption build failed." });
        }
        return sendJson(res, 200, {
          ok: true,
          lyricsStudio: true,
          count: cues.length,
          firstStart: cues[0].start,
          lastEnd: cues[cues.length - 1].end,
          message: result?.result || `Created ${cues.length} synced lyrics.`
        });
      }

      if (req.method === "GET" && urlPath === "/api/mogrtkit/list") {
        return sendJson(res, 200, { ok: true, items: listMogrtPacks() });
      }

      if (req.method === "POST" && urlPath === "/api/mogrtkit/save") {
        const body = await readJsonBody(req);
        const name = String(body.name || "").trim();
        const presetId = String(body.presetId || "").trim();
        if (!name || !presetId) {
          return sendJson(res, 400, { ok: false, error: "Template name and base presetId required." });
        }
        const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "pack";
        const id = `mogrt_${Date.now().toString(36)}_${slug}`;
        const pack = {
          id,
          name,
          presetId,
          presetName: String(body.presetName || presetId),
          category: String(body.category || "Templates"),
          vars: body.vars || {},
          updatedAt: new Date().toISOString()
        };
        fs.writeFileSync(path.join(MOGRT_DIR, `${id}.json`), JSON.stringify(pack, null, 2), "utf8");
        return sendJson(res, 200, { ok: true, pack, items: listMogrtPacks() });
      }

      if (req.method === "POST" && urlPath === "/api/mogrtkit/delete") {
        const { id } = await readJsonBody(req);
        const safe = String(id || "").replace(/[^a-zA-Z0-9_-]/g, "");
        const p = path.join(MOGRT_DIR, `${safe}.json`);
        if (safe && fs.existsSync(p)) fs.unlinkSync(p);
        return sendJson(res, 200, { ok: true, items: listMogrtPacks() });
      }

      if (req.method === "POST" && urlPath === "/api/apply") {
        const { id, vars, autoSfx } = await readJsonBody(req);
        if (!id) return sendJson(res, 400, { ok: false, error: "Missing preset id." });
        const caps = getCachedCapabilities();
        const cat = getMergedCatalog(caps);
        const match = cat.find((x) => x.id === id);
        const itemCat = match ? match.category : "";
        const modApply = await getModulePresetApplyCode(id, caps, vars || {});
        const matchedFile = autoSfx && autoSfx.enabled ? resolveAutoSfxServer(id, itemCat, autoSfx.file) : "";
        const result = await execControl("engine.execute", {
          command: "script.run",
          params: {
            code: buildItemJsx(
              id,
              false,
              vars || {},
              autoSfx && autoSfx.enabled ? { enabled: true, gainDb: autoSfx.gainDb, file: matchedFile, category: itemCat } : null,
              modApply ? modApply.code : ""
            ),
            name: `Apply ${id}`
          }
        });
        if (result && (result.error || result.ok === false)) {
          return sendJson(res, 400, { ok: false, error: result.error?.message || result.error || "Script error." });
        }
        return sendJson(res, 200, { ok: true, message: result?.result || "Applied.", sfxDropped: matchedFile || "" });
      }

      if (req.method === "GET" && urlPath === "/api/ae/status") {
        const found = findAfterEffectsExe();
        return sendJson(res, 200, {
          ok: true,
          installed: Boolean(found),
          version: found ? found.version : "",
          exePath: found ? found.exePath : ""
        });
      }

      if (req.method === "POST" && urlPath === "/api/ae/apply") {
        const { id, vars } = await readJsonBody(req);
        if (!id) return sendJson(res, 400, { ok: false, error: "Missing preset id." });
        try {
          const out = await runPresetInAfterEffects(String(id), vars || {});
          return sendJson(res, 200, out);
        } catch (err) {
          return sendJson(res, 400, { ok: false, error: err?.message || "Failed to send preset to After Effects." });
        }
      }

      // === Phase 2: Timing, Beat Sync, Motion Feel & Retime ===
      if (req.method === "POST" && urlPath === "/api/rhythm/upload-track") {
        const body = await readJsonBody(req, 35 * 1024 * 1024);
        const fileName = String(body.fileName || "track.wav").replace(/[^a-zA-Z0-9._-]/g, "_");
        const ext = path.extname(fileName).toLowerCase();
        if (!AUDIO_EXTS.has(ext)) {
          return sendJson(res, 400, { ok: false, error: "Unsupported audio file extension." });
        }
        const rawB64 = String(body.base64 || "").replace(/^data:[^;]+;base64,/, "");
        if (!rawB64) return sendJson(res, 400, { ok: false, error: "Empty audio data." });
        const outPath = path.join(SFX_SAVED_DIR, `${Date.now().toString(36)}_${fileName}`);
        fs.writeFileSync(outPath, Buffer.from(rawB64, "base64"));
        return sendJson(res, 200, { ok: true, localPath: outPath.replace(/\\/g, "/") });
      }

      if (req.method === "POST" && urlPath === "/api/rhythm/apply-markers") {
        const body = await readJsonBody(req);
        const beats = Array.isArray(body.beats) ? body.beats.map(Number).filter((x) => Number.isFinite(x) && x >= 0) : [];
        if (beats.length === 0) return sendJson(res, 400, { ok: false, error: "No beat timestamps provided." });
        const clearExisting = Boolean(body.clearExisting);
        let safeAudioPath = "";
        if (body.audioPath) {
          const cleanA = String(body.audioPath).trim().replace(/^["']+|["']+$/g, "");
          if (cleanA && isAllowedAudioFile(cleanA)) {
            safeAudioPath = path.resolve(cleanA).replace(/\\/g, "/");
          }
        }
        const jsx = buildToolJsx(
          "Studio: Push Beat Markers",
          `STUDIO_TOOLS.applyMarkers(${JSON.stringify(beats)}, ${clearExisting ? "true" : "false"}, ${JSON.stringify(safeAudioPath)}, ${Number(body.gainDb ?? -2)});`
        );
        const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Apply Beat Markers" } });
        if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Marker push failed." });
        invalidateStatusCache();
        return sendJson(res, 200, { ok: true, message: r?.result || `Pushed ${beats.length} beat markers.` });
      }

      if (req.method === "POST" && urlPath === "/api/rhythm/snap-beats") {
        const { mode = "align" } = await readJsonBody(req);
        const jsx = buildToolJsx("Studio: Snap Cuts to Beats", `STUDIO_TOOLS.snapToBeats(${JSON.stringify(String(mode))});`);
        const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Snap Cuts to Beats" } });
        if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Snap failed." });
        return sendJson(res, 200, { ok: true, message: r?.result || "Snapped layers to beat markers." });
      }

      if (req.method === "POST" && urlPath === "/api/rhythm/apply-feel") {
        const { feel = "apple_smooth" } = await readJsonBody(req);
        const jsx = buildToolJsx(`Studio: Motion Feel (${feel})`, `STUDIO_TOOLS.applyFeel(${JSON.stringify(String(feel))});`);
        const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Apply Motion Feel" } });
        if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Apply feel failed." });
        return sendJson(res, 200, { ok: true, message: r?.result || `Applied motion feel: ${feel}` });
      }

      if (req.method === "POST" && urlPath === "/api/rhythm/apply-bezier") {
        const body = await readJsonBody(req);
        const x1 = Number(body.x1);
        const y1 = Number(body.y1);
        const x2 = Number(body.x2);
        const y2 = Number(body.y2);
        const label = body.label ? String(body.label) : "";
        if (!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(x2) || !Number.isFinite(y2)) {
          return sendJson(res, 400, { ok: false, error: "Invalid cubic-bezier control coordinates." });
        }
        const jsx = buildToolJsx(
          `Studio: Bezier (${label || "Custom"})`,
          `STUDIO_TOOLS.applyBezier(${x1}, ${y1}, ${x2}, ${y2}, ${JSON.stringify(label)});`
        );
        const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Apply Bezier Curve" } });
        if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Apply bezier failed." });
        return sendJson(res, 200, { ok: true, message: r?.result || "Applied Bezier curve to keyframes." });
      }

      if (req.method === "POST" && urlPath === "/api/rhythm/retime") {
        const { durationSec = 3.0 } = await readJsonBody(req);
        const jsx = buildToolJsx("Studio: Retime Template", `STUDIO_TOOLS.retimeTemplate(${Number(durationSec) || 3.0});`);
        const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Retime Template" } });
        if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Retime failed." });
        return sendJson(res, 200, { ok: true, message: r?.result || "Retimed selected layers." });
      }

      // === Phase 3: Guardrails, Performance, Aspect & Health Check ===
      if (req.method === "POST" && urlPath === "/api/tools/draft-mode") {
        const body = await readJsonBody(req);
        const arg = body.enabled === undefined ? "undefined" : (body.enabled ? "true" : "false");
        const jsx = buildToolJsx("Studio: Toggle Draft Mode", `JSON.stringify(STUDIO_TOOLS.toggleDraftMode(${arg}));`);
        const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Toggle Draft Mode" } });
        if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Draft mode toggle failed." });
        invalidateStatusCache();
        let parsed = {};
        try { parsed = JSON.parse(r?.result || "{}"); } catch {}
        return sendJson(res, 200, { ok: true, ...parsed });
      }

      if (req.method === "POST" && urlPath === "/api/tools/import-svg") {
        const body = await readJsonBody(req);
        const svgText = String(body.svgText || "");
        const name = String(body.name || "Brand Logo").trim() || "Brand Logo";
        const targetSizePx = Number(body.targetSizePx) || 520;
        const overrideColor = body.overrideColor ? String(body.overrideColor).trim() : "";
        let parsedSvg;
        try {
          parsedSvg = parseSvgToShapes(svgText, { targetSizePx });
        } catch (err) {
          return sendJson(res, 400, { ok: false, error: err.message });
        }
        const spec = {
          name,
          overrideColor,
          shapes: parsedSvg.shapes
        };
        const jsx = buildToolJsx(`Studio: Import SVG (${name})`, `STUDIO_TOOLS.importSvgShapes(${JSON.stringify(spec)});`);
        const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Import SVG Brand Logo" } });
        if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "SVG import failed." });
        invalidateStatusCache();
        return sendJson(res, 200, {
          ok: true,
          shapeCount: parsedSvg.shapes.length,
          message: r?.result || `Imported ${parsedSvg.shapes.length} vector layer(s).`
        });
      }

      if (req.method === "POST" && urlPath === "/api/tools/apply-shader") {
        const body = await readJsonBody(req);
        const shaderId = String(body.shaderId || "").trim();
        if (!shaderId) return sendJson(res, 400, { ok: false, error: "shaderId is required." });
        const jsx = buildToolJsx(
          `Studio: Shader (${shaderId})`,
          `var c = activeComp(); var l = selectedOrFirstLayer(c)[0]; ensureWasmPlugin(${JSON.stringify(shaderId)}); var fx = safeAddEffect(l, ${JSON.stringify(shaderId)}, {}); "Applied " + ${JSON.stringify(shaderId)} + " to '" + l.name + "'.";`
        );
        const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Apply WASM Shader" } });
        if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Shader apply failed." });
        invalidateStatusCache();
        return sendJson(res, 200, { ok: true, message: r?.result || `Applied ${shaderId}.` });
      }

      if (req.method === "POST" && urlPath === "/api/tools/tidy") {
        const body = await readJsonBody(req);
        const trim = body.trimDeadTails !== false;
        const jsx = buildToolJsx("Studio: Tidy Timeline", `STUDIO_TOOLS.tidyTimeline(${trim ? "true" : "false"});`);
        const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Tidy Timeline" } });
        if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Tidy timeline failed." });
        invalidateStatusCache();
        return sendJson(res, 200, { ok: true, message: r?.result || "Tidied timeline." });
      }

      if (req.method === "POST" && urlPath === "/api/tools/safe-zones") {
        const { platform = "Reels / Shorts (9:16)" } = await readJsonBody(req);
        const jsx = buildToolJsx("Studio: Safe-Zone Overlay", `JSON.stringify(STUDIO_TOOLS.toggleSafeZones(${JSON.stringify(String(platform))}));`);
        const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Safe Zones" } });
        if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Safe zone toggle failed." });
        invalidateStatusCache();
        let parsed = {};
        try { parsed = JSON.parse(r?.result || "{}"); } catch {}
        return sendJson(res, 200, { ok: true, ...parsed });
      }

      if (req.method === "POST" && urlPath === "/api/tools/import-svg") {
        const body = await readJsonBody(req);
        const svgText = String(body.svgText || "");
        const name = String(body.name || "Brand Logo").trim() || "Brand Logo";
        const targetSizePx = Number(body.targetSizePx) || 520;
        const overrideColor = body.overrideColor ? String(body.overrideColor).trim() : "";
        let parsedSvg;
        try {
          parsedSvg = parseSvgToShapes(svgText, { targetSizePx });
        } catch (err) {
          return sendJson(res, 400, { ok: false, error: err.message });
        }
        const spec = {
          name,
          overrideColor,
          shapes: parsedSvg.shapes
        };
        const jsx = buildToolJsx(`Studio: Import SVG (${name})`, `STUDIO_TOOLS.importSvgShapes(${JSON.stringify(spec)});`);
        const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Import SVG Brand Logo" } });
        if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "SVG import failed." });
        invalidateStatusCache();
        return sendJson(res, 200, {
          ok: true,
          shapeCount: parsedSvg.shapes.length,
          message: r?.result || `Imported ${parsedSvg.shapes.length} vector layer(s).`
        });
      }

      if (req.method === "POST" && urlPath === "/api/tools/apply-shader") {
        const body = await readJsonBody(req);
        const shaderId = String(body.shaderId || "").trim();
        if (!shaderId) return sendJson(res, 400, { ok: false, error: "shaderId is required." });
        const jsx = buildToolJsx(
          `Studio: Shader (${shaderId})`,
          `var c = activeComp(); var l = selectedOrFirstLayer(c)[0]; ensureWasmPlugin(${JSON.stringify(shaderId)}); var fx = safeAddEffect(l, ${JSON.stringify(shaderId)}, {}); "Applied " + ${JSON.stringify(shaderId)} + " to '" + l.name + "'.";`
        );
        const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Apply WASM Shader" } });
        if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Shader apply failed." });
        invalidateStatusCache();
        return sendJson(res, 200, { ok: true, message: r?.result || `Applied ${shaderId}.` });
      }

      if (req.method === "POST" && urlPath === "/api/tools/aspect") {
        const { aspect = "9:16" } = await readJsonBody(req);
        const jsx = buildToolJsx(`Studio: Convert Aspect (${aspect})`, `STUDIO_TOOLS.convertAspect(${JSON.stringify(String(aspect))});`);
        const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Convert Aspect" } });
        if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Aspect convert failed." });
        invalidateStatusCache();
        return sendJson(res, 200, { ok: true, message: r?.result || `Converted aspect to ${aspect}.` });
      }

      if (req.method === "GET" && urlPath === "/api/tools/health-check") {
        const jsx = `var __STUDIO_VARS = {}; ${loadStudioCore()} JSON.stringify(STUDIO_TOOLS.healthCheck());`;
        const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Health Check" } });
        if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Health check failed." });
        try {
          const parsed = JSON.parse(r?.result || "{}");
          return sendJson(res, 200, parsed);
        } catch {
          return sendJson(res, 500, { ok: false, error: "Invalid health-check payload." });
        }
      }

      if (req.method === "POST" && urlPath === "/api/tools/health-fix") {
        const { issueIds = [] } = await readJsonBody(req);
        const jsx = buildToolJsx("Studio: Fix Comp Health", `JSON.stringify(STUDIO_TOOLS.fixHealth(${JSON.stringify(Array.isArray(issueIds) ? issueIds : [])}));`);
        const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Fix Comp Health" } });
        if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Health fix failed." });
        invalidateStatusCache();
        let parsed = {};
        try { parsed = JSON.parse(r?.result || "{}"); } catch {}
        return sendJson(res, 200, { ok: true, ...parsed });
      }

      if (req.method === "POST" && urlPath === "/api/tools/import-svg") {
        const body = await readJsonBody(req);
        const svgText = String(body.svgText || "");
        const name = String(body.name || "Brand Logo").trim() || "Brand Logo";
        const targetSizePx = Number(body.targetSizePx) || 520;
        const overrideColor = body.overrideColor ? String(body.overrideColor).trim() : "";
        let parsedSvg;
        try {
          parsedSvg = parseSvgToShapes(svgText, { targetSizePx });
        } catch (err) {
          return sendJson(res, 400, { ok: false, error: err.message });
        }
        const spec = {
          name,
          overrideColor,
          shapes: parsedSvg.shapes
        };
        const jsx = buildToolJsx(`Studio: Import SVG (${name})`, `STUDIO_TOOLS.importSvgShapes(${JSON.stringify(spec)});`);
        const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Import SVG Brand Logo" } });
        if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "SVG import failed." });
        invalidateStatusCache();
        return sendJson(res, 200, {
          ok: true,
          shapeCount: parsedSvg.shapes.length,
          message: r?.result || `Imported ${parsedSvg.shapes.length} vector layer(s).`
        });
      }

      if (req.method === "POST" && urlPath === "/api/tools/apply-shader") {
        const body = await readJsonBody(req);
        const shaderId = String(body.shaderId || "").trim();
        if (!shaderId) return sendJson(res, 400, { ok: false, error: "shaderId is required." });
        const jsx = buildToolJsx(
          `Studio: Shader (${shaderId})`,
          `var c = activeComp(); var l = selectedOrFirstLayer(c)[0]; ensureWasmPlugin(${JSON.stringify(shaderId)}); var fx = safeAddEffect(l, ${JSON.stringify(shaderId)}, {}); "Applied " + ${JSON.stringify(shaderId)} + " to '" + l.name + "'.";`
        );
        const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Apply WASM Shader" } });
        if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Shader apply failed." });
        invalidateStatusCache();
        return sendJson(res, 200, { ok: true, message: r?.result || `Applied ${shaderId}.` });
      }

      if (req.method === "GET" && urlPath === "/api/tools/list-text-layers") {
        const jsx = `var __STUDIO_VARS = {}; ${loadStudioCore()} JSON.stringify(STUDIO_TOOLS.listTextLayers());`;
        const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "List Text Layers" } });
        if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Could not list text layers." });
        try {
          return sendJson(res, 200, JSON.parse(r?.result || "{}"));
        } catch {
          return sendJson(res, 500, { ok: false, error: "Invalid text layers payload." });
        }
      }

      if (req.method === "POST" && urlPath === "/api/tools/update-text-layers") {
        const body = await readJsonBody(req);
        const updates = Array.isArray(body.updates) ? body.updates : [];
        const jsx = buildToolJsx("Studio: Update Text Layers", `JSON.stringify(STUDIO_TOOLS.updateTextLayers(${JSON.stringify(updates)}));`);
        const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Update Text Layers" } });
        if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Text layer update failed." });
        invalidateStatusCache();
        let parsed = {};
        try { parsed = JSON.parse(r?.result || "{}"); } catch {}
        return sendJson(res, 200, { ok: true, ...parsed });
      }

      if (req.method === "POST" && urlPath === "/api/tools/cleanup-project") {
        const jsx = buildToolJsx("Studio: Cleanup Unused Media", "JSON.stringify(STUDIO_TOOLS.cleanupProject());");
        const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Cleanup Project" } });
        if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Cleanup failed." });
        invalidateStatusCache();
        let parsed = {};
        try { parsed = JSON.parse(r?.result || "{}"); } catch {}
        return sendJson(res, 200, { ok: true, ...parsed });
      }

      if (req.method === "POST" && urlPath === "/api/rhythm/cut-silences") {
        const body = await readJsonBody(req);
        const segments = Array.isArray(body.segments) ? body.segments : [];
        const ripple = body.ripple !== false;
        const jsx = buildToolJsx("Studio: Cut Silence Segments", `JSON.stringify(STUDIO_TOOLS.cutSilenceSegments(${JSON.stringify(segments)}, ${ripple ? "true" : "false"}));`);
        const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Cut Silence Segments" } });
        if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Silence cut failed." });
        invalidateStatusCache();
        let parsed = {};
        try { parsed = JSON.parse(r?.result || "{}"); } catch {}
        return sendJson(res, 200, { ok: parsed.ok !== false, ...parsed });
      }

      // === Phase 4: Starter Sandboxes & Export Pipeline ===
      if (req.method === "POST" && urlPath === "/api/sandbox/launch") {
        const { id = "doc_opener" } = await readJsonBody(req);
        const jsx = buildToolJsx(`Studio Sandbox (${id})`, `STUDIO_TOOLS.buildSandbox(${JSON.stringify(String(id))});`);
        const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: `Sandbox ${id}` } }, 35000);
        if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Sandbox launch failed." });
        invalidateStatusCache();
        return sendJson(res, 200, { ok: true, message: r?.result || "Launched Starter Sandbox." });
      }

      if (req.method === "POST" && urlPath === "/api/export/start") {
        const body = await readJsonBody(req);
        const goal = String(body.goal || "reels_shorts");
        const prepareClean = body.prepareClean !== false;
        const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);

        const outJsx = await runQueuedControl(async (stepBatch) => {
          if (prepareClean) {
            const cleanJsx = buildToolJsx("Studio: Prepare For Export", "STUDIO_TOOLS.fixHealth(['draft_active', 'safe_zone_visible']);");
            try { await stepBatch([{ method: "engine.execute", params: { command: "script.run", params: { code: cleanJsx, name: "PrepareExport" } } }]); } catch {}
          }

          if (goal === "web_lottie") {
            const outFile = path.join(EXPORTS_DIR, `effectcraft_lottie_${stamp}.json`).replace(/\\/g, "/");
            const checkRasterJsx = `
var c = app.project ? app.project.activeItem : null;
if (!(c instanceof CompItem)) throw new Error("Open or select a composition first.");
var rasterFx = [];
for (var i = 1; i <= c.numLayers; i++) {
  var l = c.layer(i);
  if (l.effect) {
    for (var k = 1; k <= l.effect.numProperties; k++) {
      var mn = String(l.effect.property(k).matchName || "");
      if (mn.indexOf("ecfx.") === 0) rasterFx.push(l.name + ": " + mn);
    }
  }
}
var exp = app.run("file.exportLottie", { comp: c.id, path: ${JSON.stringify(outFile)}, includeExpressions: false, textAsShapes: true });
JSON.stringify({ ok: true, path: exp.path, bytes: exp.bytes, warnings: exp.warnings || [], rasterFx: rasterFx });`;
            const [resL] = await stepBatch([{
              method: "engine.execute",
              params: { command: "script.run", params: { code: checkRasterJsx, name: "ExportLottie" } }
            }], 30000);
            return { type: "lottie", res: resL, outFile };
          }

          const presetMap = {
            reels_shorts: { ext: "mp4", opts: { format: "h264", resize: true, resizeWidth: 1080, resizeHeight: 1920, bitrate: 16000, audio: "on", guideLayers: "allOff" }, label: "Reels / Shorts (1080x1920 MP4)" },
            youtube_1080: { ext: "mp4", opts: { format: "h264", resize: true, resizeWidth: 1920, resizeHeight: 1080, bitrate: 24000, audio: "on", guideLayers: "allOff" }, label: "YouTube 1080p MP4" },
            youtube_4k: { ext: "mp4", opts: { format: "h264", resize: true, resizeWidth: 3840, resizeHeight: 2160, bitrate: 48000, audio: "on", guideLayers: "allOff" }, label: "YouTube 4K MP4" },
            prores_alpha: { ext: "mov", opts: { format: "prores", proresProfile: "4444", channels: "rgba", color: "straight", audio: "on", guideLayers: "allOff" }, label: "Transparent Overlay (ProRes 4444 Alpha MOV)" },
            web_gif: { ext: "gif", opts: { format: "gif", loop: true, quality: 90, guideLayers: "allOff" }, label: "Web Loop (Animated GIF)" }
          };
          const spec = presetMap[goal] || presetMap.reels_shorts;
          const outFile = path.join(EXPORTS_DIR, `export_${goal}_${stamp}.${spec.ext}`).replace(/\\/g, "/");
          const [addRes] = await stepBatch([{
            method: "engine.execute",
            params: { command: "renderQueue.add", params: { ...spec.opts, output: outFile } }
          }], 25000);
          if (addRes && (addRes.error || addRes.ok === false)) {
            throw new Error(addRes.error?.message || addRes.error || "Failed to add Render Queue item.");
          }
          const [rndRes] = await stepBatch([{
            method: "engine.execute",
            params: { command: "renderQueue.render", params: { wait: false } }
          }], 25000);
          return { type: "rq", spec, addRes, rndRes, outFile };
        });

        invalidateStatusCache();
        if (outJsx.type === "lottie") {
          const r = outJsx.res;
          if (r && (r.error || r.ok === false)) {
            return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Lottie export failed." });
          }
          let parsed = {};
          try { parsed = JSON.parse(r?.result || "{}"); } catch {}
          const hasRaster = parsed.rasterFx && parsed.rasterFx.length > 0;
          return sendJson(res, 200, {
            ok: true,
            mode: "lottie",
            outputPath: parsed.path || outJsx.outFile,
            bytes: parsed.bytes || 0,
            rasterFx: parsed.rasterFx || [],
            message: hasRaster
              ? `Exported Lottie JSON (${parsed.bytes || 0} bytes). Note: ${parsed.rasterFx.length} raster WASM shader(s) cannot vectorize in Lottie—use Animated GIF for full pixel effects.`
              : `Exported clean Lottie JSON (${parsed.bytes || 0} bytes) to ${parsed.path || outJsx.outFile}`
          });
        }

        return sendJson(res, 200, {
          ok: true,
          mode: "renderQueue",
          outputPath: outJsx.outFile,
          exportsDir: EXPORTS_DIR.replace(/\\/g, "/"),
          message: `Queued & rendering ${outJsx.spec.label} -> ${outJsx.outFile}`
        });
      }

      if (req.method === "GET" && urlPath === "/api/export/status") {
        const list = await execControl("engine.execute", { command: "renderQueue.list", params: {} });
        return sendJson(res, 200, { ok: true, exportsDir: EXPORTS_DIR.replace(/\\/g, "/"), ...list });
      }

      if (req.method === "POST" && urlPath === "/api/export/open-folder") {
        try {
          spawn("explorer.exe", [EXPORTS_DIR], { detached: true, stdio: "ignore" }).unref();
          return sendJson(res, 200, { ok: true, exportsDir: EXPORTS_DIR.replace(/\\/g, "/") });
        } catch (e) {
          return sendJson(res, 500, { ok: false, error: e.message });
        }
      }

      if (req.method === "POST" && urlPath === "/api/preview-live") {
        const { id, vars } = await readJsonBody(req);
        if (!id) return sendJson(res, 400, { ok: false, error: "Missing preset id." });
        const caps = getCachedCapabilities();
        const modApply = await getModulePresetApplyCode(id, caps, vars || {});

        // Serialize the entire before -> apply -> after -> undo transaction inside one lock
        const previewOut = await runQueuedControl(async (stepBatch) => {
          const [before] = await stepBatch([{ method: "render.frame", params: { max_side: 440, base64: true } }]);
          let after = null;
          let applyErr = null;
          try {
            const [scriptRes] = await stepBatch([{
              method: "engine.execute",
              params: {
                command: "script.run",
                params: {
                  code: buildItemJsx(id, true, vars || {}, null, modApply ? modApply.code : ""),
                  name: `Preview ${id}`
                }
              }
            }], 30000);
            if (scriptRes && (scriptRes.error || scriptRes.ok === false)) {
              applyErr = scriptRes.error?.message || scriptRes.error || "Could not apply preset.";
            } else {
              const [afterRes] = await stepBatch([{ method: "render.frame", params: { max_side: 440, base64: true } }]);
              after = afterRes;
            }
          } finally {
            if (!applyErr) {
              try {
                await stepBatch([{ method: "engine.execute", params: { command: "edit.undo", params: {} } }]);
              } catch {}
            }
          }
          return { before, after, applyErr };
        });

        if (previewOut.applyErr) {
          return sendJson(res, 400, { ok: false, error: previewOut.applyErr });
        }
        return sendJson(res, 200, {
          ok: true,
          beforePng: previewOut.before?.png || "",
          afterPng: previewOut.after?.png || ""
        });
      }

      // === 3D Camera, Multi-View, 3D Tracking & Visual Roto/Masking Assistant APIs ===
      if (req.method === "POST" && urlPath === "/api/camera/view") {
        const { mode } = await readJsonBody(req);
        if (mode === "layout1") {
          await execControl("engine.execute", { command: "view.layout", params: { views: 1 } });
          return sendJson(res, 200, { ok: true, message: "Switched EffectCraft to 1-View Active Camera." });
        }
        if (mode === "layout2") {
          await execControl("engine.execute", { command: "view.layout", params: { views: 2 } });
          try {
            await sendControlRequests([
              { method: "engine.execute", params: { command: "view.setPaneView", params: { pane: 0, view: "activeCamera" } } },
              { method: "engine.execute", params: { command: "view.setPaneView", params: { pane: 1, view: "top" } } }
            ]);
          } catch {}
          return sendJson(res, 200, { ok: true, message: "Switched to 2-View (Active Camera + Top View)." });
        }
        if (mode === "layout4") {
          await execControl("engine.execute", { command: "view.layout", params: { views: 4 } });
          try {
            await sendControlRequests([
              { method: "engine.execute", params: { command: "view.setPaneView", params: { pane: 0, view: "activeCamera" } } },
              { method: "engine.execute", params: { command: "view.setPaneView", params: { pane: 1, view: "top" } } },
              { method: "engine.execute", params: { command: "view.setPaneView", params: { pane: 2, view: "front" } } },
              { method: "engine.execute", params: { command: "view.setPaneView", params: { pane: 3, view: "right" } } }
            ]);
          } catch {}
          return sendJson(res, 200, { ok: true, message: "Switched to 4-View Quad (Camera / Top / Front / Right)." });
        }
        if (mode === "lookSelected") {
          await execControl("engine.execute", { command: "view.lookAtSelected", params: {} });
          return sendJson(res, 200, { ok: true, message: "Framed selected layers in 3D view." });
        }
        if (mode === "lookAll") {
          await execControl("engine.execute", { command: "view.lookAtAll", params: {} });
          return sendJson(res, 200, { ok: true, message: "Framed all comp layers in 3D view." });
        }
        if (mode === "alpha" || mode === "rgb") {
          await execControl("engine.execute", { command: "view.channel", params: { channel: mode } });
          return sendJson(res, 200, { ok: true, message: `Switched viewer channel to ${mode.toUpperCase()}.` });
        }
        return sendJson(res, 400, { ok: false, error: "Unknown camera view mode." });
      }

      if (req.method === "POST" && urlPath === "/api/camera/nudge") {
        const { op, val } = await readJsonBody(req);
        const amount = Number(val) || 0;
        if (op === "yaw") {
          await execControl("engine.execute", { command: "camera.orbit", params: { yaw: amount, pitch: 0 } });
          return sendJson(res, 200, { ok: true, message: `Orbited Camera Yaw (${amount} deg).` });
        }
        if (op === "pitch") {
          await execControl("engine.execute", { command: "camera.orbit", params: { yaw: 0, pitch: amount } });
          return sendJson(res, 200, { ok: true, message: `Tilted Camera Pitch (${amount} deg).` });
        }
        if (op === "dolly") {
          await execControl("engine.execute", { command: "camera.dolly", params: { amount } });
          return sendJson(res, 200, { ok: true, message: `Dollied Camera (${amount} px).` });
        }
        return sendJson(res, 400, { ok: false, error: "Invalid nudge operation." });
      }

      if (req.method === "POST" && urlPath === "/api/track/action") {
        const { action, solveMethod = "auto", shotType = "fixed", kind = "null" } = await readJsonBody(req);
        if (action === "cameraTrack") {
          const r = await execControl("engine.execute", { command: "track.camera", params: { solveMethod, shotType, wait: false } });
          if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Select a video footage layer first." });
          return sendJson(res, 200, { ok: true, message: "Started 3D Camera Tracker analysis on selected footage." });
        }
        if (action === "cameraStatus") {
          const r = await execControl("engine.execute", { command: "camera.solveStatus", params: {} });
          return sendJson(res, 200, { ok: true, status: r, message: `Solve Status: ${JSON.stringify(r)}` });
        }
        if (action === "createFromSolve") {
          const r = await execControl("engine.execute", { command: "camera.createFromSolve", params: { kind } });
          if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Solve camera track first or select track points." });
          return sendJson(res, 200, { ok: true, message: `Created solved 3D ${kind} from camera track!` });
        }
        if (action === "stabilize") {
          const r = await execControl("engine.execute", { command: "track.warpStabilizer", params: { wait: false } });
          if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Select a footage layer to stabilize." });
          return sendJson(res, 200, { ok: true, message: "Started Warp Stabilizer VFX smoothing." });
        }
        return sendJson(res, 400, { ok: false, error: "Unknown track action." });
      }

      if (req.method === "GET" && urlPath === "/api/roto/state") {
        try {
          const [modelsRes, frameRes] = await sendControlRequests([
            { method: "engine.execute", params: { command: "roto.models", params: {} } },
            { method: "render.frame", params: { max_side: 480, base64: true } }
          ]);
          return sendJson(res, 200, {
            ok: true,
            models: modelsRes?.models || [],
            framePng: frameRes?.png || ""
          });
        } catch (err) {
          return sendJson(res, 200, { ok: false, error: err.message, models: [], framePng: "" });
        }
      }

      if (req.method === "POST" && urlPath === "/api/roto/download-sam") {
        const dl = await execControl("engine.execute", { command: "roto.model.download", params: { id: "mobilesam", wait: false } });
        if (dl && (dl.error || dl.ok === false)) {
          return sendJson(res, 400, { ok: false, error: dl.error?.message || dl.error || "MobileSAM download failed." });
        }
        return sendJson(res, 200, { ok: true, message: "MobileSAM (Apache-2.0 AI Roto) download/activation initiated in EffectCraft!" });
      }

      if (req.method === "POST" && urlPath === "/api/roto/assist") {
        const body = await readJsonBody(req);
        const action = String(body.action || "");
        if (action === "propagate") {
          const r = await execControl("engine.execute", { command: "objectMatte.propagate", params: { direction: "both", wait: false } });
          if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Apply Object Matte first." });
          return sendJson(res, 200, { ok: true, message: "Propagating AI Object Matte forward & backward across frames..." });
        }
        if (action === "freeze") {
          const r = await execControl("engine.execute", { command: "objectMatte.freeze", params: { wait: false } });
          if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Nothing to freeze." });
          return sendJson(res, 200, { ok: true, message: "Froze Object Matte cache cleanly." });
        }
        if (action === "trackMask") {
          const r = await execControl("engine.execute", { command: "track.mask", params: { method: "perspective", direction: "forward", wait: false } });
          if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Select a layer with a mask first." });
          return sendJson(res, 200, { ok: true, message: "Tracking Mask forward using Perspective Planar mode..." });
        }
        if (action === "clearMasks") {
          await execControl("engine.execute", { command: "mask.removeAll", params: {} });
          return sendJson(res, 200, { ok: true, message: "Removed all masks from active layer." });
        }
        if (action === "invertMask") {
          await execControl("engine.execute", { command: "layer.mask.invert", params: {} });
          return sendJson(res, 200, { ok: true, message: "Toggled Mask Inversion." });
        }
        if (action === "aiIsolate" || action === "smartMask") {
          const vars = {
            seedX: Number(body.seedX) || 50,
            seedY: Number(body.seedY) || 50,
            cxPct: Number(body.seedX) || 50,
            cyPct: Number(body.seedY) || 50,
            wPct: Number(body.wPct) || 64,
            hPct: Number(body.hPct) || 64,
            featherPx: Number(body.featherPx) || 28,
            expandPx: Number(body.expandPx) || 0,
            invertMask: Boolean(body.invertMask),
            maskShape: body.maskShape || "Soft Oval Portrait",
            featherEdge: Math.max(1, Math.round((Number(body.featherPx) || 24) / 6)),
            tryMobileSam: true
          };
          const presetId = action === "aiIsolate" ? "roto_guided_cutout" : "roto_smart_mask_studio";
          const resScript = await execControl("engine.execute", {
            command: "script.run",
            params: { code: buildItemJsx(presetId, false, vars), name: `Roto Assist ${action}` }
          });
          if (resScript && (resScript.error || resScript.ok === false)) {
            return sendJson(res, 400, { ok: false, error: resScript.error?.message || resScript.error || "Roto step failed." });
          }
          const afterF = await execControl("render.frame", { max_side: 480, base64: true });
          return sendJson(res, 200, { ok: true, message: resScript?.result || "Completed.", framePng: afterF?.png || "" });
        }
        return sendJson(res, 400, { ok: false, error: "Unknown roto action." });
      }

      // Opt-in Pro Module APIs & Lazy Static Assets
      if (urlPath.startsWith("/api/modules/") || urlPath === "/api/video-to-template" || urlPath.startsWith("/api/video-to-template/")) {
        const caps = getCachedCapabilities();
        const handled = await handleModuleApi(req, res, fullUrl, caps, {
          httpPort: HTTP_PORT,
          getMergedCatalog: () => getMergedCatalog(caps)
        });
        if (handled) return;
      }

      if (tryServeModuleStatic(req, res, urlPath)) {
        return;
      }

      // Static files
      const safeRel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
      const filePath = path.resolve(PUBLIC_DIR, safeRel);
      if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        return res.end("Not found");
      }
      const ext = path.extname(filePath).toLowerCase();
      const headers = { "Content-Type": MIME[ext] || "application/octet-stream" };
      if ([".html", ".css", ".js", ".json"].includes(ext)) {
        headers["Cache-Control"] = "no-store";
      }
      res.writeHead(200, headers);
      return fs.createReadStream(filePath).pipe(res);
    } catch (err) {
      if (!res.headersSent) {
        return sendJson(res, 500, { ok: false, error: err.message });
      }
      try { res.end(); } catch {}
    }
  });
}

export async function startServer({ port = HTTP_PORT } = {}) {
  await probeHostCapabilities({ force: true }).catch(() => {});
  const srv = createServer();
  await new Promise((resolve) => srv.listen(port, "127.0.0.1", resolve));
  return srv;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  startServer({ port: HTTP_PORT }).then(() => {
    console.log(`EffectCraft Studio Visual Browser running at http://127.0.0.1:${HTTP_PORT}`);
    console.log(`Control bridge target: 127.0.0.1:${resolveControlPort()}`);
  });
}
