import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = path.resolve(import.meta.dirname, "..");
const HUB_PATH = path.join(ROOT, "src", "scriptui", "EffectCraft Studio Hub.jsx");
const SHIM_PATH = path.join(ROOT, "src", "scriptui", "ae-compat-shim.jsx");
const STARTER_DIR = path.join(ROOT, "assets", "media", "starter");
const TEXTURE_DIR = path.join(ROOT, "assets", "textures", "editorial");
const LUTS_DIR = path.join(ROOT, "assets", "luts");
const SFX_DIR = path.join(ROOT, "assets", "sfx");

// Windows AfterFX.exe -r silently drops script paths containing spaces.
// Always place runner scripts in a space-free temp directory.
function getSafeAeTempDir() {
  const candidates = [os.tmpdir(), "C:\\Temp", "C:\\Windows\\Temp"];
  for (const d of candidates) {
    if (d && !/\s/.test(d)) {
      try {
        fs.mkdirSync(d, { recursive: true });
        return d;
      } catch {}
    }
  }
  return os.tmpdir();
}

export function transformCoreForAfterEffects(coreSrc) {
  const shim = fs.readFileSync(SHIM_PATH, "utf8");
  const rewritten = coreSrc
    .replace(/\bapp\.run\(/g, "studioRun(")
    .replace(/([A-Za-z0-9_.\[\]]+)\.effect\.addProperty\(/g, "studioAddEffect($1, ");
  return `${shim}\n${rewritten}`;
}

export function findAfterEffectsExe() {
  const envPath = process.env.AFTER_EFFECTS_EXE;
  if (envPath && fs.existsSync(envPath)) {
    const match = envPath.match(/After Effects\s+([0-9.]+)/i);
    return { exePath: envPath, version: match ? match[1] : "Custom" };
  }
  const adobeDir = "C:\\Program Files\\Adobe";
  if (!fs.existsSync(adobeDir)) return null;
  const dirs = fs.readdirSync(adobeDir)
    .filter((d) => /^Adobe After Effects/i.test(d))
    .sort()
    .reverse();
  for (const d of dirs) {
    const exe = path.join(adobeDir, d, "Support Files", "AfterFX.exe");
    if (fs.existsSync(exe)) {
      const m = d.match(/After Effects\s+([0-9.]+)/i);
      return { exePath: exe, version: m ? m[1] : d };
    }
  }
  return null;
}

function wrapWithResultFile(aeBody, resultPathUnix, label) {
  return `(function () {
function _ecWriteResult(okFlag, msgText) {
  try {
    var rf = new File(${JSON.stringify(resultPathUnix)});
    rf.encoding = "UTF-8";
    if (rf.open("w")) {
      rf.write((okFlag ? "OK:" : "ERR:") + String(msgText || ""));
      rf.close();
    }
  } catch (eWr) {}
}
try {
${aeBody}
  _ecWriteResult(true, (typeof __EC_AE_MSG !== "undefined" && __EC_AE_MSG) ? __EC_AE_MSG : "Done.");
} catch (eRun) {
  var errMsg = (eRun && eRun.message ? eRun.message : String(eRun));
  _ecWriteResult(false, errMsg);
  alert(${JSON.stringify(label + " (After Effects): ")} + errMsg);
}
})();
`;
}

async function dispatchAndWaitAe(wrappedCode, slug, label, waitMs = 10000) {
  const found = findAfterEffectsExe();
  if (!found) {
    throw new Error("Adobe After Effects was not found in C:\\Program Files\\Adobe.");
  }
  const tmpDir = getSafeAeTempDir();
  const stamp = `${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const scriptPath = path.join(tmpDir, `ec_ae_${slug}.jsx`);
  const resultPath = path.join(tmpDir, `ec_ae_res_${stamp}.txt`);
  const resultPathUnix = resultPath.replace(/\\/g, "/");
  fs.rmSync(resultPath, { force: true });
  fs.writeFileSync(scriptPath, wrappedCode.replace("__EC_RES_PATH__", resultPathUnix), "utf8");

  const child = spawn(found.exePath, ["-r", scriptPath], {
    shell: false,
    detached: true,
    stdio: "ignore"
  });
  child.unref();

  const deadline = Date.now() + waitMs;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 150));
    if (fs.existsSync(resultPath)) {
      const raw = fs.readFileSync(resultPath, "utf8").trim();
      fs.rmSync(resultPath, { force: true });
      if (raw.startsWith("ERR:")) {
        throw new Error(raw.slice(4) || "After Effects reported an error.");
      }
      return {
        ok: true,
        confirmed: true,
        version: found.version,
        scriptPath,
        message: raw.startsWith("OK:") ? raw.slice(3) : `Applied ${label} in Adobe After Effects ${found.version}.`
      };
    }
  }
  return {
    ok: true,
    confirmed: false,
    version: found.version,
    scriptPath,
    message: `Sent ${label} to After Effects ${found.version} (still executing or no reply — check AE window).`
  };
}

export function buildAeItemJsx(itemId, vars = {}, resultPathToken = "__EC_RES_PATH__") {
  const hub = fs.readFileSync(HUB_PATH, "utf8");
  const start = hub.indexOf("// ==STUDIO_CORE_START==");
  const end = hub.indexOf("// ==STUDIO_CORE_END==");
  if (start < 0 || end < 0 || end <= start) {
    throw new Error("Could not locate STUDIO_CORE markers in EffectCraft Studio Hub.jsx");
  }
  const core = transformCoreForAfterEffects(hub.slice(start, end));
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
      if (s) cleanVars[k] = k.startsWith("mediaPath") ? s.replace(/\\/g, "/") : s;
    }
  }
  const safeId = JSON.stringify(String(itemId || ""));
  const body = `
var __STUDIO_VARS = ${JSON.stringify(cleanVars)};
${core}
var targetItem = ITEM_BY_ID[${safeId}] || null;
if (!targetItem) { throw new Error("Unknown preset id: " + ${safeId}); }
var __EC_AE_MSG = "";
app.beginUndoGroup("Studio Hub · " + ${safeId});
try {
  __EC_AE_MSG = targetItem.apply() || ("Applied " + targetItem.name + " in After Effects.");
} finally {
  app.endUndoGroup();
}
`;
  return wrapWithResultFile(body, resultPathToken, "Studio Hub");
}

export async function runPresetInAfterEffects(itemId, vars = {}) {
  const safeSlug = String(itemId || "preset").toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 32);
  return dispatchAndWaitAe(buildAeItemJsx(itemId, vars, "__EC_RES_PATH__"), safeSlug, `"${itemId}"`);
}

export async function runRawJsxInAfterEffects(jsxCode, label = "Studio Hub") {
  const safeSlug = String(label).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 32) || "apply";
  const transformed = transformCoreForAfterEffects(jsxCode);
  // Capture final quoted message line in caption builder if present
  const body = transformed.replace(
    /(\n\s*)("Created "\s*\+\s*made\s*\+[^\n;]+;)/,
    "$1var __EC_AE_MSG = $2"
  );
  return dispatchAndWaitAe(wrapWithResultFile(body, "__EC_RES_PATH__", label), safeSlug, label, 15000);
}
