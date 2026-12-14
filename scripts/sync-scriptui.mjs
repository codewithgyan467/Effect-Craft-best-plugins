import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC = path.join(ROOT, "src", "scriptui", "EffectCraft Studio Hub.jsx");
const DEST_DIR = path.join(ROOT, "dist", "Scripts", "ScriptUI Panels");
const DEST = path.join(DEST_DIR, "EffectCraft Studio Hub.jsx");

const STARTUP_SRC = path.join(ROOT, "src", "scriptui", "EffectCraft_Studio_AutoLoad.jsx");
const STARTUP_DIR = path.join(ROOT, "dist", "Scripts", "Startup");
const STARTUP_DEST = path.join(STARTUP_DIR, "EffectCraft_Studio_AutoLoad.jsx");

fs.mkdirSync(DEST_DIR, { recursive: true });
fs.copyFileSync(SRC, DEST);
console.log(`Synced ScriptUI Hub -> ${path.relative(ROOT, DEST)}`);

if (fs.existsSync(STARTUP_SRC)) {
  fs.mkdirSync(STARTUP_DIR, { recursive: true });
  fs.copyFileSync(STARTUP_SRC, STARTUP_DEST);
  console.log(`Synced Startup Auto-Loader -> ${path.relative(ROOT, STARTUP_DEST)}`);
}
