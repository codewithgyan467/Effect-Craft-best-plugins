import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import net from "node:net";
import { spawn } from "node:child_process";

const ROOT = path.resolve(import.meta.dirname, "..");
const PUBLIC_DIR = path.join(import.meta.dirname, "public");
const HUB_PATH = path.join(ROOT, "src", "scriptui", "EffectCraft Studio Hub.jsx");
const DIST_PLUGINS = path.join(ROOT, "dist", "Plug-ins").replace(/\\/g, "/");
const MEDIA_ROOT = path.join(ROOT, "assets", "media");
const STARTER_DIR = path.join(MEDIA_ROOT, "starter");
const SAVED_DIR = path.join(MEDIA_ROOT, "saved");
const FOLDERS_CONFIG = path.join(MEDIA_ROOT, "user-folders.json");
const SFX_DIR = path.join(ROOT, "assets", "sfx");
const SFX_SAVED_DIR = path.join(SFX_DIR, "saved");
const SFX_FOLDERS_CONFIG = path.join(SFX_DIR, "user-folders.json");
const MOGRT_DIR = path.join(ROOT, "assets", "mogrtkit");
const EXPORTS_DIR = path.join(ROOT, "exports");
const SFX_MAP_PATH = path.join(PUBLIC_DIR, "sfx-map.json");
const CONTROL_PORT = Number(process.env.EFFECTCRAFT_CONTROL_PORT || 9877);
const HTTP_PORT = Number(process.env.STUDIO_BROWSER_PORT || 47321);

fs.mkdirSync(STARTER_DIR, { recursive: true });
fs.mkdirSync(SAVED_DIR, { recursive: true });
fs.mkdirSync(SFX_DIR, { recursive: true });
fs.mkdirSync(SFX_SAVED_DIR, { recursive: true });
fs.mkdirSync(MOGRT_DIR, { recursive: true });
fs.mkdirSync(EXPORTS_DIR, { recursive: true });

const USER_AGENT = "EffectCraftStudioSuite/1.1 (https://github.com/local)";
const IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const VIDEO_EXTS = new Set([".mp4", ".webm", ".mov"]);
const AUDIO_EXTS = new Set([".wav", ".mp3", ".aac", ".m4a", ".ogg"]);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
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

let cachedCore = { mtime: 0, text: "" };

function loadStudioCore() {
  const st = fs.statSync(HUB_PATH);
  if (cachedCore.text && cachedCore.mtime === st.mtimeMs) {
    return cachedCore.text;
  }
  const hubSrc = fs.readFileSync(HUB_PATH, "utf8");
  const coreMatch = hubSrc.match(/\/\/ ==STUDIO_CORE_START==([\s\S]*?)\/\/ ==STUDIO_CORE_END==/);
  if (!coreMatch) {
    throw new Error("Missing STUDIO_CORE markers in EffectCraft Studio Hub.jsx");
  }
  cachedCore = { mtime: st.mtimeMs, text: coreMatch[1] };
  return cachedCore.text;
}

function tokenFilePath() {
  const appData = process.env.APPDATA || path.join(process.env.USERPROFILE || "", "AppData", "Roaming");
  return path.join(appData, "EffectCraft", "control", `${CONTROL_PORT}.token`);
}

function readControlToken() {
  const tPath = tokenFilePath();
  if (!fs.existsSync(tPath)) return null;
  const token = fs.readFileSync(tPath, "utf8").trim();
  if (!/^[0-9a-fA-F]{64}$/.test(token)) {
    throw new Error("Invalid EffectCraft control token format.");
  }
  return token;
}

// Strict FIFO queue so only one EffectCraft control batch runs at a time (prevents bridge overload/crashes)
let controlChain = Promise.resolve();
let controlActiveCount = 0;
let lastStatusCache = { ts: 0, payload: null };

