import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC = path.join(ROOT, "src", "scriptui", "EffectCraft Studio Hub.jsx");
const SHIM_SRC = path.join(ROOT, "src", "scriptui", "ae-compat-shim.jsx");
const DEST_DIR = path.join(ROOT, "dist", "Scripts", "ScriptUI Panels");
const DEST = path.join(DEST_DIR, "EffectCraft Studio Hub.jsx");
const AE_DEST = path.join(DEST_DIR, "EffectCraft Studio Hub (After Effects).jsx");

const STARTUP_SRC = path.join(ROOT, "src", "scriptui", "EffectCraft_Studio_AutoLoad.jsx");
const STARTUP_DIR = path.join(ROOT, "dist", "Scripts", "Startup");
const STARTUP_DEST = path.join(STARTUP_DIR, "EffectCraft_Studio_AutoLoad.jsx");

fs.mkdirSync(DEST_DIR, { recursive: true });
fs.copyFileSync(SRC, DEST);
console.log(`Synced ScriptUI Hub -> ${path.relative(ROOT, DEST)}`);

if (fs.existsSync(SHIM_SRC)) {
  const srcText = fs.readFileSync(SRC, "utf8");
  const shimText = fs.readFileSync(SHIM_SRC, "utf8");
  const marker = "// ==STUDIO_CORE_START==";
  const idx = srcText.indexOf(marker);
  if (idx < 0) {
    throw new Error("Missing // ==STUDIO_CORE_START== marker in EffectCraft Studio Hub.jsx");
  }
  const bodyBefore = srcText.slice(0, idx + marker.length);
  const bodyAfter = srcText
    .slice(idx + marker.length)
    .replace(/\bapp\.run\(/g, "studioRun(")
    .replace(/([A-Za-z0-9_.\[\]]+)\.effect\.addProperty\(/g, "studioAddEffect($1, ")
    .replace(
      'new Window("palette", "EffectCraft Studio Hub", undefined, { resizeable: true })',
      'new Window("palette", "Studio Hub (After Effects)", undefined, { resizeable: true })'
    )
    .replace(
      'var statusLbl = ui.add("statictext", undefined, "1. Click video in timeline · 2. Pick effect box · 3. Click Put On Video!");',
      'var statusLbl = ui.add("statictext", undefined, IS_AFTER_EFFECTS ? "After Effects mode ready — WASM FX use built-in AE fallbacks." : "1. Click video in timeline · 2. Pick effect box · 3. Click Put On Video!");'
    );
  fs.writeFileSync(AE_DEST, `${bodyBefore}\n${shimText}\n${bodyAfter}`, "utf8");
  console.log(`Built After Effects ScriptUI Hub -> ${path.relative(ROOT, AE_DEST)}`);
}

if (fs.existsSync(STARTUP_SRC)) {
  fs.mkdirSync(STARTUP_DIR, { recursive: true });
  fs.copyFileSync(STARTUP_SRC, STARTUP_DEST);
  console.log(`Synced Startup Auto-Loader -> ${path.relative(ROOT, STARTUP_DEST)}`);
}
