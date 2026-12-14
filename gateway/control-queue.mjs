import fs from "node:fs";
import path from "node:path";
import net from "node:net";

export const ROOT = path.resolve(import.meta.dirname, "..");
export const PUBLIC_DIR = path.join(ROOT, "preview-browser", "public");
export const HUB_PATH = path.join(ROOT, "src", "scriptui", "EffectCraft Studio Hub.jsx");
export const STARTER_DIR = path.join(ROOT, "assets", "media", "starter");
export const TEXTURE_DIR = path.join(ROOT, "assets", "textures", "editorial");
export const LUTS_DIR = path.join(ROOT, "assets", "luts");
export const SFX_DIR = path.join(ROOT, "assets", "sfx");
export const SFX_MAP_PATH = path.join(PUBLIC_DIR, "sfx-map.json");
export const EXPORTS_DIR = path.join(ROOT, "exports");
export const GENERATED_DIR = path.join(ROOT, "assets", "generated");
export const TEMP_JOBS_DIR = path.join(ROOT, "temp", "jobs");

let runtimePortOverride = null;
let controlChain = Promise.resolve();
let controlActiveCount = 0;
let lastStatusCache = { ts: 0, payload: null };
let cachedCore = { mtime: 0, text: "" };

export function getModulesConfigPath() {
  if (process.env.EC_MODULES_CONFIG) {
    return path.resolve(ROOT, process.env.EC_MODULES_CONFIG);
  }
  return path.join(ROOT, "config", "studio.modules.json");
}

export function resolveControlPort() {
  if (Number.isFinite(runtimePortOverride) && runtimePortOverride > 0) {
    return runtimePortOverride;
  }
  const envPort = Number(process.env.EC_CONTROL_PORT || process.env.EFFECTCRAFT_CONTROL_PORT || 0);
  if (Number.isFinite(envPort) && envPort > 0) {
    return envPort;
  }
  try {
    const cfgPath = getModulesConfigPath();
    if (fs.existsSync(cfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
      const cfgPort = Number(cfg.controlPort || 0);
      if (Number.isFinite(cfgPort) && cfgPort > 0) return cfgPort;
    }
  } catch {}
  return 9877;
}

export function setRuntimeControlPort(port) {
  const n = Number(port);
  if (Number.isFinite(n) && n > 0 && n < 65536) {
    runtimePortOverride = n;
    lastStatusCache = { ts: 0, payload: null };
  }
  return resolveControlPort();
}

export function tokenFilePath(port = resolveControlPort()) {
  const appData = process.env.APPDATA || path.join(process.env.USERPROFILE || "", "AppData", "Roaming");
  return path.join(appData, "EffectCraft", "control", `${port}.token`);
}

export function readControlToken(port = resolveControlPort()) {
  const tPath = tokenFilePath(port);
  if (!fs.existsSync(tPath)) return null;
  const token = fs.readFileSync(tPath, "utf8").trim();
  if (!/^[0-9a-fA-F]{64}$/.test(token)) {
    throw new Error("Invalid EffectCraft control token format.");
  }
  return token;
}

function sendControlRequestsInternal(requests, timeoutMs = 25000) {
  const port = resolveControlPort();
  return new Promise((resolve, reject) => {
    let token = null;
    try {
      token = readControlToken(port);
    } catch (err) {
      return reject(err);
    }

    const sock = net.createConnection({ host: "127.0.0.1", port });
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
      fail(new Error(`Cannot reach EffectCraft on 127.0.0.1:${port} (${err.message}). Start EffectCraft via launch-visual-browser.bat (--control ${port}).`));
    });
    sock.on("close", () => {
      if (!settled) {
        fail(new Error(`EffectCraft closed the control connection on 127.0.0.1:${port} unexpectedly.`));
      }
    });
  });
}

/**
 * Strict FIFO single-queue monopoly: every TCP control frame across all modules
 * passes sequentially through this queue. Callbacks receive `stepBatch(requests, timeoutMs)`
 * to execute multi-step atomic transactions inside the lock without deadlocking.
 */
export function runQueuedControl(taskFn) {
  controlActiveCount++;
  const next = controlChain.then(
    () => taskFn(sendControlRequestsInternal),
    () => taskFn(sendControlRequestsInternal)
  );
  controlChain = next.catch(() => {});
  return next.finally(() => {
    controlActiveCount = Math.max(0, controlActiveCount - 1);
  });
}

export function sendControlRequests(requests, timeoutMs = 25000) {
  return runQueuedControl((step) => step(requests, timeoutMs));
}

export async function execControl(method, params = {}, timeoutMs = 25000) {
  const [res] = await sendControlRequests([{ method, params }], timeoutMs);
  return res;
}

export function getControlActiveCount() {
  return controlActiveCount;
}

export function getLastStatusCache() {
  return lastStatusCache;
}

export function setLastStatusCache(payload) {
  lastStatusCache = { ts: Date.now(), payload };
}

export function invalidateStatusCache() {
  lastStatusCache.ts = 0;
}

export function loadStudioCore() {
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

export function resolveAutoSfxServer(presetId, category, customFile) {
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

export function buildItemJsx(itemId, isPreview, vars = {}, autoSfx = null, customApplyCode = "") {
  const safeId = JSON.stringify(itemId);
  const label = JSON.stringify(isPreview ? `LivePreview · ${itemId}` : `StudioBrowser · ${itemId}`);
  const cleanVars = {
    mediaDir: STARTER_DIR.replace(/\\/g, "/"),
    textureDir: TEXTURE_DIR.replace(/\\/g, "/"),
    lutDir: LUTS_DIR.replace(/\\/g, "/"),
    sfxDir: SFX_DIR.replace(/\\/g, "/")
  };
  for (const [k, rawVal] of Object.entries(vars || {})) {
    if (!/^[a-zA-Z0-9_]{1,40}$/.test(k) || k === "mediaDir" || k === "textureDir" || k === "lutDir" || k === "sfxDir") continue;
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

  const applyBody = customApplyCode
    ? `
var targetItem = { id: ${safeId}, category: ${JSON.stringify(autoSfx?.category || "Module FX")} };
app.beginUndoGroup(${label});
try {
  var msg = (function () { ${customApplyCode} })();${sfxBlock}
  msg;
} finally {
  app.endUndoGroup();
}`
    : `
var targetItem = ITEM_BY_ID[${safeId}] || null;
if (!targetItem) throw new Error("Unknown preset id: " + ${safeId});
app.beginUndoGroup(${label});
try {
  var msg = targetItem.apply();${sfxBlock}
  msg;
} finally {
  app.endUndoGroup();
}`;

  return `
var __STUDIO_VARS = ${JSON.stringify(cleanVars)};
${loadStudioCore()}
try { tryAutoLoadPlugins(); } catch (e) {}
${applyBody}
`;
}

export function buildToolJsx(undoTitle, toolCallJs) {
  return `
var __STUDIO_VARS = {
  mediaDir: ${JSON.stringify(STARTER_DIR.replace(/\\/g, "/"))},
  textureDir: ${JSON.stringify(TEXTURE_DIR.replace(/\\/g, "/"))},
  lutDir: ${JSON.stringify(LUTS_DIR.replace(/\\/g, "/"))},
  sfxDir: ${JSON.stringify(SFX_DIR.replace(/\\/g, "/"))}
};
${loadStudioCore()}
app.beginUndoGroup(${JSON.stringify(undoTitle)});
try {
  ${toolCallJs}
} finally {
  app.endUndoGroup();
}
`;
}

export function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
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

export function sendJson(res, status, data) {
  if (res.headersSent) return true;
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(data));
  return true;
}