function sendControlRequestsRaw(requests, timeoutMs = 25000) {
  return new Promise((resolve, reject) => {
    let token = null;
    try {
      token = readControlToken();
    } catch (err) {
      return reject(err);
    }

    const sock = net.createConnection({ host: "127.0.0.1", port: CONTROL_PORT });
    sock.setTimeout(timeoutMs);

    let buffer = "";
    // EffectCraft 0.10.0 uses unauthenticated local TCP JSON-lines when no token file exists;
    // newer builds create control/<port>.token and expect an auth frame at step 0.
    let step = token ? 0 : 1;
    const results = [];
    let settled = false;

    function fail(err) {
      if (settled) return;
      settled = true;
      sock.destroy();
      reject(err);
    }

    function finish() {
      if (settled) return;
      settled = true;
      sock.end();
      resolve(results);
    }

    function writeNext() {
      if (step === 0) {
        sock.write(JSON.stringify({ id: 0, method: "auth", params: { token } }) + "\n");
      } else if (step <= requests.length) {
        const req = requests[step - 1];
        sock.write(JSON.stringify({ id: step, method: req.method, params: req.params || {} }) + "\n");
      } else {
        finish();
      }
    }

    sock.on("connect", () => writeNext());
    sock.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      let nl;
      while ((nl = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line) continue;
        let msg;
        try {
          msg = JSON.parse(line);
        } catch {
          return fail(new Error("Malformed JSON from EffectCraft control channel."));
        }
        if (!msg.ok) {
          return fail(new Error(msg.error || "EffectCraft control command failed."));
        }
        if (step > 0) {
          results.push(msg.result);
        }
        step++;
        if (settled) return;
        writeNext();
      }
    });
    sock.on("timeout", () => fail(new Error("EffectCraft control connection timed out.")));
    sock.on("error", (err) => {
      fail(new Error(`Cannot reach EffectCraft on 127.0.0.1:${CONTROL_PORT} (${err.message}). Start EffectCraft via launch-visual-browser.bat (--control ${CONTROL_PORT}).`));
    });
    sock.on("close", () => {
      if (!settled) {
        fail(new Error(`EffectCraft closed the control connection on 127.0.0.1:${CONTROL_PORT} unexpectedly.`));
      }
    });
  });
}

function runQueuedControl(taskFn) {
  controlActiveCount++;
  const next = controlChain.then(taskFn, taskFn);
  controlChain = next.catch(() => {});
  return next.finally(() => {
    controlActiveCount = Math.max(0, controlActiveCount - 1);
  });
}

function sendControlRequests(requests, timeoutMs = 25000) {
  return runQueuedControl(() => sendControlRequestsRaw(requests, timeoutMs));
}

async function execControl(method, params = {}, timeoutMs = 25000) {
  const [res] = await sendControlRequests([{ method, params }], timeoutMs);
  return res;
}

function resolveAutoSfxServer(presetId, category, customFile) {
  if (customFile) return String(customFile).trim();
  const pid = String(presetId || "");
  if (!pid) return "";
  try {
    if (fs.existsSync(SFX_MAP_PATH)) {
      const m = JSON.parse(fs.readFileSync(SFX_MAP_PATH, "utf8"));
      if ((m.skipIds || []).includes(pid)) return "";
      if ((m.skipPrefixes || []).some((p) => pid.startsWith(p))) return "";
      if (m.exact && m.exact[pid]) return m.exact[pid];
      if (m.categories && category && m.categories[category]) return m.categories[category];
    }
  } catch {}
  return "";
}

