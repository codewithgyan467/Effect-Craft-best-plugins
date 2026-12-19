import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  ROOT,
  PUBLIC_DIR,
  getModulesConfigPath,
  resolveControlPort,
  setRuntimeControlPort,
  sendJson
} from "./control-queue.mjs";
import { compareSemver } from "./host-adapter.mjs";

const MODULES_DIR = path.join(ROOT, "modules");
const AI_MODELS_DIR = path.join(ROOT, "assets", "ai-models");
const MODULE_ORDER = ["wasm-abi2", "ai-sidecar", "studio-3d-physics", "node-graph", "mcp-director", "ai-generator", "media-downloader", "video-to-template"];

const MIME = {
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png"
};

const routerCache = new Map();

export function readModulesConfig() {
  const cfgPath = getModulesConfigPath();
  let cfg = { controlPort: 9877, canaryPort: 9878, modules: {} };
  if (fs.existsSync(cfgPath)) {
    try {
      const raw = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
      cfg = { ...cfg, ...raw, modules: { ...(raw.modules || {}) } };
    } catch {}
  }
  return cfg;
}

export function writeModulesConfig(cfg) {
  const cfgPath = getModulesConfigPath();
  fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
  fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + "\n", "utf8");
}

function hasAnyAiWeights() {
  if (!fs.existsSync(AI_MODELS_DIR)) return false;
  try {
    const ents = fs.readdirSync(AI_MODELS_DIR);
    return ents.some((e) => !e.startsWith("."));
  } catch {
    return false;
  }
}

export function discoverManifests() {
  if (!fs.existsSync(MODULES_DIR)) return [];
  const manifests = [];
  for (const ent of fs.readdirSync(MODULES_DIR, { withFileTypes: true })) {
    if (!ent.isDirectory()) continue;
    const mPath = path.join(MODULES_DIR, ent.name, "module.manifest.json");
    if (!fs.existsSync(mPath)) continue;
    try {
      const m = JSON.parse(fs.readFileSync(mPath, "utf8"));
      if (m && m.id) {
        manifests.push({ ...m, dir: path.join(MODULES_DIR, ent.name) });
      }
    } catch {}
  }
  manifests.sort((a, b) => {
    const ia = MODULE_ORDER.indexOf(a.id);
    const ib = MODULE_ORDER.indexOf(b.id);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    return a.id.localeCompare(b.id);
  });
  return manifests;
}

export function evaluateModules(capabilities) {
  const cfg = readModulesConfig();
  const forceAll = process.env.EC_ENABLE_ALL_MODULES === "1";
  const manifests = discoverManifests();
  const hostVersion = capabilities?.hostVersion || "0.0.0";

  return manifests.map((m) => {
    const hostCompatible = compareSemver(hostVersion, m.minHostVersion || "0.10.0") >= 0;
    const cfgEnabled = forceAll ? true : Boolean(cfg.modules?.[m.id]?.enabled);
    const active = Boolean(cfgEnabled && hostCompatible);
    let lockedReason = "";
    if (!hostCompatible) {
      lockedReason = `Requires EffectCraft >= ${m.minHostVersion} (detected ${hostVersion}). Switch to Canary v0.26.0+ (--control 9878) to unlock.`;
    }
    const reqDetails = (m.requires || []).map((reqName) => {
      if (reqName === "abi2") return { key: "abi2", ok: Boolean(capabilities?.supportsAbi2), label: "ABI-2 Host" };
      if (reqName === "onnx") return { key: "onnx", ok: hasAnyAiWeights(), label: "Local AI Models (On-Demand)" };
      if (reqName === "mcp") return { key: "mcp", ok: Boolean(capabilities?.supportsMcp), label: "EffectCraft MCP CLI" };
      return { key: reqName, ok: true, label: reqName };
    });

    return {
      ...m,
      enabled: cfgEnabled,
      hostCompatible,
      active,
      lockedReason,
      requiresDetails: reqDetails
    };
  });
}

async function loadModuleRouter(mod) {
  const routerPath = path.join(mod.dir, "router.mjs");
  if (!fs.existsSync(routerPath)) return null;
  const st = fs.statSync(routerPath);
  const cached = routerCache.get(mod.id);
  if (cached && cached.mtimeMs === st.mtimeMs) {
    return cached.mod;
  }
  const imported = await import(`${pathToFileURL(routerPath).href}?t=${Math.floor(st.mtimeMs)}`);
  routerCache.set(mod.id, { mtimeMs: st.mtimeMs, mod: imported });
  return imported;
}

