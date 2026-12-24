import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = path.resolve(import.meta.dirname, "..");
const HUB_PATH = path.join(ROOT, "src", "scriptui", "EffectCraft Studio Hub.jsx");
const SHIM_PATH = path.join(ROOT, "src", "scriptui", "ae-compat-shim.jsx");
const STARTER_DIR = path.join(ROOT, "assets", "media", "starter");
const TEXTURE_DIR = path.join(ROOT, "assets", "textures", "editorial");
const LUTS_DIR = path.join(ROOT, "assets", "luts");
const SFX_DIR = path.join(ROOT, "assets", "sfx");
const TEMP_DIR = path.join(ROOT, "temp");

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

export function buildAeItemJsx(itemId, vars = {}) {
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
  return `(function () {\nvar __STUDIO_VARS = ${JSON.stringify(cleanVars)};\n${core}\nvar targetItem = ITEM_BY_ID[${safeId}] || null;\nif (!targetItem) { alert("Unknown preset id: " + ${safeId}); return; }\napp.beginUndoGroup("Studio Hub · " + ${safeId});\ntry {\n  targetItem.apply();\n} catch (eApply) {\n  alert("Studio Hub (After Effects): " + (eApply && eApply.message ? eApply.message : String(eApply)));\n} finally {\n  app.endUndoGroup();\n}\n})();\n`;
}

export function runRawJsxInAfterEffects(jsxCode, label = "Studio Hub") {
  const found = findAfterEffectsExe();
  if (!found) {
    throw new Error("Adobe After Effects was not found in C:\\Program Files\\Adobe.");
  }
  const wrapped = `(function () {\ntry {\n${transformCoreForAfterEffects(jsxCode)}\n} catch (eRun) {\n  alert(${JSON.stringify(label + " (After Effects): ")} + (eRun && eRun.message ? eRun.message : String(eRun)));\n}\n})();\n`;
  fs.mkdirSync(TEMP_DIR, { recursive: true });
  const safeSlug = String(label).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "apply";
  const scriptPath = path.join(TEMP_DIR, `ae-${safeSlug}.jsx`);
  fs.writeFileSync(scriptPath, wrapped, "utf8");
  const child = spawn(found.exePath, ["-r", scriptPath], {
    shell: false,
    detached: true,
    stdio: "ignore"
  });
  child.unref();
  return {
    ok: true,
    version: found.version,
    scriptPath,
    message: `Sent ${label} to Adobe After Effects ${found.version}.`
  };
}

export function runPresetInAfterEffects(itemId, vars = {}) {
  const found = findAfterEffectsExe();
  if (!found) {
    throw new Error("Adobe After Effects was not found in C:\\Program Files\\Adobe.");
  }
  fs.mkdirSync(TEMP_DIR, { recursive: true });
  const scriptPath = path.join(TEMP_DIR, "ae-last-apply.jsx");
  fs.writeFileSync(scriptPath, buildAeItemJsx(itemId, vars), "utf8");
  const child = spawn(found.exePath, ["-r", scriptPath], {
    shell: false,
    detached: true,
    stdio: "ignore"
  });
  child.unref();
  return {
    ok: true,
    version: found.version,
    scriptPath,
    message: `Sent "${itemId}" to Adobe After Effects ${found.version}.`
  };
}