function buildItemJsx(itemId, isPreview, vars = {}, autoSfx = null) {
  const safeId = JSON.stringify(itemId);
  const label = JSON.stringify(isPreview ? `LivePreview · ${itemId}` : `StudioBrowser · ${itemId}`);
  const cleanVars = { mediaDir: STARTER_DIR.replace(/\\/g, "/"), sfxDir: SFX_DIR.replace(/\\/g, "/") };
  for (const [k, rawVal] of Object.entries(vars || {})) {
    if (!/^[a-zA-Z0-9_]{1,40}$/.test(k) || k === "mediaDir") continue;
    if (typeof rawVal === "boolean" || (typeof rawVal === "number" && Number.isFinite(rawVal))) {
      cleanVars[k] = rawVal;
    } else if (typeof rawVal === "string") {
      const s = rawVal.trim().replace(/^["']+|["']+$/g, "");
      if (!s) continue;
      cleanVars[k] = k.startsWith("mediaPath") ? s.replace(/\\/g, "/") : s;
    }
  }
  const sfxEnabled = !isPreview && Boolean(autoSfx && autoSfx.enabled);
  const sfxGainDb = Number(autoSfx && autoSfx.gainDb !== undefined ? autoSfx.gainDb : -6);
  const sfxCustomFile = sfxEnabled ? String(autoSfx.file || "") : "";
  const sfxBlock = sfxEnabled
    ? `
  var resolvedSfx = ${JSON.stringify(sfxCustomFile)} || resolveMatchedSfxFile(targetItem.id, targetItem.category);
  if (resolvedSfx) {
    var dropped = maybeDropAutoSfx(activeComp(), targetItem, ${Number.isFinite(sfxGainDb) ? sfxGainDb : -6}, resolvedSfx);
    if (dropped && msg) msg += " (+ " + dropped + ")";
  }`
    : "";

  return `
var __STUDIO_VARS = ${JSON.stringify(cleanVars)};
${loadStudioCore()}
try { tryAutoLoadPlugins(); } catch (e) {}
var targetItem = ITEM_BY_ID[${safeId}] || null;
if (!targetItem) throw new Error("Unknown preset id: " + ${safeId});
app.beginUndoGroup(${label});
try {
  var msg = targetItem.apply();${sfxBlock}
  msg;
} finally {
  app.endUndoGroup();
}
`;
}

function buildToolJsx(undoTitle, toolCallJs) {
  return `
var __STUDIO_VARS = { mediaDir: ${JSON.stringify(STARTER_DIR.replace(/\\/g, "/"))}, sfxDir: ${JSON.stringify(SFX_DIR.replace(/\\/g, "/"))} };
${loadStudioCore()}
app.beginUndoGroup(${JSON.stringify(undoTitle)});
try {
  ${toolCallJs}
} finally {
  app.endUndoGroup();
}
`;
}

function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (c) => {
      body += c.toString("utf8");
      if (body.length > maxBytes) reject(new Error("Request body too large."));
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("Invalid JSON body."));
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(data));
}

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
  const roots = [MEDIA_ROOT, ...readUserFolders()].map((r) => path.resolve(r).toLowerCase());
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

  function scanDir(dir, groupName, licenseLabel, sourceLabel) {
    if (!fs.existsSync(dir)) return;
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      if (!ent.isFile()) continue;
      const ext = path.extname(ent.name).toLowerCase();
      const mtype = mediaTypeForExt(ext);
      if (!mtype) continue;
      const abs = path.join(dir, ent.name);
      items.push({
        id: `${groupName}_${ent.name}`,
        title: ent.name,
        type: mtype,
        license: licenseLabel,
        source: sourceLabel,
        tags: [groupName, mtype],
        localPath: abs.replace(/\\/g, "/"),
        previewUrl: `/api/media/file?path=${encodeURIComponent(abs)}`,
        group: groupName
      });
    }
  }

  scanDir(SAVED_DIR, "saved", "CC0 / Downloaded", "Downloaded CC0");
  for (const uf of readUserFolders()) {
    scanDir(uf, "local", "Local Folder", path.basename(uf));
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

function parseCaptionsInput(rawText, wordsPerCue = 2, secPerCue = 0.45) {
  const clean = String(rawText || "").replace(/\r\n/g, "\n").trim();
  if (!clean) return [];
  const srtBlocks = clean.split(/\n{2,}/);
  const cues = [];
  for (const blk of srtBlocks) {
    const lines = blk.split("\n").map((s) => s.trim()).filter(Boolean);
    const arrowIdx = lines.findIndex((l) => l.includes("-->"));
    if (arrowIdx >= 0) {
      const parts = lines[arrowIdx].split("-->");
      const st = parseSrtTimestampSec(parts[0]);
      const en = parseSrtTimestampSec(parts[1]);
      const body = lines.slice(arrowIdx + 1).join(" ").trim();
      if (st !== null && en !== null && body) {
        cues.push({ start: Math.max(0, st), end: Math.max(st + 0.12, en), text: body });
      }
    }
  }
  if (cues.length > 0) {
    const tBase = cues[0].start;
    return cues.map((c) => ({
      start: Math.max(0, c.start - tBase),
      end: Math.max(0.15, c.end - tBase),
      text: c.text
    }));
  }

  const wpn = Math.max(1, Math.min(8, Number(wordsPerCue) || 2));
  const dur = Math.max(0.18, Math.min(3.5, Number(secPerCue) || 0.45));
  const words = clean.split(/[\s|]+/).filter(Boolean);
  let cursor = 0;
  for (let i = 0; i < words.length; i += wpn) {
    const phrase = words.slice(i, i + wpn).join(" ");
    cues.push({ start: cursor, end: cursor + dur, text: phrase });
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

      if (req.method === "GET" && urlPath === "/api/status") {
        // Never compete with foreground edits or spam EffectCraft faster than 3.5s
        if (lastStatusCache.payload && (controlActiveCount > 0 || Date.now() - lastStatusCache.ts < 3500)) {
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
          const payload = {
            connected: true,
            port: CONTROL_PORT,
            activeComp: info.activeComp ?? info.active_comp ?? null,
            compMeta,
            selection: info.selection || info.selectedLayers || []
          };
          lastStatusCache = { ts: Date.now(), payload };
          return sendJson(res, 200, payload);
        } catch (err) {
          const payload = {
            connected: false,
            port: CONTROL_PORT,
            reason: err.message
          };
          lastStatusCache = { ts: Date.now(), payload };
          return sendJson(res, 200, payload);
        }
      }

      if (req.method === "GET" && urlPath === "/api/catalog") {
        const catPath = path.join(PUBLIC_DIR, "catalog.json");
        const items = fs.existsSync(catPath) ? JSON.parse(fs.readFileSync(catPath, "utf8")) : [];
        return sendJson(res, 200, { items });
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

      if (req.method === "POST" && urlPath === "/api/media/folder") {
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
        const cues = parseCaptionsInput(body.text, body.wordsPerCue, body.secPerCue);
        if (cues.length === 0) {
          return sendJson(res, 400, { ok: false, error: "Enter transcript text or valid .srt cues first." });
        }
        const stylePreset = String(body.stylePreset || "Hormozi Highlight");
        const textColor = /^#[0-9a-fA-F]{6}$/.test(body.textColor || "") ? body.textColor : "#FFFFFF";
        const accentColor = /^#[0-9a-fA-F]{6}$/.test(body.accentColor || "") ? body.accentColor : "#FACC15";
        const strokeColor = /^#[0-9a-fA-F]{6}$/.test(body.strokeColor || "") ? body.strokeColor : "#09090B";
        const fontScale = Math.max(40, Math.min(220, Number(body.fontScale) || 105)) / 100.0;
        const posY = Math.max(12, Math.min(90, Number(body.posY) || 56)) / 100.0;
        const fontFamily = String(body.fontFamily || "").trim();
        const uppercase = body.uppercase !== false;

        const jsx = `
${loadStudioCore()}
var c = activeComp();
var t0 = c.time;
var u = unitSize(c);
var fs = Math.max(12, Math.round(u * 0.088 * ${fontScale}));
var py = Math.round(c.height * ${posY});
var cues = ${JSON.stringify(cues)};
var styleName = ${JSON.stringify(stylePreset)};
app.beginUndoGroup("CaptionKit Timed Captions");
try {
  var made = 0;
  for (var i = 0; i < cues.length; i++) {
    var cue = cues[i];
    var txt = ${uppercase ? "String(cue.text).toUpperCase()" : "String(cue.text)"};
    var sT = t0 + cue.start;
    var eT = Math.min(c.duration, Math.max(sT + 0.12, t0 + cue.end));
    if (sT >= c.duration) break;
    if (styleName === "Highlighter Pill") {
      var pw = Math.round(Math.max(u * 0.30, txt.length * fs * 0.62 + fs * 0.6));
      var pl = addShapeLayer(c, { kind: "rounded", name: "Cap Pill " + (i + 1), size: [pw, Math.round(fs * 1.25)], fill: "#0F172A", stroke: ${JSON.stringify(accentColor)}, strokeWidth: 3, position: [c.width * 0.5, py - Math.round(fs * 0.3)] });
      if (pl) {
        pl.inPoint = sT; pl.outPoint = eT;
        pl.transform.scale.setValueAtTime(sT, [72, 72]);
        pl.transform.scale.setValueAtTime(sT + Math.min(0.11, (eT - sT) * 0.35), [104, 104]);
        pl.transform.scale.setValueAtTime(sT + Math.min(0.18, (eT - sT) * 0.55), [100, 100]);
      }
    }
    var colUse = ((styleName === "Hormozi Highlight" && i % 2 === 1) || styleName === "Highlighter Pill") ? ${JSON.stringify(accentColor)} : ${JSON.stringify(textColor)};
    var tl = addTextLayer(c, {
      text: txt,
      name: "CC " + (i + 1) + ": " + txt.slice(0, 18),
      position: [c.width * 0.5, py],
      font: ${fontFamily ? JSON.stringify(fontFamily) : "undefined"},
      size: fs,
      fill: colUse,
      stroke: styleName === "Neon Outline" ? ${JSON.stringify(accentColor)} : ${JSON.stringify(strokeColor)},
      applyStroke: styleName !== "Minimal Clean",
      strokeWidth: styleName === "Minimal Clean" ? 0 : Math.max(4, Math.round(fs * 0.08)),
      strokeOverFill: false,
      justify: "center"
    });
    if (tl) {
      tl.inPoint = sT;
      tl.outPoint = eT;
      tl.transform.scale.setValueAtTime(sT, [76, 76]);
      tl.transform.scale.setValueAtTime(sT + Math.min(0.10, (eT - sT) * 0.3), [110, 110]);
      tl.transform.scale.setValueAtTime(sT + Math.min(0.18, (eT - sT) * 0.55), [100, 100]);
      easeAll(tl.transform.scale, 86, 76);
      try { app.run("layer.style.add", { style: "dropShadow", layers: [tl.id] }); } catch (ignore) {}
      made++;
    }
  }
  "Created " + made + " timed CaptionKit layers.";
} finally {
  app.endUndoGroup();
}
`;
        const result = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "CaptionKit Build" } });
        if (result && (result.error || result.ok === false)) {
          return sendJson(res, 400, { ok: false, error: result.error?.message || result.error || "Caption build failed." });
        }
        return sendJson(res, 200, { ok: true, count: cues.length, message: result?.result || `Created ${cues.length} captions.` });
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
        const catPath = path.join(PUBLIC_DIR, "catalog.json");
        let itemCat = "";
        try {
          const cat = JSON.parse(fs.readFileSync(catPath, "utf8"));
          const match = cat.find((x) => x.id === id);
          if (match) itemCat = match.category;
        } catch {}
        const matchedFile = autoSfx && autoSfx.enabled ? resolveAutoSfxServer(id, itemCat, autoSfx.file) : "";
        const result = await execControl("engine.execute", {
          command: "script.run",
          params: {
            code: buildItemJsx(id, false, vars || {}, autoSfx && autoSfx.enabled ? { enabled: true, gainDb: autoSfx.gainDb, file: matchedFile } : null),
            name: `Apply ${id}`
          }
        });
        if (result && (result.error || result.ok === false)) {
          return sendJson(res, 400, { ok: false, error: result.error?.message || result.error || "Script error." });
        }
        return sendJson(res, 200, { ok: true, message: result?.result || "Applied.", sfxDropped: matchedFile || "" });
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
        lastStatusCache.ts = 0;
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
        lastStatusCache.ts = 0;
        let parsed = {};
        try { parsed = JSON.parse(r?.result || "{}"); } catch {}
        return sendJson(res, 200, { ok: true, ...parsed });
      }

      if (req.method === "POST" && urlPath === "/api/tools/tidy") {
        const body = await readJsonBody(req);
        const trim = body.trimDeadTails !== false;
        const jsx = buildToolJsx("Studio: Tidy Timeline", `STUDIO_TOOLS.tidyTimeline(${trim ? "true" : "false"});`);
        const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Tidy Timeline" } });
        if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Tidy timeline failed." });
        lastStatusCache.ts = 0;
        return sendJson(res, 200, { ok: true, message: r?.result || "Tidied timeline." });
      }

      if (req.method === "POST" && urlPath === "/api/tools/safe-zones") {
        const { platform = "Reels / Shorts (9:16)" } = await readJsonBody(req);
        const jsx = buildToolJsx("Studio: Safe-Zone Overlay", `JSON.stringify(STUDIO_TOOLS.toggleSafeZones(${JSON.stringify(String(platform))}));`);
        const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Safe Zones" } });
        if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Safe zone toggle failed." });
        lastStatusCache.ts = 0;
        let parsed = {};
        try { parsed = JSON.parse(r?.result || "{}"); } catch {}
        return sendJson(res, 200, { ok: true, ...parsed });
      }

      if (req.method === "POST" && urlPath === "/api/tools/aspect") {
        const { aspect = "9:16" } = await readJsonBody(req);
        const jsx = buildToolJsx(`Studio: Convert Aspect (${aspect})`, `STUDIO_TOOLS.convertAspect(${JSON.stringify(String(aspect))});`);
        const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: "Convert Aspect" } });
        if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Aspect convert failed." });
        lastStatusCache.ts = 0;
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
        lastStatusCache.ts = 0;
        let parsed = {};
        try { parsed = JSON.parse(r?.result || "{}"); } catch {}
        return sendJson(res, 200, { ok: true, ...parsed });
      }

      // === Phase 4: Starter Sandboxes & Export Pipeline ===
      if (req.method === "POST" && urlPath === "/api/sandbox/launch") {
        const { id = "doc_opener" } = await readJsonBody(req);
        const jsx = buildToolJsx(`Studio Sandbox (${id})`, `STUDIO_TOOLS.buildSandbox(${JSON.stringify(String(id))});`);
        const r = await execControl("engine.execute", { command: "script.run", params: { code: jsx, name: `Sandbox ${id}` } }, 35000);
        if (r && (r.error || r.ok === false)) return sendJson(res, 400, { ok: false, error: r.error?.message || r.error || "Sandbox launch failed." });
        lastStatusCache.ts = 0;
        return sendJson(res, 200, { ok: true, message: r?.result || "Launched Starter Sandbox." });
      }

      if (req.method === "POST" && urlPath === "/api/export/start") {
        const body = await readJsonBody(req);
        const goal = String(body.goal || "reels_shorts");
        const prepareClean = body.prepareClean !== false;
        const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);

        const outJsx = await runQueuedControl(async () => {
          if (prepareClean) {
            const cleanJsx = buildToolJsx("Studio: Prepare For Export", "STUDIO_TOOLS.fixHealth(['draft_active', 'safe_zone_visible']);");
            try { await sendControlRequestsRaw([{ method: "engine.execute", params: { command: "script.run", params: { code: cleanJsx, name: "PrepareExport" } } }]); } catch {}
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
            const [resL] = await sendControlRequestsRaw([{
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
          const [addRes] = await sendControlRequestsRaw([{
            method: "engine.execute",
            params: { command: "renderQueue.add", params: { ...spec.opts, output: outFile } }
          }], 25000);
          if (addRes && (addRes.error || addRes.ok === false)) {
            throw new Error(addRes.error?.message || addRes.error || "Failed to add Render Queue item.");
          }
          const [rndRes] = await sendControlRequestsRaw([{
            method: "engine.execute",
            params: { command: "renderQueue.render", params: { wait: false } }
          }], 25000);
          return { type: "rq", spec, addRes, rndRes, outFile };
        });

        lastStatusCache.ts = 0;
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

        // Serialize the entire before -> apply -> after -> undo transaction inside one lock
        const previewOut = await runQueuedControl(async () => {
          const [before] = await sendControlRequestsRaw([{ method: "render.frame", params: { max_side: 440, base64: true } }]);
          let after = null;
          let applyErr = null;
          try {
            const [scriptRes] = await sendControlRequestsRaw([{
              method: "engine.execute",
              params: { command: "script.run", params: { code: buildItemJsx(id, true, vars || {}), name: `Preview ${id}` } }
            }], 30000);
            if (scriptRes && (scriptRes.error || scriptRes.ok === false)) {
              applyErr = scriptRes.error?.message || scriptRes.error || "Could not apply preset.";
            } else {
              const [afterRes] = await sendControlRequestsRaw([{ method: "render.frame", params: { max_side: 440, base64: true } }]);
              after = afterRes;
            }
          } finally {
            if (!applyErr) {
              try {
                await sendControlRequestsRaw([{ method: "engine.execute", params: { command: "edit.undo", params: {} } }]);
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
      return sendJson(res, 500, { ok: false, error: err.message });
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const srv = createServer();
  srv.listen(HTTP_PORT, "127.0.0.1", () => {
    console.log(`EffectCraft Studio Visual Browser running at http://127.0.0.1:${HTTP_PORT}`);
    console.log(`Control bridge target: 127.0.0.1:${CONTROL_PORT}`);
  });
}