export function getMergedCatalog(capabilities) {
  const corePath = path.join(PUBLIC_DIR, "catalog.json");
  const coreItems = fs.existsSync(corePath) ? JSON.parse(fs.readFileSync(corePath, "utf8")) : [];
  const merged = [];
  const seen = new Set();

  for (const item of coreItems) {
    if (!item || !item.id || seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(item);
  }

  const mods = evaluateModules(capabilities);
  for (const m of mods) {
    if (!m.active || !m.catalogFile) continue;
    const catPath = path.join(m.dir, m.catalogFile);
    if (!fs.existsSync(catPath)) continue;
    try {
      const modItems = JSON.parse(fs.readFileSync(catPath, "utf8"));
      if (!Array.isArray(modItems)) continue;
      for (const item of modItems) {
        if (!item || !item.id || seen.has(item.id)) continue;
        seen.add(item.id);
        merged.push({ ...item, moduleId: m.id });
      }
    } catch {}
  }

  return merged;
}

export async function getModulePresetApplyCode(presetId, capabilities, vars) {
  const mods = evaluateModules(capabilities);
  for (const m of mods) {
    if (!m.active) continue;
    const router = await loadModuleRouter(m);
    if (router && typeof router.buildPresetJsx === "function") {
      const code = await router.buildPresetJsx(presetId, vars, capabilities);
      if (code) return { code, moduleId: m.id };
    }
  }
  return null;
}

export function getModuleDescriptor(capabilities) {
  const cfg = readModulesConfig();
  const mods = evaluateModules(capabilities).map(({ dir, ...pub }) => pub);
  return {
    ok: true,
    controlPort: resolveControlPort(),
    canaryPort: Number(cfg.canaryPort || 9878),
    capabilities,
    modules: mods
  };
}

export function toggleModuleFlag(id, enabled, capabilities) {
  const mods = evaluateModules(capabilities);
  const target = mods.find((m) => m.id === id);
  if (!target) {
    return { status: 404, body: { ok: false, error: `Unknown module: ${id}` } };
  }
  const wantEnable = Boolean(enabled);
  if (wantEnable && !target.hostCompatible) {
    return { status: 400, body: { ok: false, error: target.lockedReason || "Host version incompatible." } };
  }
  const cfg = readModulesConfig();
  cfg.modules = cfg.modules || {};
  cfg.modules[id] = { ...(cfg.modules[id] || {}), enabled: wantEnable };
  writeModulesConfig(cfg);
  return { status: 200, body: getModuleDescriptor(capabilities) };
}

export function updateControlPortSetting(port, capabilities) {
  const n = Number(port);
  if (!Number.isFinite(n) || n < 1024 || n > 65535) {
    return { status: 400, body: { ok: false, error: "Invalid port number (must be 1024-65535)." } };
  }
  const cfg = readModulesConfig();
  cfg.controlPort = n;
  writeModulesConfig(cfg);
  setRuntimeControlPort(n);
  return { status: 200, body: getModuleDescriptor(capabilities) };
}

export function tryServeModuleStatic(req, res, urlPath) {
  const m = urlPath.match(/^\/modules\/([a-z0-9-]+)\/(.+)$/);
  if (!m || req.method !== "GET") return false;
  const modId = m[1];
  const rel = m[2].replace(/^\/+/, "");
  const modDir = path.join(MODULES_DIR, modId);
  if (!fs.existsSync(modDir)) return false;

  // Permit module ui.js or files under module public/
  const candidate = rel === "ui.js"
    ? path.resolve(modDir, "ui.js")
    : path.resolve(modDir, "public", rel);

  const allowedRoot = path.resolve(modDir);
  if (!candidate.startsWith(allowedRoot + path.sep) || !fs.existsSync(candidate) || fs.statSync(candidate).isDirectory()) {
    res.writeHead(404);
    res.end("Module asset not found");
    return true;
  }

  const ext = path.extname(candidate).toLowerCase();
  res.writeHead(200, {
    "Content-Type": MIME[ext] || "application/octet-stream",
    "Cache-Control": "no-store"
  });
  fs.createReadStream(candidate).pipe(res);
  return true;
}

export async function handleModuleApi(req, res, fullUrl, capabilities, ctx) {
  const urlPath = fullUrl.pathname;
  let modId = "";
  let subPath = "/";

  if (urlPath.startsWith("/api/modules/")) {
    const rest = urlPath.slice("/api/modules/".length);
    const slashIdx = rest.indexOf("/");
    modId = slashIdx >= 0 ? rest.slice(0, slashIdx) : rest;
    subPath = slashIdx >= 0 ? rest.slice(slashIdx) : "/";
  } else if (urlPath === "/api/video-to-template" || urlPath.startsWith("/api/video-to-template/")) {
    modId = "video-to-template";
    subPath = urlPath.slice("/api/video-to-template".length) || "/";
  } else {
    return false;
  }

  const mods = evaluateModules(capabilities);
  const mod = mods.find((x) => x.id === modId);
  if (!mod) {
    sendJson(res, 404, { ok: false, error: `Unknown module: ${modId}` });
    return true;
  }
  if (!mod.active) {
    sendJson(res, 403, {
      ok: false,
      locked: !mod.hostCompatible,
      error: mod.lockedReason || `Module "${mod.name}" is disabled. Enable it in Modules & Settings.`
    });
    return true;
  }

  const router = await loadModuleRouter(mod);
  if (!router || typeof router.handleRequest !== "function") {
    sendJson(res, 501, { ok: false, error: `Module "${mod.id}" router is not yet initialized.` });
    return true;
  }

  const handled = await router.handleRequest(req, res, subPath, fullUrl, { ...ctx, module: mod, capabilities });
  if (!handled && !res.headersSent) {
    sendJson(res, 404, { ok: false, error: `Unknown ${mod.id} endpoint: ${subPath}` });
  }
  return true;
}
